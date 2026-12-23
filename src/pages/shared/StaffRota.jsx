import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { FaCalendarAlt, FaChevronLeft, FaChevronRight, FaPlus, FaUmbrellaBeach, FaUserClock } from 'react-icons/fa';
import RoleBasedLayout from '@/layouts/RoleBasedLayout';
import { PageIntro } from '@/components/common/shell/PageParts';
import usersAPI from '@/services/api/usersAPI';
import { createHoliday, createLeave, getHolidays, getLeaves, getSchedules, removeHoliday, updateLeave } from '@/services/api/rotaAPI';
import shiftAccessAPI from '@/services/api/shiftAccessAPI';
import { getSocket } from '@/services/socket';
import ShiftDialog from '@/components/rota/ShiftDialog';
import ShiftAccessPanel, { GrantDialog } from '@/components/rota/ShiftAccessPanel';
import { getDisplayName, getRoleLabel } from '@/utils/rolePaths';
import { lagosClock } from '@/utils/shiftTimes';

const LEAVE_TYPES = ['annual', 'sick', 'maternity', 'paternity', 'unpaid'];
const SHIFT_STYLE = {
  morning: 'bg-warning/15 text-base-content',
  afternoon: 'bg-info/15 text-base-content',
  night: 'bg-neutral text-neutral-content',
  off: 'bg-base-300 text-base-content',
};
const LEAVE_BADGE = { pending: 'badge-warning', approved: 'badge-success', rejected: 'badge-error', cancelled: 'badge-ghost' };

const toKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayKey = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : toKey(value));
const startOfWeek = (date) => {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};
const addDays = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};
const startOfMonth = (date) => {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(1);
  return d;
};
const daysInMonth = (date) => new Date(new Date(date).getFullYear(), new Date(date).getMonth() + 1, 0).getDate();
const addMonths = (date, n) => {
  const d = startOfMonth(date);
  d.setMonth(d.getMonth() + n);
  return d;
};
const showDate = (value) =>
  new Date(`${dayKey(value)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const errorText = (error, fallback) => error?.response?.data?.message || fallback;

const StaffRota = () => {
  const [tab, setTab] = useState('rota');
  const [staff, setStaff] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [holidayDialog, setHolidayDialog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState('');
  const [overview, setOverview] = useState(null);
  const [cell, setCell] = useState(null);
  const [grant, setGrant] = useState(null);
  const [view, setView] = useState('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const [search, setSearch] = useState('');
  const [leaveForm, setLeaveForm] = useState(null);

  const rangeStart = useMemo(
    () => (view === 'month' ? startOfMonth(anchor) : startOfWeek(anchor)),
    [view, anchor]
  );
  const days = useMemo(() => {
    const count = view === 'month' ? daysInMonth(anchor) : 7;
    return Array.from({ length: count }, (_, i) => addDays(rangeStart, i));
  }, [view, anchor, rangeStart]);
  const week = useMemo(() => days.map(toKey), [days]);

  const loadPeople = useCallback(async () => {
    const [users, leave, access] = await Promise.all([
      usersAPI.getUsers({ limit: 500 }),
      getLeaves(),
      shiftAccessAPI.getOverview(),
    ]);
    const list = users?.data?.data ?? users?.data ?? users;
    setStaff((Array.isArray(list) ? list : []).filter((u) => !u.isDeleted && !u.isDisabled));
    setLeaves(Array.isArray(leave) ? leave : []);
    setOverview(access);
  }, []);

  // Only the range on screen (a week or a whole month), so a long rota never hides the newest shifts.
  const loadWeek = useCallback(async (dates) => {
    const [rota, phs] = await Promise.all([
      getSchedules({ date: dates.join(','), limit: 'all' }),
      getHolidays({ date: dates.join(',') }).catch(() => []),
    ]);
    setSchedules(Array.isArray(rota) ? rota : []);
    setHolidays(Array.isArray(phs) ? phs : []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      await Promise.all([loadPeople(), loadWeek(week)]);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [loadPeople, loadWeek, week]);

  useEffect(() => {
    load();
  }, [load]);

  const refreshAccess = useCallback(async () => {
    try {
      setOverview(await shiftAccessAPI.getOverview());
    } catch {
      // Already shown by the request handler; the last list stays on screen.
    }
  }, []);

  useEffect(() => {
    const socket = getSocket();
    socket.on('shift:request', refreshAccess);
    return () => socket.off('shift:request', refreshAccess);
  }, [refreshAccess]);

  const shiftByCell = useMemo(
    () => new Map(schedules.map((s) => [`${s.staffId}:${dayKey(s.date)}`, s])),
    [schedules]
  );
  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const visibleStaff = useMemo(() => {
    const term = search.trim().toLowerCase();
    return staff.filter((s) => !term || `${s.firstName} ${s.lastName} ${getRoleLabel(s)}`.toLowerCase().includes(term));
  }, [staff, search]);

  const holidayByKey = useMemo(
    () => new Map(holidays.map((h) => [dayKey(h.date), h])),
    [holidays]
  );

  const onLeave = (staffId, key) =>
    leaves.some((l) => l.staffId === staffId && l.status === 'approved' && dayKey(l.from) <= key && key <= dayKey(l.to));

  const saveHoliday = async () => {
    if (!holidayDialog) return;
    setSaving('holiday');
    try {
      const saved = await createHoliday({ date: holidayDialog.day, name: holidayDialog.name.trim() || undefined });
      setHolidays((prev) => {
        const rest = prev.filter((h) => dayKey(h.date) !== holidayDialog.day);
        return [...rest, saved];
      });
      setHolidayDialog(null);
      toast.success('Public holiday saved');
    } catch (error) {
      toast.error(errorText(error, 'The public holiday could not be saved'));
    } finally {
      setSaving('');
    }
  };

  const deleteHoliday = async () => {
    if (!holidayDialog?.existing) return;
    setSaving('holiday');
    try {
      await removeHoliday(holidayDialog.existing.id);
      setHolidays((prev) => prev.filter((h) => h.id !== holidayDialog.existing.id));
      setHolidayDialog(null);
      toast.success('Public holiday removed');
    } catch (error) {
      toast.error(errorText(error, 'The public holiday could not be removed'));
    } finally {
      setSaving('');
    }
  };

  const handleCreateLeave = async (e) => {
    e.preventDefault();
    if (leaveForm.to < leaveForm.from) {
      toast.error('The last day must be on or after the first day');
      return;
    }
    setSaving('leave-form');
    try {
      const saved = await createLeave({ ...leaveForm, status: 'pending' });
      setLeaves((prev) => [saved, ...prev]);
      setLeaveForm(null);
      toast.success('Leave request recorded');
    } catch (error) {
      toast.error(errorText(error, 'The leave request could not be saved'));
    } finally {
      setSaving('');
    }
  };

  const handleLeaveStatus = async (leave, status) => {
    setSaving(leave.id);
    try {
      await updateLeave(leave.id, { status });
      setLeaves((prev) => prev.map((l) => (l.id === leave.id ? { ...l, status } : l)));
      toast.success(`Leave ${status}`);
    } catch (error) {
      toast.error(errorText(error, 'The leave request could not be updated'));
    } finally {
      setSaving('');
    }
  };

  const today = toKey(new Date());

  return (
    <RoleBasedLayout>
      <div className="space-y-5">
        <PageIntro
          title="Staff rota and leave"
          subtitle="Set shift times, give extra time and review leave requests"
          actions={
            tab === 'leave' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setLeaveForm({ staffId: '', type: 'annual', from: today, to: today, reason: '' })}
              >
                <FaPlus /> Record leave
              </button>
            )
          }
        />

        <div role="tablist" className="tabs tabs-box w-fit">
          <button type="button" role="tab" aria-selected={tab === 'rota'} className={`tab gap-2 ${tab === 'rota' ? 'tab-active' : ''}`} onClick={() => setTab('rota')}>
            <FaCalendarAlt /> Rota
          </button>
          <button type="button" role="tab" aria-selected={tab === 'access'} className={`tab gap-2 ${tab === 'access' ? 'tab-active' : ''}`} onClick={() => setTab('access')}>
            <FaUserClock /> Extra time
            {overview?.pending.length > 0 && <span className="badge badge-error badge-sm text-white">{overview.pending.length}</span>}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'leave'} className={`tab gap-2 ${tab === 'leave' ? 'tab-active' : ''}`} onClick={() => setTab('leave')}>
            <FaUmbrellaBeach /> Leave
          </button>
        </div>

        {loading ? (
          <div className="skeleton h-72 w-full rounded-2xl" />
        ) : failed ? (
          <div className="rounded-2xl border border-base-300 bg-base-100 p-8 text-center">
            <p className="font-medium">The rota could not be loaded.</p>
            <button type="button" className="btn btn-primary btn-sm mt-3" onClick={load}>Try again</button>
          </div>
        ) : tab === 'rota' ? (
          <section className="rounded-2xl border border-base-300 bg-base-100">
            <div className="flex flex-col gap-3 border-b border-base-300 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-ghost btn-sm btn-square" aria-label={view === 'month' ? 'Previous month' : 'Previous week'} onClick={() => setAnchor((a) => (view === 'month' ? addMonths(a, -1) : addDays(a, -7)))}>
                  <FaChevronLeft />
                </button>
                <span className="text-sm font-medium">
                  {view === 'month'
                    ? rangeStart.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
                    : `${showDate(days[0])} to ${showDate(days[days.length - 1])}`}
                </span>
                <button type="button" className="btn btn-ghost btn-sm btn-square" aria-label={view === 'month' ? 'Next month' : 'Next week'} onClick={() => setAnchor((a) => (view === 'month' ? addMonths(a, 1) : addDays(a, 7)))}>
                  <FaChevronRight />
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAnchor(new Date())}>{view === 'month' ? 'This month' : 'This week'}</button>
                <div role="tablist" className="tabs tabs-box tabs-sm ml-1">
                  <button type="button" role="tab" aria-selected={view === 'week'} className={`tab ${view === 'week' ? 'tab-active' : ''}`} onClick={() => setView('week')}>Week</button>
                  <button type="button" role="tab" aria-selected={view === 'month'} className={`tab ${view === 'month' ? 'tab-active' : ''}`} onClick={() => setView('month')}>Month</button>
                </div>
              </div>
              <input
                type="search"
                aria-label="Search staff"
                placeholder="Search staff or role"
                className="input input-bordered input-sm w-full sm:w-64"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th className="min-w-44">Staff</th>
                    {days.map((d) => {
                      const key = toKey(d);
                      const holiday = holidayByKey.get(key);
                      return (
                        <th key={key} className={`min-w-32 align-top ${key === today ? 'text-primary' : ''} ${holiday ? 'bg-secondary/10' : ''}`}>
                          <button
                            type="button"
                            className="block w-full text-left font-semibold hover:text-primary"
                            title={holiday ? 'Edit or remove this public holiday' : 'Mark this day as a public holiday'}
                            onClick={() => setHolidayDialog({ day: key, name: holiday?.name || '', existing: holiday || null })}
                          >
                            {d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                          </button>
                          {holiday ? (
                            <span className="mt-1 inline-flex items-center gap-1">
                              <span className="badge badge-secondary badge-sm font-bold">PH</span>
                              {holiday.name && <span className="text-xs font-normal normal-case text-base-content/70">{holiday.name}</span>}
                            </span>
                          ) : null}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {visibleStaff.map((member) => (
                    <tr key={member.id}>
                      <td>
                        <p className="font-medium capitalize">{getDisplayName(member)}</p>
                        <p className="text-xs text-base-content/60">{getRoleLabel(member)}</p>
                      </td>
                      {days.map((d) => {
                        const key = toKey(d);
                        const entry = shiftByCell.get(`${member.id}:${key}`);
                        const isHoliday = holidayByKey.has(key);
                        if (onLeave(member.id, key)) {
                          return <td key={key} className={isHoliday ? 'bg-secondary/10' : ''}><span className="badge badge-ghost">On leave</span></td>;
                        }
                        // Worked a public holiday (any real shift, not an off day) -> a day is owed in lieu.
                        const dayOwed = isHoliday && entry && entry.shift !== 'off';
                        return (
                          <td key={key} className={isHoliday ? 'bg-secondary/10' : ''}>
                            <button
                              type="button"
                              aria-label={`${getDisplayName(member)}, ${showDate(key)}: ${entry ? (entry.shift === 'off' ? 'off day' : `${entry.shift} shift`) : 'no shift, add one'}${dayOwed ? ', worked a public holiday - a day is owed' : ''}`}
                              onClick={() => setCell({ member, day: key, existing: entry })}
                              className={`min-h-11 w-full rounded-lg px-2 py-1 text-left text-sm transition-colors hover:ring-2 hover:ring-primary/40 ${entry ? SHIFT_STYLE[entry.shift] : 'border border-dashed border-base-300 text-base-content/50'}`}
                            >
                              {entry ? (
                                <>
                                  <span className="block font-medium capitalize">{entry.shift}</span>
                                  <span className="block whitespace-nowrap text-xs opacity-80">
                                    {entry.shift === 'off' ? 'All day' : entry.startsAt && entry.endsAt ? `${lagosClock(entry.startsAt)} to ${lagosClock(entry.endsAt)}` : 'No times set'}
                                  </span>
                                  {dayOwed && <span className="mt-1 block text-[11px] font-semibold text-secondary">PH · day owed</span>}
                                </>
                              ) : 'Add'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {visibleStaff.length === 0 && <p className="p-8 text-center text-sm text-base-content/60">No staff match your search.</p>}
            </div>
          </section>
        ) : tab === 'access' ? (
          <ShiftAccessPanel
            overview={overview}
            onChanged={refreshAccess}
            onGrant={() => setGrant({})}
            onApprove={(request) => setGrant({ request })}
          />
        ) : (
          <section className="overflow-x-auto rounded-2xl border border-base-300 bg-base-100">
            <table className="table">
              <thead>
                <tr><th>Staff</th><th>Type</th><th>Dates</th><th>Reason</th><th>Status</th><th className="text-right">Decision</th></tr>
              </thead>
              <tbody>
                {leaves.map((leave) => {
                  const member = staffById.get(leave.staffId);
                  return (
                    <tr key={leave.id}>
                      <td>
                        <p className="font-medium capitalize">{member ? getDisplayName(member) : 'Former staff'}</p>
                        {member && <p className="text-xs text-base-content/60">{getRoleLabel(member)}</p>}
                      </td>
                      <td className="capitalize">{leave.type}</td>
                      <td className="whitespace-nowrap">{showDate(leave.from)} to {showDate(leave.to)}</td>
                      <td>{leave.reason || 'None given'}</td>
                      <td><span className={`badge capitalize ${LEAVE_BADGE[leave.status] || 'badge-ghost'}`}>{leave.status}</span></td>
                      <td className="text-right">
                        {leave.status === 'pending' ? (
                          <div className="flex justify-end gap-2">
                            <button type="button" className="btn btn-success btn-sm" disabled={saving === leave.id} onClick={() => handleLeaveStatus(leave, 'approved')}>Approve</button>
                            <button type="button" className="btn btn-ghost btn-sm" disabled={saving === leave.id} onClick={() => handleLeaveStatus(leave, 'rejected')}>Reject</button>
                          </div>
                        ) : leave.status === 'approved' ? (
                          <button type="button" className="btn btn-ghost btn-sm" disabled={saving === leave.id} onClick={() => handleLeaveStatus(leave, 'cancelled')}>Cancel leave</button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {leaves.length === 0 && <p className="p-8 text-center text-sm text-base-content/60">No leave has been recorded yet.</p>}
          </section>
        )}
      </div>

      {cell && (
        <ShiftDialog
          {...cell}
          week={week}
          presets={overview.settings.presets}
          onClose={() => setCell(null)}
          onGrant={(member) => { setCell(null); setGrant({ member }); }}
          onSaved={() => { setCell(null); loadWeek(week).catch(() => setFailed(true)); }}
        />
      )}
      {grant && (
        <GrantDialog
          staff={staff}
          {...grant}
          onClose={() => setGrant(null)}
          onSaved={() => { setGrant(null); refreshAccess(); }}
        />
      )}

      {holidayDialog && (
        <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="holiday-title">
          <div className="modal-box space-y-4">
            <h2 id="holiday-title" className="text-lg font-semibold">Public holiday</h2>
            <p className="text-sm text-base-content/70">
              {showDate(holidayDialog.day)} — staff who still work a shift that day are owed a day in lieu.
            </p>
            <label className="block text-sm">Holiday name (optional)
              <input
                type="text"
                className="input input-bordered mt-1 w-full"
                placeholder="e.g. Christmas Day"
                value={holidayDialog.name}
                maxLength={120}
                onChange={(e) => setHolidayDialog((h) => ({ ...h, name: e.target.value }))}
              />
            </label>
            <div className="modal-action">
              {holidayDialog.existing && (
                <button type="button" className="btn btn-error btn-outline mr-auto" disabled={saving === 'holiday'} onClick={deleteHoliday}>
                  Remove holiday
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => setHolidayDialog(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={saving === 'holiday'} onClick={saveHoliday}>
                {holidayDialog.existing ? 'Save' : 'Mark as holiday'}
              </button>
            </div>
          </div>
        </div>
      )}

      {leaveForm && (
        <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="leave-title">
          <form className="modal-box space-y-4" onSubmit={handleCreateLeave}>
            <h2 id="leave-title" className="text-lg font-semibold">Record leave</h2>
            <label className="block text-sm">Staff member
              <select required className="select select-bordered mt-1 w-full" value={leaveForm.staffId} onChange={(e) => setLeaveForm((f) => ({ ...f, staffId: e.target.value }))}>
                <option value="" disabled>Choose a staff member</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{getDisplayName(s)} ({getRoleLabel(s)})</option>)}
              </select>
            </label>
            <label className="block text-sm">Leave type
              <select className="select select-bordered mt-1 w-full capitalize" value={leaveForm.type} onChange={(e) => setLeaveForm((f) => ({ ...f, type: e.target.value }))}>
                {LEAVE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">First day
                <input type="date" required className="input input-bordered mt-1 w-full" value={leaveForm.from} onChange={(e) => setLeaveForm((f) => ({ ...f, from: e.target.value }))} />
              </label>
              <label className="block text-sm">Last day
                <input type="date" required min={leaveForm.from} className="input input-bordered mt-1 w-full" value={leaveForm.to} onChange={(e) => setLeaveForm((f) => ({ ...f, to: e.target.value }))} />
              </label>
            </div>
            <label className="block text-sm">Reason
              <textarea className="textarea textarea-bordered mt-1 w-full" value={leaveForm.reason} onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))} />
            </label>
            <div className="modal-action">
              <button type="button" className="btn btn-ghost" onClick={() => setLeaveForm(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving === 'leave-form'}>Save leave</button>
            </div>
          </form>
        </div>
      )}
    </RoleBasedLayout>
  );
};

export default StaffRota;

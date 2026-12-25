import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaTrash } from 'react-icons/fa';
import { assignShifts, getUsualTimes, removeSchedule } from '@/services/api/rotaAPI';
import { getDisplayName, getRoleLabel } from '@/utils/rolePaths';
import { isFullDayShift, isShiftExempt, lagosClock } from '@/utils/shiftTimes';

const SHIFTS = ['morning', 'afternoon', 'night', 'full', 'off'];
const roleOf = (person) => person.accountType || person.role;

const addDaysToKey = (key, days) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dayLabel = (key) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric' });

/** Give one person a shift with a start and end time, on one or more days. */
const ShiftDialog = ({ member, day, week, staff = [], existing, presets, onClose, onSaved, onGrant }) => {
  const first = isFullDayShift(existing) ? 'full' : existing?.shift || 'morning';
  const [shift, setShift] = useState(first);
  const [start, setStart] = useState(existing?.startsAt ? lagosClock(existing.startsAt) : presets[first]?.start || '');
  const [end, setEnd] = useState(existing?.endsAt ? lagosClock(existing.endsAt) : presets[first]?.end || '');
  const [days, setDays] = useState([day]);
  const [weeks, setWeeks] = useState(0);
  const [saving, setSaving] = useState(false);
  const [usual, setUsual] = useState({});
  const [partnerId, setPartnerId] = useState('');
  const isOff = shift === 'off';
  const isFull = shift === 'full'; // Saved as a morning shift that ends at the same time the next day.
  const partner = isFull ? staff.find((person) => person.id === partnerId) : null;
  const colleagues = staff.filter((person) => person.id !== member.id && roleOf(person) === roleOf(member));
  const timesFor = (kind) => {
    if (kind !== 'full') return usual[kind] || presets[kind];
    const at = usual.full?.start || presets.morning?.start || '08:00';
    return { start: at, end: at };
  };

  // This person's own times from their last shifts, so HR does not type them again.
  useEffect(() => {
    let current = true;
    getUsualTimes(member.id)
      .then((times) => {
        if (!current) return;
        setUsual(times || {});
        if (!existing && times?.[first]) {
          setStart(times[first].start);
          setEnd(times[first].end);
        }
      })
      .catch(() => {}); // The hospital's usual times are already filled in.
    return () => {
      current = false;
    };
  }, [member.id, existing, first]);

  const chooseShift = (value) => {
    setShift(value);
    setStart(timesFor(value)?.start || '');
    setEnd(timesFor(value)?.end || '');
    if (value !== 'full') setPartnerId('');
  };
  const toggleDay = (key) =>
    setDays((prev) => (prev.includes(key) ? prev.filter((d) => d !== key) : [...prev, key]));

  // One person works 24 hours while the other is off, then they change over.
  const saveTurns = async () => {
    const dates = Array.from({ length: (weeks + 1) * 7 }, (_, i) => addDaysToKey(day, i));
    const mine = dates.filter((_, i) => i % 2 === 0);
    const theirs = dates.filter((_, i) => i % 2 === 1);
    const times = { shift: 'morning', startTime: start, endTime: start };
    await assignShifts({ staffIds: [member.id], dates: mine, ...times });
    await assignShifts({ staffIds: [partner.id], dates: theirs, ...times });
    await assignShifts({ staffIds: [member.id], dates: theirs, shift: 'off' });
    await assignShifts({ staffIds: [partner.id], dates: mine, shift: 'off' });
    toast.success(`${getDisplayName(member)} and ${getDisplayName(partner)} now take turns every 24 hours`);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (partner) {
        await saveTurns();
        onSaved();
        return;
      }
      const dates = Array.from({ length: weeks + 1 }, (_, w) => days.map((d) => addDaysToKey(d, w * 7))).flat();
      const { saved, skipped } = await assignShifts({
        staffIds: [member.id], dates, shift: isFull ? 'morning' : shift,
        ...(isOff ? {} : { startTime: start, endTime: isFull ? start : end }),
      });
      toast.success(
        `${saved.length} ${isOff ? 'off day' : 'shift'}${saved.length === 1 ? '' : 's'} saved${skipped ? `. ${skipped} already over and left out` : ''}`
      );
      onSaved();
    } catch {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await removeSchedule(existing.id);
      toast.success(existing.shift === 'off' ? 'Off day removed' : 'Shift removed');
      onSaved();
    } catch {
      setSaving(false);
    }
  };

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="shift-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form className="modal-box space-y-4" onSubmit={save}>
        <div>
          <h2 id="shift-title" className="text-lg font-semibold capitalize">{getDisplayName(member)}</h2>
          <p className="text-sm text-base-content/65">{getRoleLabel(member)}</p>
        </div>

        <fieldset>
          <legend className="text-sm">Shift</legend>
          <div className="join mt-1 w-full">
            {SHIFTS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={shift === s}
                className={`btn join-item flex-1 px-2 capitalize ${shift === s ? 'btn-primary' : ''}`}
                onClick={() => chooseShift(s)}
              >
                {s === 'full' ? '24 hours' : s}
              </button>
            ))}
          </div>
        </fieldset>

        {!isOff && <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Starts
            <input type="time" required className="input input-bordered mt-1 w-full" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          {!isFull && <label className="block text-sm">Ends
            <input type="time" required className="input input-bordered mt-1 w-full" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>}
        </div>}
        {isFull && start && <p className="text-sm text-base-content/70">This shift ends the next day at {start}.</p>}
        {isFull && (
          <label className="block text-sm">Takes turns with
            <select className="select select-bordered mt-1 w-full" value={partnerId} onChange={(e) => { setPartnerId(e.target.value); if (e.target.value && !weeks) setWeeks(3); }}>
              <option value="">Nobody, only the days I choose</option>
              {colleagues.map((person) => <option key={person.id} value={person.id}>{getDisplayName(person)}</option>)}
            </select>
          </label>
        )}
        {partner && (
          <p className="rounded-xl bg-base-200 p-3 text-sm">
            <strong className="capitalize">{getDisplayName(member)}</strong> starts on {dayLabel(day)}, <strong className="capitalize">{getDisplayName(partner)}</strong> on {dayLabel(addDaysToKey(day, 1))}, then they change over every day at {start}. This replaces the shifts they already have on those days.
          </p>
        )}
        {!isOff && !isFull && start && end && end <= start && (
          <p className="text-sm text-base-content/70">This shift ends the next morning at {end}.</p>
        )}

        {!partner && <fieldset>
          <legend className="text-sm">Days</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {week.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={days.includes(key)}
                className={`btn btn-sm ${days.includes(key) ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => toggleDay(key)}
              >
                {dayLabel(key)}
              </button>
            ))}
          </div>
        </fieldset>}
        <label className="block text-sm">{partner ? 'How long' : 'Repeat'}
          <select className="select select-bordered mt-1 w-full" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
            <option value={0}>{partner ? 'For 1 week' : 'This week only'}</option>
            <option value={1}>{partner ? 'For 2 weeks' : 'This week and the next one'}</option>
            <option value={3}>For 4 weeks</option>
            <option value={7}>For 8 weeks</option>
          </select>
        </label>

        <p className="rounded-xl bg-base-200 p-3 text-sm text-base-content/75">
          {isShiftExempt(member.accountType || member.role)
            ? 'This role keeps access outside its shifts, so the account is never locked.'
            : isOff
              ? 'The account stays closed for the whole day. A night shift from the day before can still finish.'
              : 'The account locks when this shift ends and opens again when the next shift starts.'}
        </p>

        <div className="modal-action flex-wrap justify-between">
          <div className="flex flex-wrap gap-2">
            {existing && (
              <button type="button" className="btn btn-ghost text-error" disabled={saving} onClick={remove}><FaTrash /> Remove</button>
            )}
            {!isShiftExempt(member.accountType || member.role) && (
              <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => onGrant(member)}>Give extra time</button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" autoFocus className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving || (!partner && !days.length)}>Save</button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default ShiftDialog;

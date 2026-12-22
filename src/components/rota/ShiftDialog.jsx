import { useState } from 'react';
import toast from 'react-hot-toast';
import { FaTrash } from 'react-icons/fa';
import { assignShifts, removeSchedule } from '@/services/api/rotaAPI';
import { getDisplayName, getRoleLabel } from '@/utils/rolePaths';
import { isShiftExempt, lagosClock } from '@/utils/shiftTimes';

const SHIFTS = ['morning', 'afternoon', 'night', 'off'];

const addDaysToKey = (key, days) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dayLabel = (key) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric' });

/** Give one person a shift with a start and end time, on one or more days. */
const ShiftDialog = ({ member, day, week, existing, presets, onClose, onSaved, onGrant }) => {
  const first = existing?.shift || 'morning';
  const [shift, setShift] = useState(first);
  const [start, setStart] = useState(existing?.startsAt ? lagosClock(existing.startsAt) : presets[first]?.start || '');
  const [end, setEnd] = useState(existing?.endsAt ? lagosClock(existing.endsAt) : presets[first]?.end || '');
  const [days, setDays] = useState([day]);
  const [weeks, setWeeks] = useState(0);
  const [saving, setSaving] = useState(false);
  const isOff = shift === 'off';

  const chooseShift = (value) => {
    setShift(value);
    setStart(presets[value]?.start || '');
    setEnd(presets[value]?.end || '');
  };
  const toggleDay = (key) =>
    setDays((prev) => (prev.includes(key) ? prev.filter((d) => d !== key) : [...prev, key]));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const dates = Array.from({ length: weeks + 1 }, (_, w) => days.map((d) => addDaysToKey(d, w * 7))).flat();
      const { saved, skipped } = await assignShifts({
        staffIds: [member.id], dates, shift, ...(isOff ? {} : { startTime: start, endTime: end }),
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
                className={`btn join-item flex-1 capitalize ${shift === s ? 'btn-primary' : ''}`}
                onClick={() => chooseShift(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </fieldset>

        {!isOff && <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Starts
            <input type="time" required className="input input-bordered mt-1 w-full" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="block text-sm">Ends
            <input type="time" required className="input input-bordered mt-1 w-full" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>}
        {!isOff && start && end && end <= start && (
          <p className="text-sm text-base-content/70">This shift ends the next morning at {end}.</p>
        )}

        <fieldset>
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
        </fieldset>
        <label className="block text-sm">Repeat
          <select className="select select-bordered mt-1 w-full" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
            <option value={0}>This week only</option>
            <option value={1}>This week and the next one</option>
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
            <button type="submit" className="btn btn-primary" disabled={saving || !days.length}>Save</button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default ShiftDialog;

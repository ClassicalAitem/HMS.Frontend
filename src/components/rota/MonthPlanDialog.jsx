import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { saveMonthPlan } from '@/services/api/rotaAPI';
import { getDisplayName, getRoleLabel } from '@/utils/rolePaths';

const SHIFTS = ['morning', 'afternoon', 'night'];
const monthName = (month) =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long' });
const describe = (counts) =>
  [...SHIFTS, 'full', 'off'].filter((kind) => counts[kind]).map((kind) => `${counts[kind]} ${kind === 'full' ? '24-hour' : kind}`).join(', ');

/** Start a new month from the last one. HR only changes who is on morning or night; the times stay. */
const MonthPlanDialog = ({ plan, onClose, onSaved }) => {
  const open = useMemo(() => plan.people.filter((person) => person.daysSet < plan.daysInMonth), [plan]);
  const done = plan.people.length - open.length;
  const [choices, setChoices] = useState(() => Object.fromEntries(open.map((person) => [person.id, 'same'])));
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const term = search.trim().toLowerCase();
  const visible = open.filter((person) => `${getDisplayName(person)} ${getRoleLabel(person)}`.toLowerCase().includes(term));
  const chosen = open.filter((person) => choices[person.id] !== 'skip');

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { saved, people } = await saveMonthPlan({
        month: plan.month,
        staff: chosen.map((person) => ({ staffId: person.id, shift: choices[person.id] })),
      });
      toast.success(saved ? `${monthName(plan.month)} is set for ${people} staff` : 'Nothing was left to fill');
      onSaved();
    } catch {
      setSaving(false);
    }
  };

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="month-plan-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form className="modal-box flex max-h-[90vh] max-w-2xl flex-col gap-4" onSubmit={save}>
        <div>
          <h2 id="month-plan-title" className="text-lg font-semibold">Set {monthName(plan.month)} from {monthName(plan.from)}</h2>
          <p className="text-sm text-base-content/70">
            Everyone keeps their own times and off days. Just change who is on morning or night. Days already set stay as they are.
          </p>
        </div>

        {open.length > 0 && (
          <input
            type="search"
            autoFocus
            aria-label="Search staff"
            placeholder="Search staff or role"
            className="input input-bordered input-sm w-full"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        )}
        <ul className="min-h-0 flex-1 divide-y divide-base-300 overflow-y-auto">
          {visible.map((person) => (
            <li key={person.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium capitalize">{getDisplayName(person)}</p>
                <p className="text-xs text-base-content/65">
                  {getRoleLabel(person)} · {monthName(plan.from)}: {describe(person.counts)}
                  {person.daysSet > 0 && ` · ${person.daysSet} days already set`}
                </p>
              </div>
              <select
                aria-label={`Shift for ${getDisplayName(person)}`}
                className="select select-bordered select-sm w-full sm:w-48"
                value={choices[person.id]}
                onChange={(e) => setChoices((prev) => ({ ...prev, [person.id]: e.target.value }))}
              >
                <option value="same">Same as last month</option>
                {SHIFTS.map((kind) => <option key={kind} value={kind}>{`All ${kind}`}</option>)}
                <option value="skip">Leave empty</option>
              </select>
            </li>
          ))}
        </ul>
        {!visible.length && (
          <p className="py-6 text-center text-sm text-base-content/65">
            {open.length
              ? 'No staff match your search.'
              : done
                ? `${monthName(plan.month)} is already set for everyone.`
                : `Nobody had shifts in ${monthName(plan.from)}, so there is nothing to copy.`}
          </p>
        )}
        {done > 0 && open.length > 0 && <p className="text-xs text-base-content/65">{done} more already have the whole month set.</p>}

        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving || !chosen.length}>
            {saving ? 'Saving' : `Set ${monthName(plan.month)} for ${chosen.length} staff`}
          </button>
        </div>
      </form>
    </div>
  );
};

export default MonthPlanDialog;

import { FaClock } from 'react-icons/fa';
import { getDisplayName } from '@/utils/rolePaths';
import { isFullDayShift, lagosClock } from '@/utils/shiftTimes';

const LABELS = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night', off: 'Off' };

/** A week of shifts for everyone in the same role. */
const TeamShifts = ({ team, days, keys, todayKey, userId }) => {
  const onShift = team.filter((person) => person.onShiftUntil);
  // Your own row comes first, then whoever is on shift now.
  const rows = [...team].sort(
    (a, b) => (b.id === userId) - (a.id === userId) || Boolean(b.onShiftUntil) - Boolean(a.onShiftUntil)
  );

  return (
    <div className="space-y-3">
      <p className="flex items-start gap-2 text-sm text-base-content">
        <FaClock className="mt-1 shrink-0 text-primary" />
        <span>
          {onShift.length
            ? <><strong>On shift now:</strong> <span className="capitalize">{onShift.map((person) => getDisplayName(person)).join(', ')}</span></>
            : 'Nobody in your role is on shift right now.'}
        </span>
      </p>
      <div className="max-h-[50vh] overflow-auto rounded-xl border border-base-300">
        <table className="table table-sm">
          <thead className="sticky top-0 z-10 bg-base-100">
            <tr>
              <th>Name</th>
              {days.map((day, i) => (
                <th key={keys[i]} className={`whitespace-nowrap ${keys[i] === todayKey ? 'text-primary' : ''}`}>
                  {day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((person) => (
              <tr key={person.id} className={person.id === userId ? 'bg-primary/5' : ''}>
                <th scope="row" className="min-w-32 font-medium capitalize">
                  {getDisplayName(person)}
                  {person.id === userId && <span className="font-normal normal-case"> (you)</span>}
                </th>
                {keys.map((key) => {
                  const entry = person.shifts.find((shift) => String(shift.date).slice(0, 10) === key);
                  return (
                    <td key={key} className="whitespace-nowrap text-xs">
                      {entry ? (
                        <>
                          <span className="block font-medium">{isFullDayShift(entry) ? '24 hours' : LABELS[entry.shift] || entry.shift}</span>
                          {entry.shift !== 'off' && entry.startsAt && entry.endsAt && (
                            <span className="block text-base-content/70">{lagosClock(entry.startsAt)}–{lagosClock(entry.endsAt)}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-base-content/50">Not set</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default TeamShifts;

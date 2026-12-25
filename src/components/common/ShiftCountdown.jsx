import { useLocation } from 'react-router-dom';
import { FaClock } from 'react-icons/fa';
import { useShift } from '@/contexts/shiftContext';
import { lagosClock } from '@/utils/shiftTimes';
import { formatCountdown, isDashboardPath, SHIFT_WARNING_MS } from '@/utils/shiftCountdown';

/** Time left in the shift, at the top of the dashboard for its last 30 minutes. */
const ShiftCountdown = () => {
  const shift = useShift();
  const { pathname } = useLocation();
  if (!shift || shift.timeLeft === null || !isDashboardPath(pathname)) return null;

  const { timeLeft, endsAt, isOffDay, waiting, askForTime } = shift;
  return (
    <section
      aria-label="Time left in your shift"
      className="mb-4 shrink-0 rounded-2xl border border-warning bg-base-100 p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <FaClock className="h-6 w-6 shrink-0 text-warning" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-base-content">
            {isOffDay ? 'Your off day starts' : 'Your shift ends'} at {lagosClock(endsAt)}
          </p>
          <p className="text-sm text-base-content/70">Your account closes then. Save your work before that.</p>
        </div>
        <span role="timer" className="text-3xl font-bold tabular-nums text-base-content">{formatCountdown(timeLeft)}</span>
        {waiting ? (
          <span className="text-sm text-base-content/70">Request sent</span>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={askForTime}>Ask for more time</button>
        )}
      </div>
      <progress
        className="progress progress-warning mt-3 w-full"
        value={timeLeft}
        max={SHIFT_WARNING_MS}
        aria-hidden="true"
      />
    </section>
  );
};

export default ShiftCountdown;

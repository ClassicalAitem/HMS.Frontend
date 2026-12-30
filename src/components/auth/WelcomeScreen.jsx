import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaArrowRight } from 'react-icons/fa';
import { useShift } from '@/contexts/shiftContext';
import { lagosToday, serverNow } from '@/utils/serverClock';
import { shiftEndText } from '@/utils/shiftTimes';
import HeartbeatLine from './HeartbeatLine';
import './welcome.css';

const SHOW_MS = 2_600;

const greetingNow = () => {
  const hour = new Date(serverNow() + 3_600_000).getUTCHours(); // Lagos is always UTC+1
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

/** Fills the screen for a moment after signing in, then calls onDone once. The button skips the wait. */
const WelcomeScreen = ({ name, onDone }) => {
  const [greeting] = useState(greetingNow);
  const shiftEndsAt = useShift()?.shiftEndsAt;
  const done = useRef(onDone);
  const button = useRef(null);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => done.current(), SHOW_MS);
    return () => clearTimeout(timer);
  }, []);

  return createPortal(
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-name"
      className="welcome-screen fixed inset-0 z-[999] flex flex-col items-center justify-center overflow-hidden bg-primary text-center text-primary-content"
    >
      <div className="welcome-rise px-6">
        <p className="text-xl font-semibold sm:text-2xl">{greeting}</p>
        <h2 id="welcome-name" className="mt-2 text-4xl font-bold capitalize break-words sm:text-6xl">
          {name}
        </h2>
      </div>

      <HeartbeatLine className="welcome-beat" style={{ animationDuration: `${SHOW_MS - 500}ms` }} />

      <div className="welcome-rise welcome-rise-late px-6">
        <p className="text-xl font-semibold">
          {lagosToday().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
        {/* Empty for anyone without a shift. The space is kept so nothing jumps when the time arrives. */}
        <p className="mt-1 min-h-7 text-xl font-semibold">
          {shiftEndsAt && <span className="welcome-fade">{shiftEndText(shiftEndsAt, serverNow())}</span>}
        </p>
        <button
          ref={button}
          type="button"
          onClick={(event) => {
            event.currentTarget.disabled = true;
            done.current();
          }}
          className="btn mt-5 h-12 gap-2 rounded-xl border-0 bg-base-100 px-6 text-base text-base-content shadow-none"
        >
          Continue <FaArrowRight aria-hidden="true" />
        </button>
      </div>
    </section>,
    document.body
  );
};

export default WelcomeScreen;

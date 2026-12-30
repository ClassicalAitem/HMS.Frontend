import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GOODBYE_EVENT, takeGoodbye } from '@/utils/goodbye';
import HeartbeatLine from './HeartbeatLine';
import './welcome.css';

const SHOW_MS = 2_600;

/**
 * Thanks a person who chose to sign out, then lifts to show the login page behind it.
 * Any click or key closes it at once, so the next person never waits.
 */
const GoodbyeScreen = () => {
  const [goodbye, setGoodbye] = useState(null);

  useLayoutEffect(() => {
    const show = () => {
      const next = takeGoodbye();
      if (next) setGoodbye(next);
    };
    show(); // one may be waiting from before the page reloaded
    window.addEventListener(GOODBYE_EVENT, show);
    return () => window.removeEventListener(GOODBYE_EVENT, show);
  }, []);

  // Before the screen is painted, so the very first key press counts.
  useLayoutEffect(() => {
    if (!goodbye) return undefined;
    const close = () => setGoodbye(null);
    const onKey = (event) => !event.repeat && close(); // not the Enter still held from confirming
    const timer = setTimeout(close, SHOW_MS);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [goodbye]);

  if (!goodbye) return null;

  return createPortal(
    <section
      role="status"
      onClick={() => setGoodbye(null)}
      className="goodbye-screen fixed inset-0 z-[999] flex flex-col items-center justify-center overflow-hidden bg-primary text-center text-primary-content print:hidden"
    >
      <div className="welcome-rise px-6">
        <p className="text-xl font-semibold sm:text-2xl">You are signed out</p>
        <h2 className="mt-2 text-4xl font-bold break-words sm:text-6xl">
          Thank you{goodbye.name && <>, <span className="capitalize">{goodbye.name}</span></>}
        </h2>
      </div>
      <HeartbeatLine className="goodbye-beat" />
      <p className="welcome-rise welcome-rise-late px-6 text-xl font-semibold">Lives are better because of you</p>
    </section>,
    document.body
  );
};

export default GoodbyeScreen;

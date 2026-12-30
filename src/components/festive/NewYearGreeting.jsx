import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { FaTimes } from 'react-icons/fa';
import { useFestive } from '@/hooks/useFestive';
import { useAppSelector } from '@/store/hooks';
import { isPreview } from '@/utils/festive';
import { isLoginPath } from '@/utils/loginPath';

const Confetti = lazy(() => import('react-confetti'));
const SHOW_MS = 15_000;

// Without storage the greeting may show again after a reload.
const wasGreeted = (key) => {
  try {
    return !isPreview && Boolean(localStorage.getItem(key));
  } catch {
    return false;
  }
};
const rememberGreeted = (key) => {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // Nothing else depends on it.
  }
};

/**
 * Greets each person once from 12am on 1 January, whether they are working at midnight or sign in later.
 * It never takes the keyboard, blocks the page or covers an emergency alert, and it leaves by itself.
 */
const NewYearGreeting = () => {
  const { season, year, countdown } = useFestive();
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const { pathname } = useLocation();
  // The welcome screen has the login page to itself, so this waits for the dashboard.
  const userId = isAuthenticated && !isLoginPath(pathname) ? user?.id || user?._id : null;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const key = `new-year:${year}:${userId}`;
    if (season !== 'new-year' || !userId || wasGreeted(key)) return undefined;
    setOpen(true);
    const seen = setTimeout(() => rememberGreeted(key), 1_000);
    const timer = setTimeout(() => setOpen(false), SHOW_MS);
    return () => {
      clearTimeout(seen);
      clearTimeout(timer);
      setOpen(false);
    };
  }, [season, year, userId]);

  if (!userId || (!open && !countdown)) return null;

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[1000] print:hidden">
      {open ? (
        <>
          {!calm && (
            <Suspense fallback={null}>
              <Confetti
                width={window.innerWidth}
                height={window.innerHeight}
                numberOfPieces={220}
                recycle={false}
                style={{ pointerEvents: 'none' }}
              />
            </Suspense>
          )}
          <section
            role="status"
            className="pointer-events-auto absolute left-1/2 top-24 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-base-300 bg-base-100 p-6 text-center shadow-xl"
          >
            <button
              type="button"
              aria-label="Close greeting"
              className="btn btn-ghost btn-sm btn-circle absolute right-2 top-2"
              onClick={() => setOpen(false)}
            >
              <FaTimes />
            </button>
            <p aria-hidden="true" className="text-4xl">🎉</p>
            <h2 className="mt-2 text-2xl font-bold text-base-content">Happy New Year {year}</h2>
            <p className="mt-2 text-base-content/80">
              {user?.firstName ? <><span className="capitalize">{user.firstName}</span>, thank</> : 'Thank'} you for
              the care you give every day. Have a healthy and happy {year}.
            </p>
            <p className="mt-4 text-sm font-semibold text-primary">#Olas</p>
          </section>
        </>
      ) : (
        <p
          aria-hidden="true"
          className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-2xl border border-base-300 bg-base-100 px-5 py-3 font-semibold text-base-content shadow-xl"
        >
          New year in <span className="inline-block w-8 text-center text-2xl font-bold tabular-nums text-primary">{countdown}</span>
        </p>
      )}
    </div>,
    document.body
  );
};

export default NewYearGreeting;

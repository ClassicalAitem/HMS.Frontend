import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaClock, FaPaperPlane, FaSignOutAlt } from 'react-icons/fa';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logoutUser } from '@/store/slices/authSlice';
import shiftAccessAPI from '@/services/api/shiftAccessAPI';
import { getSocket } from '@/services/socket';
import { ShiftContext } from '@/contexts/shiftContext';
import { isShiftExempt, lagosClock, lagosDayAndTime } from '@/utils/shiftTimes';
import { serverNow, syncServerClock } from '@/utils/serverClock';
import { sayGoodbye } from '@/utils/goodbye';
import { formatCountdown, isDashboardPath, SHIFT_WARNING_MS } from '@/utils/shiftCountdown';

const RECHECK_LOCKED_MS = 30_000;
const RECHECK_OPEN_MS = 5 * 60_000;
const SIGN_OUT_AFTER_MS = 10 * 60_000;
const WARNED_KEY = 'shift-warning-seen';

const wasWarned = (endsAt) => {
  try {
    return sessionStorage.getItem(WARNED_KEY) === String(endsAt);
  } catch {
    return false;
  }
};
const rememberWarning = (endsAt) => {
  try {
    sessionStorage.setItem(WARNED_KEY, String(endsAt));
  } catch {
    // Without storage the reminder may show again after a reload.
  }
};

const RequestForm = ({ onSent }) => {
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await shiftAccessAPI.requestAccess({ reason: reason.trim(), requestType: 'shift_extension' });
      toast.success('Request sent');
      onSent();
    } catch {
      // The reason it failed is already shown by the request handler; what they typed is kept.
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={send} className="space-y-3 text-left">
      <label className="block text-sm">Why do you need more time?
        <textarea
          required
          minLength={5}
          maxLength={500}
          rows={3}
          className="textarea textarea-bordered mt-1 w-full"
          placeholder="For example: covering the night shift for Nurse Grace"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <button type="submit" className="btn btn-primary w-full" disabled={sending || reason.trim().length < 5}>
        <FaPaperPlane /> {sending ? 'Sending' : 'Send to HR and administrators'}
      </button>
    </form>
  );
};

/**
 * Closes the app when a shift ends and opens it again at the next shift or when extra
 * access is granted. The server refuses requests by itself; this only explains it.
 */
const ShiftGuard = ({ children }) => {
  const dispatch = useAppDispatch();
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const userId = user?.id || user?._id;
  const applies = Boolean(isAuthenticated && userId && !isShiftExempt(user?.role || user?.accountType));
  const [status, setStatus] = useState(null);
  const [timeLeft, setTimeLeft] = useState(null);
  const [warnedFor, setWarnedFor] = useState(null);
  const { pathname } = useLocation();
  const [asking, setAsking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const locked = applies && Boolean(status?.isLocked);

  const check = useCallback(async () => {
    try {
      const response = await shiftAccessAPI.getShiftStatus();
      const next = response?.data?.data;
      if (!next) return;
      syncServerClock(next.serverTime);
      setStatus(next);
    } catch {
      // Keep the last known state. The server still decides on every request.
    }
  }, []);

  const signOut = useCallback(async (name) => {
    setSigningOut(true);
    try {
      await dispatch(logoutUser());
    } finally {
      if (name) sayGoodbye(name, { reloading: true }); // only when they chose to leave
      window.location.replace('/login');
    }
  }, [dispatch]);

  useEffect(() => {
    setStatus(null);
    setAsking(false);
    if (!isAuthenticated || !userId) return undefined;
    check(); // Also sets the clock for people who are never locked.
    if (!applies) return undefined;
    const onLocked = (event) => setStatus({ ...event.detail, isLocked: true });
    const onVisible = () => document.visibilityState === 'visible' && check();
    const socket = getSocket();
    socket.on('shift:changed', check);
    window.addEventListener('shift-locked', onLocked);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      socket.off('shift:changed', check);
      window.removeEventListener('shift-locked', onLocked);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [applies, isAuthenticated, userId, check]);

  // Catches a computer that slept, or a rota change it did not hear about.
  useEffect(() => {
    if (!applies || locked) return undefined;
    const recheck = setInterval(check, RECHECK_OPEN_MS);
    return () => clearInterval(recheck);
  }, [applies, locked, check]);

  // Count down to the end of the shift, then ask the server again.
  useEffect(() => {
    setTimeLeft(null);
    if (!applies || locked || !status?.autoLogoutTime) return undefined;
    const end = new Date(status.autoLogoutTime).getTime();
    let asked = false;
    const tick = () => {
      const left = end - serverNow();
      setTimeLeft(left <= SHIFT_WARNING_MS ? Math.max(0, left) : null);
      if (left <= 0 && !asked) {
        asked = true;
        check();
      }
    };
    tick();
    const timer = setInterval(tick, 1_000);
    return () => clearInterval(timer);
  }, [applies, locked, status?.autoLogoutTime, status?.serverTime, check]);

  // A closed account opens by itself soon after a grant, but not hours later on an empty desk.
  useEffect(() => {
    if (!locked) return undefined;
    const recheck = setInterval(check, RECHECK_LOCKED_MS);
    const leave = setTimeout(signOut, SIGN_OUT_AFTER_MS);
    return () => {
      clearInterval(recheck);
      clearTimeout(leave);
    };
  }, [locked, check, signOut]);

  const waiting = Boolean(status?.pendingRequest);
  const endsAt = status?.autoLogoutTime;
  const isOffDay = Boolean(status?.isOffDay);
  // Only for someone on a shift that was set for them, not an off day or extra time by itself.
  const shiftEndsAt = applies && !locked && status?.shiftStartedAt && !isOffDay ? status.shiftEndsAt ?? endsAt : null;
  const closing = isOffDay ? 'Your off day starts' : shiftEndsAt && shiftEndsAt === endsAt ? 'Your shift ends' : 'Your account closes';
  const askForTime = useCallback(() => setAsking(true), []);
  const shift = useMemo(
    () => ({ timeLeft: locked ? null : timeLeft, endsAt, shiftEndsAt, closing, waiting, askForTime }),
    [locked, timeLeft, endsAt, shiftEndsAt, closing, waiting, askForTime]
  );
  // Shown once for each shift end, so extra time brings a new reminder.
  const showWarning = applies && timeLeft > 0 && !asking && warnedFor !== endsAt && !wasWarned(endsAt);
  const closeWarning = () => {
    rememberWarning(endsAt);
    setWarnedFor(endsAt);
  };
  const sent = () => {
    setAsking(false);
    check();
  };

  if (locked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-base-200 p-4">
        <section className="w-full max-w-md space-y-5 rounded-2xl border border-base-300 bg-base-100 p-6 text-center sm:p-8" aria-labelledby="shift-locked-title">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-warning/20 text-2xl text-base-content">
            <FaClock />
          </span>
          <div className="space-y-2">
            <h1 id="shift-locked-title" className="text-xl font-semibold text-base-content">{status.isOffDay ? 'Today is your off day' : 'You are not on shift'}</h1>
            <p className="text-sm text-base-content/75">
              {status.nextAllowedLoginTime
                ? `Your account opens again on ${lagosDayAndTime(status.nextAllowedLoginTime)}.`
                : 'Please contact HR or an administrator.'}
            </p>
          </div>
          {waiting ? (
            <p role="status" className="rounded-xl bg-base-200 p-4 text-sm">
              Your request for more time is waiting for HR or an administrator. This page opens by itself once it is approved.
            </p>
          ) : (
            <RequestForm onSent={sent} />
          )}
          <button type="button" className="btn btn-ghost w-full" onClick={() => signOut(user?.firstName)} disabled={signingOut}>
            <FaSignOutAlt /> Log out
          </button>
        </section>
      </main>
    );
  }

  return (
    <ShiftContext.Provider value={shift}>
      {children}
      {/* On the page body, above every other window, so it is always seen. */}
      {showWarning && createPortal(
        <div className="modal modal-open z-[100001]" role="alertdialog" aria-modal="true" aria-labelledby="shift-ending-title" aria-describedby="shift-ending-text" onKeyDown={(e) => e.key === 'Escape' && closeWarning()}>
          <div className="modal-box max-w-md space-y-4 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-warning/20 text-2xl text-base-content">
              <FaClock />
            </span>
            <h2 id="shift-ending-title" className="text-xl font-semibold">
              {closing} soon
            </h2>
            <p role="timer" className="text-4xl font-bold tabular-nums">{formatCountdown(timeLeft)}</p>
            <p id="shift-ending-text" className="text-sm text-base-content/75">
              Your account closes at {lagosClock(endsAt)}. Save your work and hand over before then.
            </p>
            <div className="flex flex-col gap-2">
              <button type="button" autoFocus className="btn btn-primary" onClick={closeWarning}>Okay, I understand</button>
              {!waiting && (
                <button type="button" className="btn btn-ghost" onClick={() => { closeWarning(); askForTime(); }}>Ask for more time</button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
      {timeLeft !== null && timeLeft <= SHIFT_WARNING_MS / 2 && !showWarning && !isDashboardPath(pathname) && (
        <div role="status" className="fixed inset-x-3 bottom-4 z-[80] mx-auto flex max-w-xl flex-col gap-3 rounded-2xl border border-warning bg-base-100 p-4 shadow-xl sm:flex-row sm:items-center">
          <FaClock className="hidden h-5 w-5 shrink-0 text-warning sm:block" />
          <p className="flex-1 text-sm text-base-content">
            <strong>{closing} at {lagosClock(endsAt)}</strong>
            <span className="tabular-nums">{` (${formatCountdown(timeLeft)} left)`}</span>. Save your work before then.
          </p>
          {waiting ? (
            <span className="text-sm text-base-content/70">Request sent</span>
          ) : (
            <button type="button" className="btn btn-sm btn-primary" onClick={askForTime}>Ask for more time</button>
          )}
        </div>
      )}
      {asking && createPortal(
        <div className="modal modal-open z-[100001]" role="dialog" aria-modal="true" aria-labelledby="more-time-title">
          <div className="modal-box space-y-4">
            <h2 id="more-time-title" className="text-lg font-semibold">Ask for more time</h2>
            <RequestForm onSent={sent} />
            <button type="button" className="btn btn-ghost w-full" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </div>,
        document.body
      )}
    </ShiftContext.Provider>
  );
};

export default ShiftGuard;

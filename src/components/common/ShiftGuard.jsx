import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FaClock, FaPaperPlane, FaSignOutAlt } from 'react-icons/fa';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logoutUser } from '@/store/slices/authSlice';
import shiftAccessAPI from '@/services/api/shiftAccessAPI';
import { getSocket } from '@/services/socket';
import { isShiftExempt, lagosClock, lagosDayAndTime } from '@/utils/shiftTimes';

const RECHECK_LOCKED_MS = 30_000;
const SIGN_OUT_AFTER_MS = 10 * 60_000;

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
  const [minutesLeft, setMinutesLeft] = useState(null);
  const [asking, setAsking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const clockOffset = useRef(0);
  const locked = applies && Boolean(status?.isLocked);

  const check = useCallback(async () => {
    try {
      const response = await shiftAccessAPI.getShiftStatus();
      const next = response?.data?.data;
      if (!next) return;
      clockOffset.current = new Date(next.serverTime).getTime() - Date.now();
      setStatus(next);
    } catch {
      // Keep the last known state. The server still decides on every request.
    }
  }, []);

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await dispatch(logoutUser());
    } finally {
      window.location.replace('/login');
    }
  }, [dispatch]);

  useEffect(() => {
    setStatus(null);
    setAsking(false);
    if (!applies) return undefined;
    check();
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
  }, [applies, userId, check]);

  // Count down to the end of the shift, then ask the server again.
  useEffect(() => {
    setMinutesLeft(null);
    if (!applies || locked || !status?.autoLogoutTime) return undefined;
    const end = new Date(status.autoLogoutTime).getTime();
    let asked = false;
    const tick = () => {
      const left = end - (Date.now() + clockOffset.current);
      setMinutesLeft(left <= 15 * 60_000 ? Math.max(0, Math.ceil(left / 60_000)) : null);
      if (left <= 0 && !asked) {
        asked = true;
        check();
      }
    };
    tick();
    const timer = setInterval(tick, 5_000);
    return () => clearInterval(timer);
  }, [applies, locked, status?.autoLogoutTime, check]);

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
            <h1 id="shift-locked-title" className="text-xl font-semibold text-base-content">{status.isOffDay ? 'Today is your off day' : 'Your shift has ended'}</h1>
            <p className="text-sm text-base-content/75">
              {status.nextAllowedLoginTime
                ? `Your account opens again on ${lagosDayAndTime(status.nextAllowedLoginTime)}.`
                : 'No new shift has been set for you yet. Please contact HR or an administrator.'}
            </p>
          </div>
          {waiting ? (
            <p role="status" className="rounded-xl bg-base-200 p-4 text-sm">
              Your request for more time is waiting for HR or an administrator. This page opens by itself once it is approved.
            </p>
          ) : (
            <RequestForm onSent={sent} />
          )}
          <button type="button" className="btn btn-ghost w-full" onClick={signOut} disabled={signingOut}>
            <FaSignOutAlt /> Log out
          </button>
        </section>
      </main>
    );
  }

  return (
    <>
      {children}
      {minutesLeft !== null && (
        <div role="status" className="fixed inset-x-3 bottom-4 z-[80] mx-auto flex max-w-xl flex-col gap-3 rounded-2xl border border-warning bg-base-100 p-4 shadow-xl sm:flex-row sm:items-center">
          <FaClock className="hidden h-5 w-5 shrink-0 text-warning sm:block" />
          <p className="flex-1 text-sm text-base-content">
            <strong>{status.isOffDay ? 'Your off day starts' : 'Your shift ends'} at {lagosClock(status.autoLogoutTime)}</strong>
            {` (${minutesLeft <= 1 ? 'less than a minute' : `${minutesLeft} minutes`} left). Save your work before then.`}
          </p>
          {waiting ? (
            <span className="text-sm text-base-content/70">Request sent</span>
          ) : (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setAsking(true)}>Ask for more time</button>
          )}
        </div>
      )}
      {asking && (
        <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="more-time-title">
          <div className="modal-box space-y-4">
            <h2 id="more-time-title" className="text-lg font-semibold">Ask for more time</h2>
            <RequestForm onSent={sent} />
            <button type="button" className="btn btn-ghost w-full" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </div>
      )}
    </>
  );
};

export default ShiftGuard;

// Many hospital computers have the wrong time, so the whole app uses the server's clock (see hospitalDate.js).
// After each sync the time moves on with a counter that changing the computer's clock does not touch.
const KEY = 'server-clock-offset';

const readOffset = () => {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
};

/** The computer's own clock, which may be wrong. */
const deviceNow = () => (Date.device || Date).now();

let storedOffset = readOffset();
let synced = null;
const onFirstSync = new Set();

/** Runs once the server's time is known on this page, when the time may jump. Returns how to cancel it. */
export const whenClockIsSet = (run) => {
  if (synced) return () => {};
  onFirstSync.add(run);
  return () => onFirstSync.delete(run);
};

export const syncServerClock = (serverTime) => {
  const at = new Date(serverTime).getTime();
  if (!Number.isFinite(at)) return;
  const isFirst = !synced;
  synced = { at, counter: performance.now() };
  storedOffset = at - deviceNow();
  try {
    localStorage.setItem(KEY, String(Math.round(storedOffset)));
  } catch {
    // Only the first moments after a reload are affected.
  }
  if (isFirst) {
    onFirstSync.forEach((run) => run());
    onFirstSync.clear();
  }
};

const SLACK_MS = 3_000;

/**
 * Every answer from the server says what time it is there. It was written between sending the request and
 * now, so the clock is only set again when that cannot be true, or when it was never set.
 */
export const syncFromAnswer = (serverTime, sentAt) => {
  const at = new Date(serverTime).getTime();
  if (!serverTime || !Number.isFinite(at)) return;
  const fits = at >= sentAt - SLACK_MS && at <= serverNow() + SLACK_MS;
  if (!synced || !fits) syncServerClock(at);
};

/** Now, in milliseconds, by the server's clock. */
export const serverNow = () =>
  synced ? synced.at + (performance.now() - synced.counter) : deviceNow() + storedOffset;

const readToken = (token) => {
  const part = String(token || '').split('.')[1];
  return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
};

/** A sign-in that was just issued carries the server's time. Call this only right after signing in. */
export const syncFromNewToken = (token) => {
  try {
    const { iat } = readToken(token);
    if (iat) syncServerClock(iat * 1000);
  } catch {
    // The next shift check sets the clock.
  }
};

/**
 * False until the server's time is known on this page: a computer whose clock resets when it is
 * switched on must not sign people out. The server refuses an expired sign-in by itself.
 */
export const isTokenExpired = (token) => {
  if (!synced) return false;
  try {
    const { exp } = readToken(token);
    return Boolean(exp) && serverNow() >= exp * 1000;
  } catch {
    return false;
  }
};

/** The Lagos day of a moment, as 2027-01-31. */
export const dayText = (at) => new Date(new Date(at).getTime() + 3_600_000).toISOString().slice(0, 10);

/** Today in Lagos, as 2027-01-31. */
export const todayText = () => dayText(serverNow());

/** Today in Lagos, as a date at noon so it stays the same day in any time zone. */
export const lagosToday = () =>
  new Date(`${new Date(serverNow() + 3_600_000).toISOString().slice(0, 10)}T12:00:00`);

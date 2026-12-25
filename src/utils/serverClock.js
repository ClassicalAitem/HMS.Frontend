// Many hospital computers have the wrong time, so anything about shifts or sign-in uses the
// server's clock. After each sync the time moves on with a counter that changing the computer's
// clock does not touch.
const KEY = 'server-clock-offset';

const readOffset = () => {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
};

let storedOffset = readOffset();
let synced = null;

export const syncServerClock = (serverTime) => {
  const at = new Date(serverTime).getTime();
  if (!Number.isFinite(at)) return;
  synced = { at, counter: performance.now() };
  storedOffset = at - Date.now();
  try {
    localStorage.setItem(KEY, String(Math.round(storedOffset)));
  } catch {
    // Only the first moments after a reload are affected.
  }
};

/** Now, in milliseconds, by the server's clock. */
export const serverNow = () =>
  synced ? synced.at + (performance.now() - synced.counter) : Date.now() + storedOffset;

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

/** Today in Lagos, as a date at noon so it stays the same day in any time zone. */
export const lagosToday = () =>
  new Date(`${new Date(serverNow() + 3_600_000).toISOString().slice(0, 10)}T12:00:00`);

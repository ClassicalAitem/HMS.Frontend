export const SHIFT_WARNING_MS = 30 * 60_000;

/** "29:05" */
export const formatCountdown = (ms) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/** The front page of a role, for example /dashboard/nurse or /cashier/dashboard. */
export const isDashboardPath = (pathname) => /^\/dashboard\/[^/]+\/?$|\/dashboard\/?$/.test(pathname);

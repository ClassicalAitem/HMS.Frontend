// Shift times are always Lagos times, whatever the computer's own time zone is.
const LAGOS = 'Africa/Lagos';

export const lagosClock = (value) =>
  new Date(value).toLocaleTimeString('en-GB', { timeZone: LAGOS, hour: '2-digit', minute: '2-digit' });

export const lagosDayAndTime = (value) =>
  `${new Date(value).toLocaleDateString('en-GB', { timeZone: LAGOS, weekday: 'short', day: 'numeric', month: 'short' })}, ${lagosClock(value)}`;

/** Value for a datetime-local input, in Lagos time. */
export const toLagosInput = (date) => {
  const shifted = new Date(date.getTime() + 3600000);
  return shifted.toISOString().slice(0, 16);
};

export const fromLagosInput = (value) => new Date(`${value}:00+01:00`);

export const EXEMPT_SHIFT_ROLES = ['super-admin', 'superadmin', 'developer', 'admin', 'medical-director', 'human-resource', 'hr'];

export const isShiftExempt = (role) =>
  EXEMPT_SHIFT_ROLES.includes(String(role || '').toLowerCase().trim().replace(/[_ ]/g, '-'));

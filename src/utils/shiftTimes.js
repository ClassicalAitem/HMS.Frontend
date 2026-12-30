// Shift times are always Lagos times, whatever the computer's own time zone is.
const LAGOS = 'Africa/Lagos';

export const lagosClock = (value) =>
  new Date(value).toLocaleTimeString('en-GB', { timeZone: LAGOS, hour: '2-digit', minute: '2-digit' });

export const lagosDayAndTime = (value) =>
  `${new Date(value).toLocaleDateString('en-GB', { timeZone: LAGOS, weekday: 'short', day: 'numeric', month: 'short' })}, ${lagosClock(value)}`;

const lagosDate = (value) => new Date(value).toLocaleDateString('en-CA', { timeZone: LAGOS });

/** "Your shift ends at 20:00", with the day when that is not today. */
export const shiftEndText = (endsAt, now) => {
  const day = lagosDate(endsAt);
  if (day === lagosDate(now)) return `Your shift ends at ${lagosClock(endsAt)}`;
  if (day === lagosDate(now + 86_400_000)) return `Your shift ends tomorrow at ${lagosClock(endsAt)}`;
  return `Your shift ends on ${lagosDayAndTime(endsAt)}`;
};

/** A 24 hour shift, for example 08:00 to 08:00 the next day. */
export const isFullDayShift = (entry) =>
  Boolean(entry?.shift !== 'off' && entry?.startsAt && entry?.endsAt)
  && new Date(entry.endsAt) - new Date(entry.startsAt) === 86_400_000;

/** Finished shifts are kept as a record. One without times is over when its day ends in Lagos. */
export const isShiftOver = (entry, now) =>
  (entry.endsAt ? new Date(entry.endsAt).getTime() : Date.parse(`${String(entry.date).slice(0, 10)}T23:00:00Z`)) <= now;

/** Value for a datetime-local input, in Lagos time. */
export const toLagosInput = (date) => {
  const shifted = new Date(date.getTime() + 3600000);
  return shifted.toISOString().slice(0, 16);
};

export const fromLagosInput = (value) => new Date(`${value}:00+01:00`);

export const EXEMPT_SHIFT_ROLES = ['super-admin', 'superadmin', 'developer', 'admin', 'medical-director', 'human-resource', 'hr'];

export const isShiftExempt = (role) =>
  EXEMPT_SHIFT_ROLES.includes(String(role || '').toLowerCase().trim().replace(/[_ ]/g, '-'));

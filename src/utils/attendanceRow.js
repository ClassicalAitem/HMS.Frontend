import { describeAction } from './staffAction.js';

const TZ = 'Africa/Lagos';
const MINUTE = 60_000;
/** A few minutes either side of the shift time is still on time. */
const GRACE = 15;

const dayOf = (value) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(value));
const clock = (value) =>
  new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(value));
const shortDay = (value) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(value));

/** The time, with the date in front when it is not the day the shift started. */
const timeOn = (value, date) => (dayOf(value) === date ? clock(value) : `${shortDay(value)}, ${clock(value)}`);

const withDay = (value) => `${shortDay(value)}, ${clock(value)}`;
/** Both days are named when a shift passes midnight. */
const rangeOf = (from, to) =>
  dayOf(from) === dayOf(to) ? `${clock(from)} to ${clock(to)}` : `${withDay(from)} to ${withDay(to)}`;

export const formatLength = (minutes) => {
  const total = Math.max(0, Math.floor(minutes));
  return `${Math.floor(total / 60)}h ${total % 60}m`;
};
/** Without the hours when there are none, for "Late 20m". */
const shortLength = (minutes) => formatLength(minutes).replace(/^0h /, '');
const minutesBetween = (from, to) => (new Date(to) - new Date(from)) / MINUTE;

/** What the attendance tables show for one shift. All times are Lagos. */
export const readAttendance = (log, now = new Date()) => {
  const { date, checkInTime, shiftStart, shiftEnd, lastAction } = log;
  // The row is saved every few minutes, so an action can be a little newer.
  const checkOutTime =
    lastAction && new Date(lastAction.at) > new Date(log.checkOutTime) ? lastAction.at : log.checkOutTime;
  const action = lastAction && describeAction(lastAction.action);
  const late = shiftStart ? minutesBetween(shiftStart, checkInTime) : 0;
  const early = shiftEnd && new Date(shiftEnd) <= now ? minutesBetween(checkOutTime, shiftEnd) : 0;
  return {
    shift: shiftStart && shiftEnd ? `${clock(shiftStart)} to ${clock(shiftEnd)}` : '',
    firstLogin: timeOn(checkInTime, date),
    lastLogin: timeOn(log.lastLoginTime || checkInTime, date),
    lastActivity: action ? `${action.text}${lastAction.status === 'Success' ? '' : ' (did not save)'}` : '',
    lastActivityTime: action ? timeOn(lastAction.at, date) : '',
    endpoint: action?.endpoint || '',
    range: rangeOf(checkInTime, checkOutTime),
    hours: formatLength(minutesBetween(checkInTime, checkOutTime)),
    late: late > GRACE ? `Late ${shortLength(late)}` : '',
    leftEarly: early > GRACE ? `Left ${shortLength(early)} early` : '',
    /** Counted per day, before night shifts were kept together. */
    isOld: !log.perShift,
  };
};

export const ATTENDANCE_COLUMNS = [
  { key: 'date', label: 'Shift Date' },
  { key: 'userName', label: 'Staff Name' },
  { key: 'userRole', label: 'Role' },
  { key: 'shift', label: 'Shift Time' },
  { key: 'firstLogin', label: 'First Login' },
  { key: 'lastLogin', label: 'Last Login' },
  { key: 'range', label: 'From and To' },
  { key: 'hours', label: 'Total Hours' },
  { key: 'lastActivity', label: 'Last Activity' },
  { key: 'lastActivityTime', label: 'Last Activity Time' },
  { key: 'endpoint', label: 'Endpoint' },
  { key: 'note', label: 'Note' },
];

export const attendanceForExport = (log) => {
  const row = readAttendance(log);
  return {
    date: log.date,
    userName: log.userName,
    userRole: log.userRole,
    ...row,
    lastLogin: row.isOld ? '' : row.lastLogin,
    note: [row.late, row.leftEarly, row.isOld && 'Old counting'].filter(Boolean).join(', '),
  };
};

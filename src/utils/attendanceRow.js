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

export const formatLength = (minutes) => {
  const total = Math.max(0, Math.floor(minutes));
  return `${Math.floor(total / 60)}h ${total % 60}m`;
};
/** Without the hours when there are none, for "Late 20m". */
const shortLength = (minutes) => formatLength(minutes).replace(/^0h /, '');
const minutesBetween = (from, to) => (new Date(to) - new Date(from)) / MINUTE;

/** What the attendance tables show for one shift. All times are Lagos. */
export const readAttendance = (log, now = new Date()) => {
  const { date, checkInTime, checkOutTime, shiftStart, shiftEnd } = log;
  const late = shiftStart ? minutesBetween(shiftStart, checkInTime) : 0;
  const early = shiftEnd && new Date(shiftEnd) <= now ? minutesBetween(checkOutTime, shiftEnd) : 0;
  return {
    shift: shiftStart && shiftEnd ? `${clock(shiftStart)} to ${clock(shiftEnd)}` : '',
    firstLogin: timeOn(checkInTime, date),
    lastLogin: timeOn(log.lastLoginTime || checkInTime, date),
    lastActive: timeOn(checkOutTime, date),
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
  { key: 'lastActive', label: 'Last Active' },
  { key: 'hours', label: 'Hours' },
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

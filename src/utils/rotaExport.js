import { buildXlsx, excelDay } from './xlsx.js';
import { isFullDayShift, lagosClock } from './shiftTimes.js';

const KINDS = ['Morning', 'Afternoon', 'Night', '24 hours', 'Off'];
const titleCase = (text) => String(text).replace(/(^|[\s-])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase());

const kindOf = (entry) =>
  isFullDayShift(entry) ? '24 hours' : entry.shift.charAt(0).toUpperCase() + entry.shift.slice(1);
const hasTimes = (entry) => entry.shift !== 'off' && entry.startsAt && entry.endsAt;
const hoursOf = (entry) =>
  hasTimes(entry) ? Math.round(((new Date(entry.endsAt) - new Date(entry.startsAt)) / 3_600_000) * 100) / 100 : 0;
const dayTitle = (key) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

/**
 * The rota on screen as two sheets: the same grid with totals, and one row for each shift.
 * people: [{ id, name, role }]; entryFor(id, day), isOnLeave(id, day) and holidayName(day) read the page's data.
 */
export const rotaSheets = ({ people, days, entryFor, isOnLeave, holidayName }) => {
  const grid = [[
    'Staff', 'Role',
    ...days.map((day) => (holidayName(day) ? `${dayTitle(day)}\n${holidayName(day)}` : dayTitle(day))),
    ...KINDS.map((kind) => (kind === 'Off' ? 'Off days' : kind)), 'Leave days', 'Hours',
  ]];
  const list = [['Date', 'Staff', 'Role', 'Shift', 'Starts', 'Ends', 'Hours']];

  for (const person of people) {
    const name = titleCase(person.name);
    const totals = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
    let leave = 0;
    let hours = 0;
    const cells = days.map((day) => {
      if (isOnLeave(person.id, day)) {
        leave += 1;
        list.push([excelDay(day), name, person.role, 'On leave']);
        return 'On leave';
      }
      const entry = entryFor(person.id, day);
      if (!entry) return '';
      const kind = kindOf(entry);
      totals[kind] += 1;
      hours += hoursOf(entry);
      const times = hasTimes(entry) ? [lagosClock(entry.startsAt), lagosClock(entry.endsAt)] : null;
      list.push([excelDay(day), name, person.role, kind, times?.[0], times?.[1], times ? hoursOf(entry) : null]);
      return times ? `${kind}\n${times.join(' to ')}` : kind;
    });
    grid.push([name, person.role, ...cells, ...KINDS.map((kind) => totals[kind]), leave, Math.round(hours * 100) / 100]);
  }

  list.splice(1, list.length - 1, ...list.slice(1).sort((a, b) => a[0].day - b[0].day));
  return [
    { name: 'Rota', rows: grid, widths: [26, 20, ...days.map(() => 15), ...KINDS.map(() => 10), 11, 9], frozenColumns: 2 },
    { name: 'All shifts', rows: list, widths: [18, 26, 20, 12, 9, 9, 8] },
  ];
};

export const buildRotaFile = (data) => buildXlsx(rotaSheets(data));

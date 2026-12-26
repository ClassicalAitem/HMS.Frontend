import test from 'node:test';
import assert from 'node:assert/strict';
import { attendanceForExport, readAttendance } from './attendanceRow.js';

const night = {
  date: '2026-12-25',
  perShift: true,
  shiftStart: '2026-12-25T16:00:00Z', // 5pm Lagos
  shiftEnd: '2026-12-26T07:00:00Z', // 8am
  checkInTime: '2026-12-25T16:05:00Z',
  lastLoginTime: '2026-12-26T01:10:00Z',
  checkOutTime: '2026-12-26T07:02:00Z',
};
const after = new Date('2026-12-26T09:00:00Z');

test('a night shift shows the next day beside its later times', () => {
  const row = readAttendance(night, after);
  assert.equal(row.shift, '5:00 PM to 8:00 AM');
  assert.equal(row.firstLogin, '5:05 PM');
  assert.equal(row.lastLogin, '26 Dec, 2:10 AM');
  assert.equal(row.range, '25 Dec, 5:05 PM to 26 Dec, 8:02 AM');
  assert.equal(row.lastActivity, '');
  assert.equal(row.hours, '14h 57m');
  assert.equal(row.late + row.leftEarly, '');
});

test('the last action is shown in words with its time, and can be newer than the row', () => {
  const lastAction = { action: 'POST /api/v1/vital', status: 'Success', at: '2026-12-26T07:05:00Z' };
  const row = readAttendance({ ...night, lastAction }, after);
  assert.equal(row.lastActivity, 'Recorded vitals');
  assert.equal(row.lastActivityTime, '26 Dec, 8:05 AM');
  assert.equal(row.endpoint, 'POST /vital');
  assert.equal(row.hours, '15h 0m');
  const day = { ...night, checkOutTime: '2026-12-25T18:00:00Z' };
  assert.equal(readAttendance(day, after).range, '5:05 PM to 7:00 PM');
});

test('late and early are shown, but not early while the shift is still on', () => {
  const log = { ...night, checkInTime: '2026-12-25T16:40:00Z', checkOutTime: '2026-12-26T04:00:00Z' };
  assert.equal(readAttendance(log, after).late, 'Late 40m');
  assert.equal(readAttendance(log, after).leftEarly, 'Left 3h 0m early');
  assert.equal(readAttendance(log, new Date('2026-12-26T04:05:00Z')).leftEarly, '');
});

test('rows from the old counting are marked, with no last login made up', () => {
  const row = attendanceForExport({ date: '2026-12-25', checkInTime: '2026-12-25T00:04:00Z', checkOutTime: '2026-12-25T23:58:00Z' });
  assert.equal(row.note, 'Old counting');
  assert.equal(row.lastLogin, '');
  assert.equal(row.shift, '');
});

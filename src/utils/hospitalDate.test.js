import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

// Each zone runs on its own, because the date is replaced for the whole program.
const SCRIPT = `
import assert from 'node:assert/strict';
import { installHospitalDate } from './src/utils/hospitalDate.js';
import { syncServerClock, serverNow } from './src/utils/serverClock.js';
const before = new Date(0);
// This computer's own clock is 40 days slow
const Real = Date, now = Date.now;
Date.now = () => now() - 40 * 86400000;
installHospitalDate();
syncServerClock('2026-12-31T23:30:00Z');

const d = new Date();
assert.equal(Math.abs(d - Real.UTC(2026, 11, 31, 23, 30)) < 2000, true, 'now is the server time');
assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getDay(), d.getHours(), d.getMinutes()], [2027, 0, 1, 5, 0, 30]);
assert.equal(new Date(2027, 0, 1).toISOString(), '2026-12-31T23:00:00.000Z');
assert.equal(new Date('2027-01-01T08:00').toISOString(), '2027-01-01T07:00:00.000Z');
assert.equal(new Date('2027-07-01T08:00:00').toISOString(), '2027-07-01T07:00:00.000Z');
assert.equal(new Date('2027-01-01').toISOString(), '2027-01-01T00:00:00.000Z');
assert.equal(new Date('2027-01-01T08:00:00Z').toISOString(), '2027-01-01T08:00:00.000Z');
assert.equal(new Date('2027-01-01T08:00:00+01:00').toISOString(), '2027-01-01T07:00:00.000Z');
assert.equal(new Date('Jan 5, 2027').toISOString(), '2027-01-04T23:00:00.000Z');
const day = new Date('2027-01-01T20:15:00Z');
day.setHours(0, 0, 0, 0);
assert.equal(day.toISOString(), '2026-12-31T23:00:00.000Z');
day.setMonth(1, 3); day.setDate(day.getDate() + 30);
assert.equal(day.toISOString(), '2027-03-04T23:00:00.000Z');
assert.equal(new Date('2026-12-31T23:30:00Z').toDateString(), 'Fri Jan 01 2027');
assert.equal(new Date(new Date('2027-01-01T08:00:00Z').toString()).toISOString(), '2027-01-01T08:00:00.000Z');
assert.match(new Date('2027-01-01T08:00:00Z').toLocaleTimeString('en-GB'), /^09:00/);
assert.match(new Date('2026-12-31T23:30:00Z').toLocaleDateString('en-GB'), /^01\\/01\\/2027/);
assert.equal(new Date().getTimezoneOffset(), -60);
assert.ok(Number.isNaN(new Date('nonsense').getTime()) && String(new Date('nonsense')) === 'Invalid Date');
assert.ok(before instanceof Date && new Date() instanceof Date && new Date(d).getTime() === d.getTime());
assert.equal(typeof Date(), 'string');
assert.equal(JSON.stringify(new Date(0)), '"1970-01-01T00:00:00.000Z"');
assert.ok(Math.abs(Date.now() - serverNow()) < 50 && Number.isInteger(Date.now()));
assert.ok(Math.abs(Date.device.now() - (now() - 40 * 86400000)) < 50, 'the computer clock can still be read');
`;

for (const zone of ['Africa/Lagos', 'UTC', 'America/Los_Angeles', 'Europe/Paris', 'Asia/Kolkata']) {
  test(`dates are hospital time on a computer set to ${zone} with the wrong date`, () => {
    execFileSync(process.execPath, ['--input-type=module', '-e', SCRIPT], { env: { ...process.env, TZ: zone }, stdio: 'pipe' });
  });
}

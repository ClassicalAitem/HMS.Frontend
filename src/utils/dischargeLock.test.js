import test from 'node:test';
import assert from 'node:assert/strict';
import { getDischargeLockTime } from './dischargeLock.js';

test('a discharged admission becomes view only 5 hours after discharge', () => {
  assert.equal(
    getDischargeLockTime({ status: 'discharged', dischargedAt: '2026-12-29T11:46:00Z' }),
    new Date('2026-12-29T16:46:00Z').getTime()
  );
});

test('an admitted patient has no lock time', () => {
  assert.equal(getDischargeLockTime({ status: 'active' }), null);
  assert.equal(getDischargeLockTime(null), null);
});

test('a missing or broken discharge time counts as long ago', () => {
  assert.ok(getDischargeLockTime({ status: 'discharged' }) < Date.now());
  assert.ok(getDischargeLockTime({ status: 'discharged', dischargedAt: 'x' }) < Date.now());
});

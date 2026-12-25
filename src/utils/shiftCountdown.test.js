import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCountdown, isDashboardPath } from './shiftCountdown.js';

test('counts down in minutes and seconds and never goes below zero', () => {
  assert.equal(formatCountdown(30 * 60_000), '30:00');
  assert.equal(formatCountdown(65_000), '1:05');
  assert.equal(formatCountdown(400), '0:01');
  assert.equal(formatCountdown(-5000), '0:00');
});

test('knows each role front page from its other pages', () => {
  for (const path of ['/dashboard/nurse', '/dashboard/doctor/', '/cashier/dashboard', '/frontdesk/dashboard', '/accountant/dashboard']) {
    assert.equal(isDashboardPath(path), true, path);
  }
  for (const path of ['/dashboard/nurse/patient', '/cashier/incoming', '/profile']) {
    assert.equal(isDashboardPath(path), false, path);
  }
});

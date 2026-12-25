import { test } from 'node:test';
import assert from 'node:assert/strict';
import { festiveSeason, lagosYear, newYearCountdown, untilLagosMidnight } from './festive.js';

const at = (value) => Date.parse(value);

test('Christmas runs for the 25th and 26th in Lagos', () => {
  assert.equal(festiveSeason(at('2026-12-24T22:59:59Z')), null);
  assert.equal(festiveSeason(at('2026-12-24T23:00:00Z')), 'christmas');
  assert.equal(festiveSeason(at('2026-12-26T22:59:59Z')), 'christmas');
  assert.equal(festiveSeason(at('2026-12-26T23:00:00Z')), null);
});

test('New Year starts at 12am Lagos and lasts 24 hours', () => {
  assert.equal(festiveSeason(at('2026-12-31T22:59:59Z')), null);
  assert.equal(festiveSeason(at('2026-12-31T23:00:00Z')), 'new-year');
  assert.equal(lagosYear(at('2026-12-31T23:00:00Z')), 2027);
  assert.equal(festiveSeason(at('2027-01-01T22:59:59Z')), 'new-year');
  assert.equal(festiveSeason(at('2027-01-01T23:00:00Z')), null);
});

test('counts down the last ten seconds of the year only', () => {
  assert.equal(newYearCountdown(at('2026-12-31T22:59:49Z')), null);
  assert.equal(newYearCountdown(at('2026-12-31T22:59:50Z')), 10);
  assert.equal(newYearCountdown(at('2026-12-31T22:59:59.500Z')), 1);
  assert.equal(newYearCountdown(at('2026-12-31T23:00:00Z')), null);
  assert.equal(newYearCountdown(at('2026-12-30T22:59:55Z')), null);
  assert.equal(untilLagosMidnight(at('2026-12-31T22:59:50Z')), 10_000);
});

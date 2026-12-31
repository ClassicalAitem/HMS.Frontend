import assert from 'node:assert/strict';
import test from 'node:test';
import { isInRange, periodRange, visitsByPersonAndDay } from './attendedPeriod.js';

const at = (day, hour = 9) => new Date(2026, 11, day, hour);

test('today covers only the current day', () => {
  const range = periodRange('today', at(31));
  assert.equal(isInRange(at(31, 0), range), true);
  assert.equal(isInRange(at(30, 23), range), false);
  assert.equal(isInRange(new Date(2027, 0, 1), range), false);
  assert.equal(isInRange(null, range), false);
});

test('the week runs from Monday to Sunday, also across a new year', () => {
  // Monday 28 December 2026 to Sunday 3 January 2027
  for (const now of [at(28, 0), at(31), new Date(2027, 0, 3, 23)]) {
    const range = periodRange('week', now);
    assert.deepEqual([range.startAt, range.endAt], [at(28, 0), new Date(2027, 0, 4)]);
  }
  assert.equal(isInRange(at(27, 23), periodRange('week', at(31))), false);
});

test('a person has one row a day, and a dependant is never joined to the main patient', () => {
  const rows = visitsByPersonAndDay([
    { patientId: 'P', source: 'Consultation', diagnosis: 'first', createdAt: at(29, 8) },
    { patientId: 'P', source: 'Consultation', diagnosis: 'second', createdAt: at(29, 10) },
    { patientId: 'P', source: 'Antenatal', diagnosis: 'Antenatal visit', createdAt: at(29, 9) },
    { patientId: 'P', source: 'Consultation', diagnosis: 'later', createdAt: at(31) },
    { patientId: 'P', dependantId: 'D', source: 'Consultation', diagnosis: 'child', createdAt: at(30) },
  ]);
  assert.deepEqual(rows.map((row) => [row.dependantId || row.patientId, row.diagnosis, row.sources]), [
    ['P', 'later', ['Consultation']],
    ['D', 'child', ['Consultation']],
    ['P', 'second', ['Consultation', 'Antenatal']],
  ]);
  assert.equal(new Set(rows.map((row) => row.id)).size, 3);
});

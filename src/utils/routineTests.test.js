import test from 'node:test';
import assert from 'node:assert/strict';
import { filledRoutineTests, routineTestsOf, routineTestValue } from './routineTests.js';

const lab = (value) => ({ value, resultedAt: '2026-12-30' });
const find = (record, name) => routineTestsOf(record).find((item) => item.name === name);

test('the lab result shows where nothing was typed, and typed values fill the rest', () => {
  const record = { routineTest: [{ RVS: 'Negative' }], labRoutineTests: { PCV: lab('34%') } };
  assert.equal(routineTestValue(record, 'PCV'), '34%');
  assert.equal(routineTestValue(record, 'RVS'), 'Negative');
  assert.equal(routineTestValue(record, 'VDRL'), '');
  assert.deepEqual(filledRoutineTests(record), [{ PCV: '34%', RVS: 'Negative' }]);
});

test('a typed value that differs from the lab is kept beside it, the same value is not repeated', () => {
  const record = { routineTest: [{ ABO: 'A+', PCV: '34' }], labRoutineTests: { ABO: lab('O+'), PCV: lab('34%') } };
  assert.equal(find(record, 'ABO').value, 'O+');
  assert.equal(find(record, 'ABO').typed, 'A+');
  assert.equal(find(record, 'PCV').typed, undefined);
});

test('older records and empty ones', () => {
  assert.equal(routineTestValue({ routineTest: { genotype: 'AS' } }, 'GENOTYPE'), 'AS');
  assert.deepEqual(filledRoutineTests({}), []);
  assert.equal(routineTestsOf(null).length, 6);
});

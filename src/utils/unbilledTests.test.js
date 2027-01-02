import assert from 'node:assert/strict';
import test from 'node:test';
import { findUnbilledTests } from './billLineMatch.js';

const tests = [{ name: 'Malaria' }, { name: 'FBC' }];
const billed = (...names) => [{ itemDetails: names.map((description) => ({ investigationId: 'lab1', description })) }];

test('only the tests that are not on a bill are offered, whichever page billed them', () => {
  assert.deepEqual(findUnbilledTests({ _id: 'lab1' }, tests, []), tests);
  assert.deepEqual(findUnbilledTests({ _id: 'lab1' }, tests, billed('Malaria')), [tests[1]]);
  assert.deepEqual(findUnbilledTests({ _id: 'lab1' }, tests, billed('FBC (Lab Test)')), [tests[0]]);
  assert.deepEqual(findUnbilledTests({ _id: 'lab2' }, tests, billed('Malaria')), tests);
});

test('the same test ordered twice is offered until both are billed', () => {
  const twice = ['Malaria', 'Malaria'];
  assert.equal(findUnbilledTests({ _id: 'lab1' }, twice, billed('Malaria')).length, 1);
  assert.equal(findUnbilledTests({ _id: 'lab1' }, twice, billed('Malaria', 'Malaria')).length, 0);
});

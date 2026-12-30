import test from 'node:test';
import assert from 'node:assert/strict';
import { isRecordAskedFor } from './antenatalOwner.js';

const ada = { _id: 'r1', dependantId: 'ada' };
const mum = { _id: 'r2' };

test('only the person and record asked for can be opened', () => {
  assert.equal(isRecordAskedFor(ada, { recordId: 'r1', dependantId: 'ada' }), true);
  assert.equal(isRecordAskedFor(mum, { recordId: 'r2', dependantId: null }), true);
  assert.equal(isRecordAskedFor(ada, { dependantId: 'bisi' }), false);
  assert.equal(isRecordAskedFor(ada, { dependantId: null }), false);
  assert.equal(isRecordAskedFor(mum, { dependantId: 'ada' }), false);
  assert.equal(isRecordAskedFor(ada, { recordId: 'r2', dependantId: 'ada' }), false);
});

test('a page opened from its address has nothing to compare with, and an empty answer is refused', () => {
  assert.equal(isRecordAskedFor(ada, null), true);
  assert.equal(isRecordAskedFor(null, null), false);
  assert.equal(isRecordAskedFor({}, null), false);
});

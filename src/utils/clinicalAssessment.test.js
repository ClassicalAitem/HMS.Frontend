import test from 'node:test';
import assert from 'node:assert/strict';
import { saveClinicalAssessment, tickedWithoutFindings } from './clinicalAssessment.js';

const fakeApi = (over = {}) => {
  const calls = [];
  const record = (name, answer) => async (...args) => { calls.push([name, ...args]); return answer; };
  return {
    calls,
    getReviews: record('getReviews', { data: [] }),
    createReviews: record('createReviews'),
    getExamination: record('getExamination', { data: null }),
    createExamination: record('createExamination'),
    updateExamination: record('updateExamination'),
    ...over,
  };
};
const filled = {
  consultationId: 'c1', patientId: 'p1', dependantId: 'd1',
  reviews: [{ system: 'chest', findings: ' cough ', isNormal: false }, { system: 'urinary', findings: ' ', isNormal: false }],
  examination: { generalNotes: ' calm ', findings: [{ system: 'CVS', findings: 'S1 S2', isNormal: true }] },
};

test('saves what was written, for the right person, and leaves out empty rows', async () => {
  const api = fakeApi();
  assert.deepEqual(await saveClinicalAssessment({ ...filled, api }), []);
  assert.deepEqual(api.calls, [
    ['createReviews', [{ system: 'chest', findings: 'cough', isNormal: false, consultationId: 'c1', patientId: 'p1', dependantId: 'd1' }]],
    ['createExamination', { consultationId: 'c1', generalNotes: 'calm', findings: [{ system: 'CVS', findings: 'S1 S2', isNormal: true }] }],
  ]);
});

test('empty sections save nothing', async () => {
  const api = fakeApi();
  const empty = { reviews: [{ system: 'chest', findings: '', isNormal: false }], examination: { generalNotes: '', findings: [] } };
  assert.deepEqual(await saveClinicalAssessment({ ...filled, ...empty, api }), []);
  assert.deepEqual(api.calls, []);
});

test('one section failing does not stop the other, and is named', async () => {
  const api = fakeApi({ createExamination: async () => { throw new Error('offline'); } });
  assert.deepEqual(await saveClinicalAssessment({ ...filled, api }), ['Examination']);
  assert.equal(api.calls[0][0], 'createReviews');
});

test('trying again never saves a section twice', async () => {
  const api = fakeApi({
    getReviews: async () => ({ data: [{ id: 'r1' }] }),
    getExamination: async () => ({ data: { id: 'e1' } }),
  });
  assert.deepEqual(await saveClinicalAssessment({ ...filled, retrying: true, api }), []);
  assert.deepEqual(api.calls.map(([name, id]) => [name, id]), [['updateExamination', 'e1']]);
});

test('finds an entry ticked Normal with nothing written', () => {
  assert.equal(tickedWithoutFindings([{ system: 'CVS', findings: ' ', isNormal: true }]).system, 'CVS');
  assert.equal(tickedWithoutFindings(filled.examination.findings), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { laterVisitChanges, withRecordSections } from './antenatalItems.js';

const toSave = {
  medicalHistories: [{ kidney: 'x' }],
  familyHistories: [{ twins: 'x' }],
  obstetricHistories: [{ itemId: 'birth' }],
  presentPregnancyHistories: [{ itemId: 'pregnancy' }],
  complaints: [{ itemId: 'pain' }],
  routineTest: [{ PCV: '31%' }],
};

test('a later visit leaves out the one-time sections and never removes what they hold', () => {
  assert.deepEqual(laterVisitChanges(['birth', 'pregnancy', 'pain', 'exam'], toSave), {
    complaints: [{ itemId: 'pain' }],
    routineTest: [{ PCV: '31%' }],
    removedItemIds: ['exam'],
  });
});

test('unsaved typing from before cannot bring back or take away a section that is not shown', () => {
  const onRecord = {
    previousMedicalHistory: { kidney: 'x' }, familyHistory: {}, previousObstetricHistory: [{ itemId: 'birth' }],
    presentPregnancies: [{ itemId: 'pregnancy' }], complaints: [],
  };
  const typed = { presentPregnancy: { headache: 'Yes' }, previousObstetricHistory: [], complaints: [{ complaint: 'Pain' }] };
  const form = withRecordSections(typed, onRecord);
  assert.deepEqual(form.previousObstetricHistory, [{ itemId: 'birth' }]);
  assert.deepEqual(form.presentPregnancies, [{ itemId: 'pregnancy' }]);
  assert.deepEqual(form.complaints, [{ complaint: 'Pain' }]);
});

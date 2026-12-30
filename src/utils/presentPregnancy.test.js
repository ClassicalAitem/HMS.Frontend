import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newPregnancyEntry, pregnancyEntriesOf, pregnancyEntriesToForm, pregnancyEntriesToSave, pregnancyOf, upgradePregnancyDraft,
} from './presentPregnancy.js';

const record = {
  presentPregnancyHistories: [
    { itemId: 'a', locked: true, Date: '2026-11-01T00:00:00.000Z', LMP: '2026-08-01', EDD: '2027-05-08', headache: 'Yes' },
    { itemId: 'b', Date: '2026-12-29T00:00:00.000Z', durationOfPregnancyInWeek: '21', headache: 'No' },
  ],
};

test('the newest visit comes first and the due date is still found', () => {
  assert.deepEqual(pregnancyEntriesOf(record).map((entry) => entry.itemId), ['b', 'a']);
  const now = pregnancyOf(record);
  assert.equal(now.headache, 'No');
  assert.equal(now.EDD, '2027-05-08');
  assert.deepEqual(pregnancyOf({}), {});
});

test('a record keeps its ids, dates and answers through the form', () => {
  const form = pregnancyEntriesToForm(record);
  assert.equal(form[0].locked, true);
  assert.equal(form[1].date, '2026-12-29');
  assert.deepEqual(pregnancyEntriesToSave(form)[0], {
    itemId: 'a', Date: new Date('2026-11-01'), LMP: '2026-08-01', EDD: '2027-05-08', headache: 'Yes',
  });
});

test('a new visit starts with the due date but no symptoms, and an empty one is not saved', () => {
  const entry = newPregnancyEntry(pregnancyEntriesToForm(record));
  assert.equal(entry.edd, '2027-05-08');
  assert.equal(entry.headache, '');
  assert.deepEqual(pregnancyEntriesToSave([newPregnancyEntry()]), []);
});

test('unsaved typing from the old form is kept', () => {
  const loaded = pregnancyEntriesToForm(record);
  const typed = upgradePregnancyDraft({ remark: 'x', presentPregnancy: { headache: 'Severe' } }, loaded);
  assert.deepEqual(typed.presentPregnancies.map((entry) => entry.headache), ['Yes', 'No', 'Severe']);
  assert.equal(typed.presentPregnancy, undefined);
  const same = upgradePregnancyDraft({ presentPregnancy: { lmp: '2026-08-01', edd: '2027-05-08', headache: 'Yes' } }, loaded);
  assert.equal(same.presentPregnancies.length, 2);
  assert.equal(upgradePregnancyDraft({}, [newPregnancyEntry()]).presentPregnancies.length, 1);
});

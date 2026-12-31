import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findBilledMedicines, findLineMedicines, isLineForMedicine } from './medicineLine.js';
import { findMedicationBillLine } from './billLineMatch.js';

const tablet = { drugName: 'Metoclopramide', dosage: '10 mg', inventoryId: 'tab', unitPrice: 150 };
const injection = { drugName: 'Metoclopramide', dosage: '10 mg', inventoryId: 'inj', unitPrice: 2000 };
const medicines = [tablet, injection];
const line = (fields) => ({ description: 'Metoclopramide (10 mg)', prescriptionId: 'rx', ...fields });

test('a bill line belongs to the tablet or the injection, never both', () => {
  assert.equal(isLineForMedicine(line({ inventoryId: 'inj' }), injection, medicines), true);
  assert.equal(isLineForMedicine(line({ inventoryId: 'inj' }), tablet, medicines), false);
  assert.deepEqual(findLineMedicines(line({ price: 2000 }), medicines), [injection]);
});

test('billing the injection first leaves only the tablet waiting', () => {
  assert.deepEqual([...findBilledMedicines(medicines, [line({ inventoryId: 'inj' })])], [injection]);
  assert.deepEqual([...findBilledMedicines(medicines, [line({ price: 2000 })])], [injection]);
  assert.equal(findBilledMedicines(medicines, [line({ inventoryId: 'inj' }), line({ inventoryId: 'tab' })]).size, 2);
  assert.equal(findBilledMedicines([tablet, tablet], [line({ inventoryId: 'tab' })]).size, 1);
});

test('the HMO decision shown is the one for that medicine', () => {
  const bills = [{ itemDetails: [line({ inventoryId: 'tab', hmoStatus: 'rejected' }), line({ inventoryId: 'inj', hmoStatus: 'approved' })] }];
  const prescription = { _id: 'rx', medications: medicines };
  assert.equal(findMedicationBillLine(prescription, injection, bills).line.hmoStatus, 'approved');
  assert.equal(findMedicationBillLine(prescription, tablet, bills).line.hmoStatus, 'rejected');
});

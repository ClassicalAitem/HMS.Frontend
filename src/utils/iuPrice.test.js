import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePrescriptionLine, getIuPerContainer, getSavedQuantity, hasOldIuQuantity } from './prescriptionsCalculator.js';

const heparin = { form: 'Injection', strength: '5,000 IU/mL', unit: 'iu', packSize: 1, sellingPrice: 27000 };
const insulin = { form: 'Injection', strength: '100 IU/mL', unit: 'iu', packSize: 10, sellingPrice: 8000 };
const line = (inventory, dosageAmount, dosageUnit = 'iu', frequency = 'tds', duration = '3/7') =>
  calculatePrescriptionLine({ medicationType: 'subcutaneous', dosageAmount, dosageUnit, frequency, duration, inventory });
const parts = (l) => [l.billedQuantity, l.lineTotal, l.stockDeductionQty];

test('IU doses are charged by the vial', () => {
  assert.deepEqual(parts(line(heparin, 5000)), [9, 243000, 9]);
  assert.deepEqual(parts(line({ ...heparin, packSize: 5 }, 5000)), [2, 54000, 10]);
  assert.deepEqual(parts(line(insulin, 10)), [1, 8000, 10]);
  assert.deepEqual(parts(line(insulin, 100, 'iu', 'tds', '5/7')), [2, 16000, 20]);
  assert.deepEqual(parts(line(heparin, 1, 'ml')), [9, 243000, 9]);
  const rabies = { form: 'Injection', strength: '2.5ml', unit: 'iu', packSize: 1, sellingPrice: 15000 };
  assert.deepEqual(parts(line(rabies, 2.5, 'ml', 'STAT', '1/7')), [1, 15000, 1]);
});

test('strengths are read, or refused', () => {
  const read = (strength, packSize = 1) => getIuPerContainer({ strength, packSize });
  assert.equal(read('1 million IU', 10), 1000000);
  assert.equal(read('100 IU'), 100);
  assert.equal(read('10,000 IU/2 mL'), 10000);
  assert.equal(read('4,000 IU/mL_'), 4000);
  for (const bad of ['', '2.5ml', '500 units/g', '300mcg', '3.5 mg/mL + 10,000 units/ml']) assert.equal(read(bad), null, bad);
});

test('an IU total never becomes a number of vials', () => {
  const med = { dosageAmount: 5000, dosageUnit: 'iu', frequency: 'tds', duration: '3/7', billedQuantity: 45000, prescribedQuantity: 45000 };
  const unknown = { ...heparin, strength: '' };
  assert.equal(line(unknown, 5000).convertible, false);
  assert.equal(getSavedQuantity(med, unknown), 1);
  assert.equal(getSavedQuantity({ ...med, billedQuantity: null }, unknown), 1);
  assert.equal(getSavedQuantity({ ...med, billedQuantity: 4 }, unknown), 4);
  assert.equal(hasOldIuQuantity(med, heparin, line(heparin, 5000)), true);
  assert.equal(hasOldIuQuantity({ ...med, billedQuantity: 9 }, heparin, line(heparin, 5000)), false);
  assert.equal(getSavedQuantity({ dosageUnit: 'mg', prescribedQuantity: 7 }, null), 7);
});

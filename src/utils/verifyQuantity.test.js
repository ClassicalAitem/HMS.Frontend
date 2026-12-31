import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePrescriptionLine, getQuantityToVerify } from './prescriptionsCalculator.js';

const vial = { form: 'Injection', strength: '2g', unit: 'ml', packSize: 10, sellingPrice: 13000 };
const med = { medicationType: 'injection', dosageAmount: 2, dosageUnit: 'g', frequency: '12hly', duration: '3/7', billedQuantity: 8 };
const line = calculatePrescriptionLine({ ...med, inventory: vial });

test('an old estimate gives way to the current calculation until a pharmacist confirms', () => {
  assert.equal(line.billedQuantity, 1);
  assert.equal(line.lineTotal, 13000);
  assert.equal(getQuantityToVerify(med, line.billedQuantity, false), 1);
});

test('a quantity the pharmacist confirmed is kept', () => {
  assert.equal(getQuantityToVerify(med, line.billedQuantity, true), 8);
  assert.equal(getQuantityToVerify({ ...med, billedQuantity: null }, line.billedQuantity, true), 1);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { formatContainers, formatPackSize, formatReorderLevel, formatStock, getRestockUnit, getSinglePrice, isLowStock } from './stockLabel.js';

const drip = { name: 'Dextrose Saline 5%', form: 'Infusion', unit: 'ml', packSize: 500, stock: 2500, sellingPrice: 4000, reorderLevel: 6 };

test('infusions are counted in bags', () => {
  assert.equal(formatStock(drip), '5 bags of 500ml');
  assert.equal(formatStock({ ...drip, stock: 500 }), '1 bag of 500ml');
  assert.equal(formatStock({ ...drip, stock: 0 }), '0 bags of 500ml');
  assert.equal(formatStock({ ...drip, stock: 2700 }), '5 bags of 500ml + 200ml opened');
  assert.equal(formatStock({ ...drip, stock: 200 }), '200ml left in 1 opened bag');
  assert.equal(formatStock({ name: 'Normal Saline', form: 'IVF', unit: 'tablet', packSize: 1, stock: 3000 }), '3,000 bags');
  assert.equal(formatStock({ name: '10% D/Water', form: 'Tablet', strength: '100ml', unit: 'tablet', packSize: 1, stock: 60 }), '60 bags of 100ml');
  assert.equal(formatStock({ ...drip, name: 'Dextrose Water 5%', form: 'Injection' }), '5 bags of 500ml');
  assert.equal(formatContainers(drip, 3), '3 bags of 500ml');
  assert.equal(formatPackSize(drip), '500ml per bag');
  assert.deepEqual(getSinglePrice(drip), { price: 4000, noun: 'bag' });
  assert.equal(getRestockUnit(drip), 'bags of 500ml');
  assert.equal(formatReorderLevel(drip), '6 bags');
  assert.equal(isLowStock(drip), true);
  assert.equal(isLowStock({ ...drip, stock: 3500 }), false);
});

test('every form gets its own name whatever unit was saved', () => {
  const label = (form, unit = 'tablet', extra = {}) => formatStock({ form, unit, packSize: 1, stock: 100, ...extra });
  assert.equal(label('Syrup'), '100 bottles');
  assert.equal(label('Oral suspension', 'ml'), '100 bottles');
  assert.equal(label('Syrup', 'ml', { packSize: 60, stock: 6000 }), '100 bottles of 60ml');
  assert.equal(label('Cream'), '100 tubes');
  assert.equal(label('Eye ointment'), '100 tubes');
  assert.equal(label('Eye drops'), '100 bottles');
  assert.equal(label('Injection', 'ml'), '100 vials');
  assert.equal(label('Injection', 'ampoule', { packSize: 10 }), '100 ampoules');
  assert.equal(label('Injection', 'iu', { packSize: 10 }), '10 vials');
  assert.equal(label('Capsule'), '100 capsules');
  assert.equal(label('Suppository'), '100 suppositories');
  assert.equal(label('Tablet', 'tablet', { strength: '500mg' }), '100 tablets');
  assert.equal(label('Tablet', 'tablet', { packSize: 24, stock: 500 }), '500 tablets');
  assert.equal(label('Tablet', 'tablet', { name: '21G Needle' }), '100 units');
  assert.equal(label('Syringe', 'ml', { strength: '0.5ml' }), '100 units');
});

test('packs of tablets are priced and restocked per pack', () => {
  const act = { form: 'Tablet', unit: 'tablet', packSize: 24, stock: 500, sellingPrice: 2400 };
  assert.deepEqual(getSinglePrice(act), { price: 100, noun: 'tablet' });
  assert.equal(formatPackSize(act), '24 tablets per pack');
  assert.equal(getRestockUnit(act), 'packs (each counts as 24 tablets)');
});

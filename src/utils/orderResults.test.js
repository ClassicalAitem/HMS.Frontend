import test from 'node:test';
import assert from 'node:assert/strict';
import { canOpenConsultationFiles, canViewResults, resultOfOrder } from './orderResults.js';

test('an order shows its own newest result only', () => {
  const results = [
    { _id: 'r1', investigationRequestId: 'o1', createdAt: '2026-12-01' },
    { _id: 'r2', investigationRequestId: 'o1', createdAt: '2026-12-03' },
    { _id: 'r3', investigationRequestId: 'o2', createdAt: '2026-12-04' },
    { _id: 'r4', createdAt: '2026-12-05' },
  ];
  assert.equal(resultOfOrder({ _id: 'o1' }, results)._id, 'r2');
  assert.equal(resultOfOrder({ id: 'o2' }, results)._id, 'r3');
  assert.equal(resultOfOrder({ _id: 'o9' }, results), null);
  assert.equal(resultOfOrder({}, results), null);
  assert.equal(resultOfOrder({ _id: 'o1' }, undefined), null);
});

test('only roles the server allows are offered the files', () => {
  ['doctor', 'medical-director', 'nurse', 'super-admin', 'admin'].forEach((role) => assert.ok(canViewResults({ role })));
  ['cashier', 'pharmacist', 'hmo', 'front-desk', 'human-resource'].forEach((role) => assert.ok(!canViewResults({ role })));
  assert.ok(!canViewResults(null));
  assert.ok(canOpenConsultationFiles({ role: 'hmo' }));
  assert.ok(!canOpenConsultationFiles({ role: 'sonographer' }));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { getAlertSender } from './alertSender.js';

test('the role is shown once', () => {
  assert.equal(
    getAlertSender({ senderName: 'From: Constantine .A (Lab Technician)', fromRole: 'lab-technician' }),
    'From: Constantine .A (Lab Technician)'
  );
});

test('a missing role or name is filled in', () => {
  assert.equal(getAlertSender({ senderName: 'From: Ade .B', fromRole: 'lab-technician' }), 'From: Ade .B (Lab technician)');
  assert.equal(getAlertSender({ fromRole: 'nurse' }), 'From: Staff (Nurse)');
  assert.equal(getAlertSender({ senderName: 'From: Ade .B' }), 'From: Ade .B');
  assert.equal(getAlertSender({}), '');
  assert.equal(getAlertSender(null), '');
});

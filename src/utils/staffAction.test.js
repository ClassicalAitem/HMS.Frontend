import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAction } from './staffAction.js';

const id = '3f2b8c1e-1111-4222-8333-944445555666';
const say = (action) => describeAction(action).text;

test('common actions are said in words, whatever the ids', () => {
  assert.equal(say('POST /api/v1/vital'), 'Recorded vitals');
  assert.equal(say(`PATCH /api/v1/patient/patientStatus/${id}`), 'Sent a patient on');
  assert.equal(say(`POST /api/v1/nurse/admissions/${id}/administer-medication`), 'Gave a patient medication');
  assert.equal(say(`PATCH /api/v1/admission/${id}/discharge`), 'Discharged a patient');
  assert.equal(say(`POST /api/v1/receipt/create/${id}`), 'Took a payment');
  assert.equal(say(`PATCH /api/v1/billing/${id}`), 'Updated a bill');
  assert.equal(say('POST /api/v1/chat/messages/64b000000000000000000001/react'), 'Reacted to a chat message');
});

test('anything else still reads well, and the endpoint drops the ids', () => {
  assert.equal(say(`DELETE /api/v1/wardRound/${id}`), 'Deleted a ward round');
  assert.equal(say('POST /api/v1/appointment'), 'Added an appointment');
  assert.equal(say('POST /api/v1/examinations'), 'Added an examination');
  assert.equal(describeAction(`PATCH /api/v1/patient/patientStatus/${id}`).endpoint, 'PATCH /patient/patientStatus');
  assert.equal(say(undefined), 'Used the app');
});

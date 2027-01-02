import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAction, findActions } from './staffAction.js';

const id = '3f2b8c1e-1111-4222-8333-944445555666';
const say = (action) => describeAction(action).text;

test('common actions are said in words, whatever the ids', () => {
  assert.equal(say('POST /api/v1/vital'), 'Recorded vitals');
  assert.equal(say(`PATCH /api/v1/patient/patientStatus/${id}`), 'Sent a patient on');
  assert.equal(say(`POST /api/v1/nurse/admissions/${id}/administer-medication`), 'Gave a patient medication');
  assert.equal(say(`PATCH /api/v1/admission/${id}/discharge`), 'Discharged a patient');
  assert.equal(say(`POST /api/v1/receipt/create/${id}`), 'Took a payment');
  assert.equal(say(`PATCH /api/v1/billing/${id}`), 'Saved HMO decisions on a bill');
  assert.equal(say(`PATCH /api/v1/billing/${id}/discount`), 'Gave a discount');
  assert.equal(say('POST /api/v1/chat/messages/64b000000000000000000001/react'), 'Reacted to a chat message');
});

test('anything else still reads well, and the endpoint drops the ids', () => {
  assert.equal(say(`DELETE /api/v1/wardRound/${id}`), 'Deleted a ward round');
  assert.equal(say('POST /api/v1/appointment'), 'Added an appointment');
  assert.equal(say('POST /api/v1/examinations'), 'Added an examination');
  assert.equal(describeAction(`PATCH /api/v1/patient/patientStatus/${id}`).endpoint, 'PATCH /patient/patientStatus');
  assert.equal(say(undefined), 'Used the app');
});

test('sending a patient says where they went', () => {
  const send = (path, details) => describeAction(`PATCH /api/v1/${path}/${id}`, details).text;
  assert.equal(send('dependant/dependantStatus', { status: 'awaiting_cashier' }), 'Sent a dependant to the cashier');
  assert.equal(
    send('patient/patientStatus', { status: 'awaiting_lab', sendTo: ['awaiting_sonographer', 'awaiting_pharmacy'] }),
    'Sent a patient to the lab, the sonographer and the pharmacist'
  );
  assert.equal(send('patient/patientStatus', { status: 'cleared' }), 'Cleared a patient from their list');
  assert.equal(send('patient/patientStatus', { status: 'lab_completed' }), 'Marked a patient as lab completed');
  assert.equal(send('patient/patientStatus', { isCalled: true }), 'Called a patient');
  assert.equal(send('opdPatient', { fullName: 'Ada' }), 'Updated an OPD patient');
});

test('an action is not called something worse than it was', () => {
  assert.equal(say(`DELETE /api/v1/admission/${id}/payment-waiver`), 'Removed a payment waiver');
  assert.equal(say(`PATCH /api/v1/admission/${id}/discharge-approval`), 'Answered a discharge approval');
  assert.equal(say('POST /api/v1/user/logout'), 'Logged out');
  assert.equal(say('Session Timeout Configured'), 'Session Timeout Configured');
});

test('the search finds actions by the words on the screen', () => {
  assert.deepEqual(findActions('Took a payment').is, ['POST receipt/create']);
  const registered = findActions('registered a patient');
  assert.deepEqual(registered, { is: ['POST patient'], not: ['POST patient/queue/opened'] });
  assert.deepEqual(findActions('deleted a consultation').is, ['DELETE consultation']);
  assert.deepEqual(findActions('zz top'), { is: [], not: [] });
});

test('pages opened and things only looked at are said in words too', () => {
  assert.equal(say('PAGE /dashboard/doctor/medical-history/:id'), 'Opened the medical history page');
  assert.equal(say('PAGE /dashboard/doctor'), 'Opened their dashboard');
  assert.equal(say('GET /api/v1/patient'), 'Viewed the patient list');
  assert.equal(say('GET /api/v1/patient/:id'), 'Viewed a patient');
  assert.equal(say('GET /api/v1/vital/patient/:patientId'), 'Viewed vitals: patient');
  assert.equal(say('GET /api/v1/metrics'), 'Viewed the dashboard numbers');
  assert.equal(say('PATCH /api/v1/patient/patientStatus/:id'), 'Sent a patient on');
});

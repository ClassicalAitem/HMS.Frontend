import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAlertLink } from './alertLink.js';

const patient = { subjectType: 'patient', subjectId: 'p1', subjectName: 'Ada Test', status: 'awaiting_cashier' };
const child = { ...patient, subjectType: 'dependant', subjectId: 'd1', parentPatientId: 'p1' };
const walkIn = { subjectType: 'opd', subjectId: 'o1', subjectName: 'Walk In' };

test('each role opens its own patient page', () => {
  const paths = {
    cashier: '/cashier/patient-details/p1',
    hmo: '/dashboard/hmo/incoming/p1',
    pharmacist: '/dashboard/pharmacist/incoming/p1',
    'medical-laboratory': '/dashboard/laboratory/patients/p1',
    sonographer: '/dashboard/sonographer/incoming/p1',
    nurse: '/dashboard/nurse/patient/p1',
    doctor: '/dashboard/doctor/medical-history/p1',
    'medical-director': '/dashboard/medical-director/medical-history/p1',
    'front-desk': '/frontdesk/patients/p1',
    surgeon: '/dashboard/surgeon/incoming',
  };
  for (const [role, path] of Object.entries(paths)) assert.equal(getAlertLink({ role }, patient).path, path);
});

test('a dependant opens under the parent, and says which dependant', () => {
  const link = getAlertLink({ role: 'cashier' }, child);
  assert.equal(link.path, '/cashier/patient-details/p1');
  assert.equal(link.state.dependantId, 'd1');
  assert.equal(getAlertLink({ role: 'cashier' }, { ...child, parentPatientId: undefined }), null);
});

test('walk-ins open their own page, or no button when the role has none', () => {
  assert.equal(getAlertLink({ role: 'cashier' }, walkIn).path, '/cashier/opd-patient-details/o1');
  assert.deepEqual(getAlertLink({ role: 'sonographer' }, walkIn).state, { patientType: 'opd' });
  assert.equal(getAlertLink({ role: 'medical-laboratory' }, walkIn).path, '/dashboard/laboratory/ordered');
  assert.equal(getAlertLink({ role: 'nurse' }, walkIn), null);
});

test('results, admissions and bad alerts', () => {
  assert.equal(getAlertLink({ role: 'doctor' }, child, true).path, '/dashboard/doctor/view-lab-results/p1');
  assert.equal(getAlertLink({ role: 'nurse' }, patient, true).path, '/dashboard/nurse/patient/p1');
  const admission = getAlertLink({ role: 'nurse' }, { ...patient, status: 'awaiting_admission' });
  assert.equal(admission.path, '/dashboard/nurse/admitted');
  assert.equal(admission.state.search, 'Ada Test');
  assert.equal(getAlertLink({ role: 'it-support' }, patient), null);
  assert.equal(getAlertLink({ role: 'cashier' }, {}), null);
});

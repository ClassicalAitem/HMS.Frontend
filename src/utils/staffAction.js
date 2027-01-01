const ID = /^([0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f-]{27}|\d+)$/i;

/** Said in words. The first match wins, so special cases come before the general ones. */
const SPECIAL = [
  ['POST patient/queue/opened', 'Opened a patient from the queue'],
  ['PATCH patient/patientStatus', 'Sent a patient on'],
  ['PATCH dependant/dependantStatus', 'Sent a patient on'],
  ['PATCH opdPatient', 'Updated an OPD patient'],
  ['POST patient', 'Registered a patient'],
  ['POST dependant', 'Registered a dependant'],
  ['POST opdPatient', 'Registered an OPD patient'],
  ['POST vital', 'Recorded vitals'],
  ['POST consultation', 'Wrote a consultation'],
  ['POST prescription/safety-check', 'Checked a prescription'],
  ['POST prescription', 'Wrote a prescription'],
  ['POST investigation', 'Requested a test'],
  ['POST labResult', 'Entered a test result'],
  ['POST wardRound', 'Wrote a ward round'],
  ['POST dispense/medication-batches', 'Issued or returned ward drugs'],
  ['POST dispense/treatment-bill', 'Made a treatment bill'],
  ['POST dispense', 'Gave out drugs'],
  ['POST nurse/admissions/administer-medication', 'Gave a patient medication'],
  ['POST nurse/admissions/schedule-medications', 'Scheduled medication'],
  ['POST nurse/admissions/consumables', 'Added consumables'],
  ['POST nurse/admissions', 'Made a treatment bill'],
  ['PATCH admission/discharge', 'Discharged a patient'],
  ['PATCH admission/transfer', 'Moved a patient to another ward'],
  ['PATCH admission/confirm', 'Confirmed an admission'],
  ['PATCH admission/cancel', 'Cancelled an admission'],
  ['POST admission/schedule-medications', 'Scheduled medication'],
  ['POST admission/reports', 'Wrote an admission report'],
  ['POST admission', 'Admitted a patient'],
  ['POST billing', 'Made a bill'],
  ['PATCH billing/discount', 'Gave a discount'],
  ['POST receipt/create', 'Took a payment'],
  ['PATCH inventory/restockInventory', 'Restocked a drug'],
  ['PATCH inventory/reduceInventory', 'Reduced a drug stock'],
  ['POST surgery/theatre', 'Worked on a theatre record'],
  ['PATCH surgery', 'Updated a surgery'],
  ['POST surgery', 'Booked a surgery'],
  ['POST chat/messages/react', 'Reacted to a chat message'],
  ['POST chat/messages/private-reply', 'Opened a private reply to an announcement'],
  ['POST chat/messages', 'Sent a chat message'],
  ['POST chat', 'Opened a chat'],
  ['POST emergency-calls', 'Used the emergency call'],
  ['POST critical-alerts/acknowledge', 'Answered a critical result alert'],
  ['POST shift-access/request', 'Asked for more shift time'],
  ['POST user/createStaff', 'Created a staff account'],
  ['PATCH user/changePassword', 'Changed a password'],
  ['PATCH user/profile', 'Updated their profile'],
  ['PATCH user', 'Updated a staff account'],
  ['POST task', 'Gave the nurses a task'],
  ['PATCH task', 'Updated a nursing task'],
  ['DELETE task', 'Removed a nursing task'],
  ['POST schedule', 'Set staff shifts'],
];

const NAMES = {
  billing: 'a bill',
  tickets: 'a support ticket',
  task: 'a task',
  dispense: 'a drug dispense',
  anteNatalRecord: 'an antenatal record',
  'blood-dispense': 'a blood dispense',
  'blood-transfusion': 'a blood transfusion',
  ebt: 'an exchange blood transfusion',
  hmo: 'an HMO record',
  investigation: 'a test request',
  'iv-fluid': 'an IV fluid',
  labResult: 'a test result',
  laboratoryInventory: 'lab stock',
  inventory: 'drug stock',
  'neonatal-care': 'a neonatal record',
  serviceCharge: 'a service charge',
  schedule: 'a shift',
  setting: 'the settings',
  accountant: 'the accounts',
  vital: 'vitals',
  'timed-service': 'a timed service',
  'patient-credit': 'patient credit',
};
const VERBS = { POST: 'Added', PUT: 'Updated', PATCH: 'Updated', DELETE: 'Deleted' };

const nameOf = (resource) => {
  if (NAMES[resource]) return NAMES[resource];
  const words = resource.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').toLowerCase().replace(/s$/, '');
  return `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;
};

const matches = (key, pattern) => key === pattern || key.startsWith(`${pattern}/`);

/** Turns "PATCH /api/v1/patient/patientStatus/<id>" into words, and an endpoint without the ids. */
export const describeAction = (action) => {
  const [method = '', path = ''] = String(action || '').split(' ');
  const parts = path.replace(/^\/api\/v1\//, '').split('/').filter((part) => part && !ID.test(part));
  if (!parts.length) return { text: 'Used the app', endpoint: '' };
  const key = `${method} ${parts.join('/')}`;
  const special = SPECIAL.find(([pattern]) => matches(key, pattern));
  return {
    text: special ? special[1] : `${VERBS[method] || 'Used'} ${nameOf(parts[0])}`,
    endpoint: `${method} /${parts.join('/')}`,
  };
};

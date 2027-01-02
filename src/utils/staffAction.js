const ID = /^([0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f-]{27}|\d+)$/i;

/** Said in words. The first match wins, so special cases come before the general ones. */
const SPECIAL = [
  ['POST patient/queue/opened', 'Opened a patient from the queue'],
  ['PATCH patient/patientStatus', 'Sent a patient on'],
  ['PATCH dependant/dependantStatus', 'Sent a dependant on'],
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
  ['POST dispense/treatment-consumables/returns', 'Returned ward consumables'],
  ['POST dispense/medication-batches', 'Issued or returned ward drugs'],
  ['POST dispense/treatment-bill', 'Made a treatment bill'],
  ['POST dispense', 'Gave out drugs'],
  ['POST nurse/admissions/administer-medication', 'Gave a patient medication'],
  ['POST nurse/admissions/schedule-medications', 'Scheduled medication'],
  ['POST nurse/admissions/consumables', 'Added consumables'],
  ['POST nurse/admissions', 'Made a treatment bill'],
  ['POST admission/discharge-approval', 'Asked for discharge approval'],
  ['PATCH admission/discharge-approval', 'Answered a discharge approval'],
  ['POST admission/payment-waiver', 'Waived an admission payment'],
  ['DELETE admission/payment-waiver', 'Removed a payment waiver'],
  ['POST admission/manual-billing', 'Started billing for an admitted patient'],
  ['DELETE admission/manual-billing', 'Stopped billing for an admitted patient'],
  ['PATCH admission/charges', 'Changed the admission charges'],
  ['PATCH admission/placement', 'Chose a ward and bed'],
  ['PATCH admission/discharge', 'Discharged a patient'],
  ['PATCH admission/transfer', 'Moved a patient to another ward'],
  ['PATCH admission/confirm', 'Confirmed an admission'],
  ['PATCH admission/cancel', 'Cancelled an admission'],
  ['POST admission/schedule-medications', 'Scheduled medication'],
  ['POST admission/reports', 'Wrote an admission report'],
  ['POST admission', 'Admitted a patient'],
  ['POST billing/pending-discount', 'Saved a discount for the next bill'],
  ['DELETE billing/pending-discount', 'Removed a saved discount'],
  ['POST billing', 'Made a bill'],
  ['PATCH billing/discount', 'Gave a discount'],
  ['PATCH billing', 'Saved HMO decisions on a bill'],
  ['POST patient-credit/given-back', 'Gave patient credit back'],
  ['POST patient-credit/billing', 'Paid a bill from patient credit'],
  ['POST receipt/create', 'Took a payment'],
  ['PATCH inventory/restockInventory', 'Restocked a drug'],
  ['PATCH inventory/reduceInventory', 'Reduced a drug stock'],
  ['PATCH laboratoryInventory/restockLaboratoryInventory', 'Restocked lab stock'],
  ['POST surgery/theatre', 'Worked on a theatre record'],
  ['PATCH surgery', 'Updated a surgery'],
  ['POST surgery', 'Booked a surgery'],
  ['POST chat/messages/react', 'Reacted to a chat message'],
  ['POST chat/messages/private-reply', 'Opened a private reply to an announcement'],
  ['POST chat/messages', 'Sent a chat message'],
  ['PUT chat/messages', 'Edited a chat message'],
  ['DELETE chat/messages', 'Deleted a chat message'],
  ['POST chat/conversations/read', 'Read their messages'],
  ['POST chat/groups/members', 'Added people to a chat group'],
  ['POST chat/groups', 'Made a chat group'],
  ['POST chat', 'Opened a chat'],
  ['POST emergency-calls/answer', 'Answered an emergency call'],
  ['POST emergency-calls/end', 'Ended an emergency call'],
  ['POST emergency-calls', 'Made an emergency call'],
  ['POST critical-alerts/acknowledge', 'Answered a critical result alert'],
  ['POST critical-alerts/seen', 'Saw a critical result alert'],
  ['POST critical-alerts/check', 'Checked a result for danger signs'],
  ['PUT critical-alerts', 'Changed the critical alert settings'],
  ['POST shift-access/request', 'Asked for more shift time'],
  ['POST shift-access/request-by-email', 'Asked for more shift time'],
  ['POST shift-access/record-end', 'Reached the end of their shift'],
  ['POST shift-access/grant', 'Gave someone more shift time'],
  ['PATCH shift-access/review', 'Answered a request for more shift time'],
  ['PUT shift-access', 'Changed the shift settings'],
  ['POST user/logout', 'Logged out'],
  ['POST user/force-logout-all', 'Logged everyone out'],
  ['POST user/force-logout', 'Logged a staff member out'],
  ['POST user/developer/two-factor', 'Changed the developer sign-in code'],
  ['POST user/createAdmin', 'Created an admin account'],
  ['POST user/createStaff', 'Created a staff account'],
  ['PATCH user/changePassword', 'Changed a password'],
  ['PATCH user/profile', 'Updated their profile'],
  ['PATCH user/resetPassword', 'Reset a password'],
  ['PATCH user/accountDisabledOrEnable', 'Turned a staff account on or off'],
  ['PATCH user/toggleLeaveStatus', 'Changed a staff leave status'],
  ['PATCH user/accountDeleted', 'Deleted a staff account'],
  ['PATCH user', 'Updated a staff account'],
  ['POST task', 'Gave the nurses a task'],
  ['PATCH task', 'Updated a nursing task'],
  ['DELETE task', 'Removed a nursing task'],
  ['POST schedule', 'Set staff shifts'],
  ['POST iv-fluid/order/consumables', 'Ordered IV fluid consumables'],
  ['PATCH iv-fluid/order/consumables', 'Gave out IV fluid consumables'],
  ['PATCH iv-fluid/order/dispense', 'Gave out an IV fluid'],
  ['POST iv-fluid/order', 'Ordered an IV fluid'],
  ['POST iv-fluid', 'Recorded an IV fluid'],
  ['POST blood-transfusion/preps', 'Ordered medicine before a blood transfusion'],
  ['POST blood-transfusion/consumables', 'Ordered blood transfusion consumables'],
  ['PATCH blood-transfusion/consumables', 'Gave out blood transfusion consumables'],
  ['PATCH blood-transfusion/start', 'Started a blood transfusion'],
  ['PATCH blood-transfusion/complete', 'Finished a blood transfusion'],
  ['PATCH blood-transfusion/reaction', 'Recorded a blood transfusion reaction'],
  ['PATCH blood-transfusion/dispense', 'Gave out blood'],
  ['PATCH blood-transfusion/administer-preps', 'Gave medicine before a blood transfusion'],
  ['POST blood-transfusion', 'Ordered a blood transfusion'],
  ['POST timed-service/start', 'Started a timed service'],
  ['POST timed-service/billing', 'Billed a timed service'],
  ['POST timed-service/statistics', 'Viewed timed service figures'],
  ['PATCH timed-service/complete', 'Finished a timed service'],
  ['PATCH timed-service/cancel', 'Cancelled a timed service'],
  ['POST accountant/expenses/decision', 'Approved or rejected an expense'],
  ['POST accountant/expenses', 'Added an expense'],
  ['PATCH accountant/expenses', 'Updated an expense'],
  ['DELETE accountant/expenses', 'Deleted an expense'],
  ['POST accountant/income', 'Added an income'],
  ['DELETE accountant/income', 'Deleted an income'],
  ['PATCH accountant/inventory', 'Moved a stock item'],
  ['POST profile-transfer/patient-to-dependant', 'Moved a patient to a family card'],
  ['POST profile-transfer/swap-principal', 'Changed the main person on a card'],
  ['POST tickets/comments', 'Replied to a support ticket'],
  ['POST tickets/upload', 'Added a file to a support ticket'],
  ['POST support/screen-errors', 'Had a screen error'],
  ['POST push-notifications', 'Turned on notifications'],
  ['DELETE push-notifications', 'Turned off notifications'],
  ['DELETE labResult/attachments', 'Deleted a test result file'],
  ['PATCH labResult/attachments', 'Updated a test result file'],
  ['POST medicalRecord/upload-csv', 'Uploaded medical records'],
];

const NAMES = {
  billing: 'a bill',
  opdPatient: 'an OPD patient',
  leave: 'a leave request',
  reviewOfSystems: 'a review of systems',
  'review-of-systems-templates': 'a review of systems template',
  user: 'a staff account',
  metrics: 'the dashboard numbers',
  'shift-access': 'shift time',
  attendance: 'staff attendance',
  auditLog: 'the audit log',
  nurse: 'nursing work',
  support: 'the server tools',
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
  const words = resource.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').toLowerCase().replace(/([^s])s$/, '$1');
  return `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;
};

const matches = (key, pattern) => key === pattern || key.startsWith(`${pattern}/`);

const spaced = (part) => part.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_&]/g, ' ').toLowerCase();
const ROLE_FOLDERS = new Set([
  'dashboard', 'doctor', 'medical-director', 'nurse', 'pharmacist', 'cashier', 'laboratory', 'sonographer', 'surgeon',
  'hmo', 'hr', 'admin', 'superadmin', 'frontdesk', 'accountant', 'developer', 'staff',
]);

/** "/dashboard/doctor/medical-history/:id" is the "medical history" page. */
const describePage = (path) => {
  const parts = path.split('/').filter((part) => part && !part.startsWith(':'));
  const names = parts.filter((part) => !ROLE_FOLDERS.has(part)).map(spaced);
  return names.length ? `Opened the ${names.join(', ')} page` : 'Opened their dashboard';
};

/** Looking at something, without changing it. */
const describeView = (parts, hasId) => {
  const name = nameOf(parts[0]);
  const more = parts.slice(1).map(spaced).join(', ');
  if (more) return `Viewed ${name.replace(/^(an?|the) /, '')}: ${more}`;
  if (hasId || !/^an? /.test(name)) return `Viewed ${name}`;
  return `Viewed the ${name.replace(/^an? /, '')} list`;
};

const SENT_TO = {
  awaiting_cashier: 'the cashier',
  awaiting_hmo: 'HMO',
  awaiting_pharmacy: 'the pharmacist',
  awaiting_lab: 'the lab',
  awaiting_sonographer: 'the sonographer',
  awaiting_radiology: 'the sonographer',
  awaiting_vitals: 'the nurse for vitals',
  awaiting_sampling: 'the nurse for a sample',
  awaiting_injection: 'the nurse for an injection',
  awaiting_admission: 'the nurse for admission',
  awaiting_nurse: 'the nurse',
  awaiting_consultation: 'the doctor',
  awaiting_doctor: 'the doctor',
  awaiting_md: 'the Medical Director',
  awaiting_surgery: 'surgery',
};
const SENDS = {
  'PATCH patient/patientStatus': 'a patient',
  'PATCH dependant/dependantStatus': 'a dependant',
  'PATCH opdPatient': 'an OPD patient',
};

/** Where a patient was sent, from what was saved with the action. */
const describeSend = (key, details) => {
  const who = SENDS[key];
  if (!who || !details) return null;
  const { status, sendTo, isCalled } = details;
  if (!status) return isCalled === true ? `Called ${who}` : null;
  const places = [...new Set([status, ...(Array.isArray(sendTo) ? sendTo : [])].map((value) => SENT_TO[value]).filter(Boolean))];
  if (places.length) return `Sent ${who} to ${places.join(', ').replace(/, ([^,]*)$/, ' and $1')}`;
  if (status === 'cleared') return `Cleared ${who} from their list`;
  return `Marked ${who} as ${String(status).replace(/_/g, ' ')}`;
};

/**
 * Turns "PATCH /api/v1/patient/patientStatus/<id>" into words, and an endpoint without the ids.
 * `details` is what was saved with it, when that is known.
 */
export const describeAction = (action, details) => {
  // Some records, such as settings changes, are already written in words.
  if (action && !/^[A-Z]+ \//.test(action)) return { text: String(action), endpoint: '' };
  const [method = '', path = ''] = String(action || '').split(' ');
  if (method === 'PAGE') return { text: describePage(path), endpoint: path };
  const all = path.replace(/^\/api\/v1\//, '').split('/').filter(Boolean);
  const parts = all.filter((part) => !ID.test(part) && !part.startsWith(':'));
  if (parts.length && method === 'GET') {
    return { text: describeView(parts, all.length > parts.length), endpoint: `GET /${parts.join('/')}` };
  }
  if (!parts.length) return { text: 'Used the app', endpoint: '' };
  const key = `${method} ${parts.join('/')}`;
  const special = SPECIAL.find(([pattern]) => matches(key, pattern));
  const sent = describeSend(key, details);
  return {
    text: sent ? sent : special ? special[1] : `${VERBS[method] || 'Used'} ${nameOf(parts[0])}`,
    endpoint: `${method} /${parts.join('/')}`,
  };
};

/** Named well enough by their own address. */
const PLAIN = [
  'patient', 'dependant', 'consultation', 'prescription', 'admission', 'receipt', 'surgery', 'appointment', 'wardRound',
  'department', 'ward', 'medicalRecord', 'public-holiday', 'examinations', 'examination-templates',
];

/**
 * The actions whose words contain what someone typed, for the server to look up, since it keeps them as
 * "POST /api/v1/patient". `not` holds the longer ones that start the same but are called something else.
 */
export const findActions = (search) => {
  const words = String(search || '').trim().toLowerCase();
  if (words.length < 3) return { is: [], not: [] };
  const general = [...Object.keys(NAMES), ...PLAIN].flatMap((resource) =>
    Object.entries(VERBS).map(([method, verb]) => [`${method} ${resource}`, `${verb} ${nameOf(resource)}`])
  );
  const all = [...SPECIAL, ...general.filter(([pattern]) => !SPECIAL.some(([special]) => special === pattern))];
  const is = all.filter(([, text]) => text.toLowerCase().includes(words)).map(([pattern]) => pattern);
  const not = all
    .map(([pattern]) => pattern)
    .filter((pattern) => !is.includes(pattern) && is.some((found) => pattern.startsWith(`${found}/`)));
  return { is, not };
};

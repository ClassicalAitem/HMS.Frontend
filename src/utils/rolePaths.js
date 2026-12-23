export const normalizeRole = (user) =>
  String(typeof user === 'string' ? user : user?.role || user?.accountType || '')
    .toLowerCase()
    .trim()
    .replace(/[_ ]/g, '-');

const ROLE_LABELS = {
  'super-admin': 'Super Admin',
  superadmin: 'Super Admin',
  admin: 'Hospital Administrator',
  doctor: 'Doctor',
  nurse: 'Nurse',
  'medical-director': 'Medical Director',
  surgeon: 'Surgeon',
  frontdesk: 'Front Desk',
  'front-desk': 'Front Desk',
  receptionist: 'Front Desk',
  cashier: 'Cashier',
  accountant: 'Accountant',
  'account-officer': 'Account Officer',
  pharmacist: 'Pharmacist',
  hmo: 'HMO Officer',
  hr: 'Human Resources',
  'human-resource': 'Human Resources',
  sonographer: 'Sonographer',
  laboratory: 'Medical Laboratory',
  'medical-laboratory': 'Medical Laboratory',
  'lab-technician': 'Medical Laboratory',
  developer: 'Software Developer',
  'it-support': 'IT Support',
};

export const getRoleLabel = (user) => ROLE_LABELS[normalizeRole(user)] || 'Staff';

export const getDisplayName = (user, fallback = 'Staff') => {
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  if (!name) return fallback;
  return normalizeRole(user) === 'doctor' ? `Dr. ${name}` : name;
};

export const getInitials = (user) =>
  `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'U';

// The page each role opens for one patient. Mirrors the row links in that role's patient list.
const PATIENT_BASE = {
  doctor: '/dashboard/doctor/medical-history',
  'medical-director': '/dashboard/medical-director/medical-history',
  nurse: '/dashboard/nurse/patient',
  frontdesk: '/frontdesk/patients',
  'front-desk': '/frontdesk/patients',
  receptionist: '/frontdesk/patients',
  cashier: '/cashier/patient-details',
  accountant: '/accountant/patients',
  'account-officer': '/accountant/patients',
  hmo: '/dashboard/hmo/incoming',
  admin: '/dashboard/admin/patients',
  'super-admin': '/superadmin/patients/patientDetails',
  superadmin: '/superadmin/patients/patientDetails',
  developer: '/superadmin/patients/patientDetails',
  pharmacist: '/dashboard/pharmacist/incoming',
  laboratory: '/dashboard/laboratory/patients',
  'medical-laboratory': '/dashboard/laboratory/patients',
  'lab-technician': '/dashboard/laboratory/patients',
  sonographer: '/dashboard/sonographer/incoming',
  hr: '/dashboard/hr/patients',
  'human-resource': '/dashboard/hr/patients',
};

/** null when the role has no single-patient page (surgeon, IT support). */
export const getPatientPath = (user, patientId) => {
  const base = PATIENT_BASE[normalizeRole(user)];
  return base && patientId ? `${base}/${patientId}` : null;
};

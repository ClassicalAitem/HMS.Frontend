import { getPatientPath, normalizeRole } from './rolePaths.js';

const LAB_ROLES = ['laboratory', 'medical-laboratory', 'lab-technician'];

/**
 * Where "View details" on an incoming patient alert goes for this role, or null when there is nowhere to go.
 * Opens the same page as the role's own list. The page loads the patient itself, so nothing here is out of date.
 */
export const getAlertLink = (user, alert, isLabResult = false) => {
  const role = normalizeRole(user);
  const { subjectType, subjectId, parentPatientId, subjectName, status } = alert || {};
  if (!subjectId) return null;

  // Walk-in patients have their own pages.
  if (subjectType === 'opd') {
    if (role === 'cashier') return { path: `/cashier/opd-patient-details/${subjectId}` };
    if (role === 'sonographer') return { path: `/dashboard/sonographer/incoming/${subjectId}`, state: { patientType: 'opd' } };
    if (LAB_ROLES.includes(role)) return { path: '/dashboard/laboratory/ordered' };
    return null;
  }

  // Surgeons work from the surgery list, and new admissions are reviewed in the ward's pending tab.
  if (role === 'surgeon') return { path: '/dashboard/surgeon/incoming' };
  if (role === 'nurse' && status === 'awaiting_admission') {
    return { path: '/dashboard/nurse/admitted', state: { activeTab: 'pending', search: subjectName || '' } };
  }

  const isDependant = subjectType === 'dependant';
  const patientId = isDependant ? parentPatientId : subjectId;
  if (!patientId) return null;
  const dependant = isDependant ? { dependantId: subjectId } : {};

  if (isLabResult && role === 'doctor') {
    return {
      path: `/dashboard/doctor/view-lab-results/${patientId}`,
      state: {
        from: 'lab-results',
        ...dependant,
        ...(isDependant && { dependantSnapshot: { id: subjectId, patientId, fullName: subjectName } }),
      },
    };
  }

  const path = getPatientPath(user, patientId);
  return path ? { path, state: { from: 'incoming', ...dependant } } : null;
};

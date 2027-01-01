import { normalizeRole } from './rolePaths.js';

const idOf = (record) => String(record?._id || record?.id || '');

// The roles the server lets open the files on a lab or scan result. A scan result is usually only a file.
const RESULT_READERS = new Set([
  'nurse', 'medical-laboratory', 'sonographer', 'doctor', 'medical-director', 'admin', 'super-admin', 'developer',
]);

export const canViewResults = (user) => RESULT_READERS.has(normalizeRole(user));

// The laboratory and sonographer may read a consultation but not open the files added to it
const NO_CONSULTATION_FILES = new Set(['medical-laboratory', 'sonographer']);

export const canOpenConsultationFiles = (user) => !NO_CONSULTATION_FILES.has(normalizeRole(user));

/** The newest result of one lab or scan order, or null while there is none. */
export const resultOfOrder = (order, results) => {
  const orderId = idOf(order);
  if (!orderId) return null;
  return (results || [])
    .filter((result) => [result.investigationRequestId, result.investigationId].some((id) => id && String(id) === orderId))
    .reduce((newest, result) =>
      !newest || new Date(result.createdAt || 0) > new Date(newest.createdAt || 0) ? result : newest, null);
};

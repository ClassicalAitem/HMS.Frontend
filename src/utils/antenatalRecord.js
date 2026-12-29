import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';

// Reads the parts of an antenatal record. Older records use different names for some of them.

export const antenatalIdOf = (record) => record?._id || record?.id || null;

export const pregnancyOf = (record) => record?.presentPregnancyHistories?.[0] || record?.presentPregnancy || {};

/** Every examination on the record, newest first. */
export const visitsOf = (record) =>
  [...(record?.anteNatalExamination || record?.antenatalExaminations || [])].sort(
    (a, b) => new Date(b.Date || 0) - new Date(a.Date || 0)
  );

export const weeksOf = (record) => {
  const weeks = String(pregnancyOf(record).durationOfPregnancyInWeek ?? '').trim();
  return /^\d+(\.\d+)?$/.test(weeks) ? `${weeks} weeks` : weeks;
};

/** Some boxes on the form take a date or plain words such as "2 weeks". */
export const dateOrText = (value) =>
  /^\d{4}-\d{2}-\d{2}/.test(String(value || '')) ? formatNigeriaDate(value) : value || '';

export const staffName = (name, role) => {
  if (!name) return 'Medical staff';
  const plain = name.replace(/^(dr\.?|nurse)\s+/i, '');
  if (role === 'nurse') return `Nurse ${plain}`;
  if (role === 'medical-director') return `Dr. ${plain.replace(/\s*\(MD\)$/i, '')} (MD)`;
  return role === 'doctor' ? `Dr. ${plain}` : name;
};

import { pregnancyOf } from '@/utils/presentPregnancy';
import { formatNigeriaDate, formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';

// Each function turns one record into what its row on the details page shows.

const personName = (person) => [person?.firstName, person?.lastName].filter(Boolean).join(' ');
const dateOr = (value, format = formatNigeriaDate) => (value ? format(value) : 'No date');

export const consultationRow = (record) => {
  const doctor = personName(record.doctor) || record.doctorName;
  return {
    title: record.diagnosis || record.presentingComplaint || record.chiefComplaint || 'Pending diagnosis',
    meta: [doctor && `Dr. ${doctor.replace(/^dr\.?\s+/i, '')}`, record.visitReason],
    date: dateOr(record.createdAt, formatNigeriaDateTime),
  };
};

export const antenatalRow = (record, number) => {
  const present = pregnancyOf(record);
  const weeks = present?.durationOfPregnancyInWeek;
  return {
    title: present?.EDD ? `Due ${formatNigeriaDate(present.EDD)}` : `Antenatal record ${number}`,
    meta: [weeks != null && `${weeks} weeks`, record.createdByName || record.doctorName || record.nurseName],
    date: dateOr(record.createdAt),
  };
};

const APPOINTMENT_TONES = { completed: 'good', scheduled: 'info', cancelled: 'bad' };

export const appointmentRow = (record) => ({
  title: record.procedureName || record.appointmentType || 'General appointment',
  meta: [record.department, record.notes],
  status: record.status || 'Unknown',
  tone: APPOINTMENT_TONES[String(record.status || '').toLowerCase()],
  date: [dateOr(record.appointmentDate), record.appointmentTime].filter(Boolean).join(', '),
});

// Older admissions hold the ward's ID here instead of its name
const isId = (value) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value);

export const admissionRow = (record) => {
  const ward = [record.wardName, record.ward?.name, record.ward].find(
    (value) => typeof value === 'string' && value && !isId(value)
  );
  const doctor = record.admittedByDoctor?.name || record.doctorName || personName(record.doctor);
  const bed = record.bedNumber || record.bed?.bedNumber;
  const status = record.status === 'discharged' ? 'Discharged' : record.confirmedAt ? 'Admitted' : 'Awaiting ward';
  return {
    title: record.diagnosis || record.reason || 'General inpatient care',
    meta: [ward || (record.confirmedAt ? null : 'No ward yet'), bed && `Bed ${bed}`, doctor],
    status,
    tone: { Discharged: 'good', Admitted: 'info', 'Awaiting ward': 'waiting' }[status],
    date: dateOr(record.admittedAt || record.createdAt),
  };
};

const ABNORMAL_FLAGS = ['C', 'H', 'HIGH', 'LOW', 'ABNORMAL', 'CRITICAL', 'POSITIVE'];

export const labResultRow = (record) => {
  const { form = {} } = record;
  const results = Array.isArray(record.result) ? record.result : [];
  const files = [record.attachedFiles, form?.attachments].find(Array.isArray) || [];
  const isScan =
    record.sonographerName ||
    files.some((file) =>
      /image\/|scan|ultrasound|sonograph/i.test(`${file?.mimetype || ''} ${file?.name || ''} ${file?.filename || ''}`)
    );
  const flag = results[0]?.flag || record.flag;
  return {
    title:
      record.investigationName ||
      record.testName ||
      form?.testName ||
      form?.investigationName ||
      form?.testType ||
      results.map((item) => item.code || item.name).filter(Boolean).join(', ') ||
      (isScan ? 'Sonography scan' : 'Laboratory result'),
    meta: [
      record.sonographerName ||
        form?.sonographerName ||
        record.scientistName ||
        record.labTechnicianName ||
        record.technician?.fullName ||
        personName(record.technician) ||
        form?.labTechnicianName,
    ],
    status: flag,
    tone: ABNORMAL_FLAGS.includes(String(flag).toUpperCase()) ? 'bad' : 'good',
    date: dateOr(record.createdAt, formatNigeriaDateTime),
  };
};

// Whose record is this?
//
// A dependant is a person of their own. Their records also carry the main patient, who is only
// the family link, so a dependant's record never shows the main patient's name as theirs.

const isDependantRecord = (record) => Boolean(record?.dependantId || record?.dependant)

/** The person a record is about: the dependant when it has one, else the patient. */
export const personOf = (record) =>
  isDependantRecord(record) ? record.dependant || null : record?.patient || record?.opdPatient || null

export const fullNameOf = (person) =>
  person?.fullName || [person?.firstName, person?.lastName].filter(Boolean).join(' ').trim()

/** The name to show on a record. A dependant whose details are missing is never called by the main patient's name. */
export const personName = (record, fallback = 'Unknown Patient') =>
  fullNameOf(personOf(record)) || (isDependantRecord(record) ? 'Dependant' : record?.patientName || fallback)

/** Whose payment a receipt is. A few older receipts name the dependant only on the bill. */
export const receiptSubject = (receipt) => ({
  dependantId: receipt?.dependantId || receipt?.billing?.dependantId || null,
  dependant: receipt?.dependant || receipt?.billing?.dependant || null,
  patient: receipt?.billing?.patient || null,
  opdPatient: receipt?.billing?.opdPatient || null,
})

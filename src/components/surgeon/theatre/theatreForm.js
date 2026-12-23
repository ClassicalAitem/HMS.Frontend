const ROLE_LABELS = {
  nurse: 'Nurse',
  doctor: 'Doctor',
  surgeon: 'Surgeon',
  'medical-director': 'Medical director',
  'other-staff': 'Other staff',
}
export const formatRole = (role) => ROLE_LABELS[role] || role || ''

export const EMPTY_VITALS = { bloodPressure: '', heartRate: '', respiratoryRate: '', temperature: '', oxygenSaturation: '' }
export const EMPTY_APGAR = { appearance: '', pulse: '', grimace: '', activity: '', respiration: '' }
export const EMPTY_BABY = {
  sex: '', apgarScore: EMPTY_APGAR, weight: '', length: '', headCircumference: '', deliveryTime: '',
  abdominalCircumference: '', randomBloodSugar: '', vitalSign: '', deformity: '',
}
export const EMPTY_ANAESTHESIA = { anesthesiaType: '', dosage: '', anestheticNote: '' }

export const SECTION_FIELDS = {
  schedule: ['procedureName', 'procedureCode', 'scheduledDate', 'startTime', 'endTime', 'operationRoom', 'status'],
  team: ['surgeonTeam', 'surgeonAssistants'],
  anaesthesia: ['anesthesiaDosages'],
  vitals: ['vitalSigns'],
  findings: ['surgicalFindings', 'procedure', 'estimatedBloodLoss', 'swabsUsed', 'specimensForHistology', 'complications', 'outcomes'],
  notes: ['notes'],
  baby: ['babyAssessment'],
}

export const SECTION_TITLES = {
  schedule: 'Procedure & Scheduling',
  team: 'Surgical Team',
  anaesthesia: 'Anesthesia',
  vitals: 'Vital Signs',
  findings: 'Findings & Outcome',
  medications: 'Post-Operative Medications',
  notes: 'Notes',
  baby: 'Baby Assessment',
}

const text = (value) => (value === undefined || value === null ? '' : String(value))

// Keeps the row's id, so the server knows which entry is being corrected
const fill = (row, empty) => ({
  ...(row?._id ? { _id: String(row._id) } : {}),
  ...Object.fromEntries(Object.keys(empty).map((key) => [key, text(row?.[key])])),
})
const fillRows = (rows, empty) => (rows?.length ? rows.map((row) => fill(row, empty)) : [fill(null, empty)])

const toLocalInput = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

const fillBaby = (baby) => ({
  ...fill(baby, EMPTY_BABY),
  apgarScore: Object.fromEntries(Object.keys(EMPTY_APGAR).map((key) => [key, text(baby?.apgarScore?.[key])])),
  deliveryTime: toLocalInput(baby?.deliveryTime),
})

/** The saved record in the shape the inputs use. */
export const formFromSurgery = (surgery) => ({
  procedureName: text(surgery?.procedureName),
  procedureCode: text(surgery?.procedureCode),
  scheduledDate: surgery?.scheduledDate ? new Date(surgery.scheduledDate).toISOString().split('T')[0] : '',
  startTime: text(surgery?.startTime),
  endTime: text(surgery?.endTime),
  operationRoom: text(surgery?.operationRoom),
  status: surgery?.status || 'scheduled',
  surgeonTeam: fillRows(surgery?.surgeonTeam, { surgeonName: '' }),
  surgeonAssistants: fillRows(surgery?.surgeonAssistants, { assistantName: '' }),
  anesthesiaDosages: fillRows(surgery?.anesthesiaDosages, EMPTY_ANAESTHESIA),
  vitalSigns: fillRows(surgery?.vitalSigns, EMPTY_VITALS),
  surgicalFindings: text(surgery?.surgicalFindings),
  procedure: text(surgery?.procedure),
  estimatedBloodLoss: text(surgery?.estimatedBloodLoss),
  swabsUsed: text(surgery?.swabsUsed),
  specimensForHistology: text(surgery?.specimensForHistology),
  complications: text(surgery?.complications),
  outcomes: text(surgery?.outcomes),
  notes: text(surgery?.notes),
  babyAssessment: surgery?.babyAssessment?.length ? surgery.babyAssessment.map(fillBaby) : [fillBaby(null)],
  showBaby: Boolean(surgery?.babyAssessment?.length),
  savedMedicines: (surgery?.postOperativeAssessment || [])
    .filter((item) => item?.medication)
    .map((item) => ({ _id: String(item._id), medication: item.medication })),
})

export const pickSection = (form, section) =>
  Object.fromEntries(SECTION_FIELDS[section].map((field) => [field, form[field]]))

/** What the server receives for a section. */
export const sectionPayload = (form, section) => {
  const data = pickSection(form, section)
  if (section === 'schedule') {
    // The date and name cannot be blank; the server keeps the saved ones
    if (!data.scheduledDate) delete data.scheduledDate
    if (!data.procedureName) delete data.procedureName
  }
  if (section === 'baby') {
    data.babyAssessment = data.babyAssessment.map((baby) => ({
      ...baby,
      deliveryTime: baby.deliveryTime ? new Date(baby.deliveryTime).toISOString() : '',
    }))
  }
  return data
}

export const isSectionChanged = (form, surgery, section) =>
  JSON.stringify(pickSection(form, section)) !== JSON.stringify(pickSection(formFromSurgery(surgery), section))

/**
 * Entries typed by somebody else that the named person has not confirmed, grouped by person.
 * A value that was changed again later is left out: only the latest one matters.
 */
export const entriesToConfirm = (log = []) => {
  const latest = new Map(log.map((entry) => [`${entry.field}:${entry.rowId || ''}`, entry]))
  const groups = new Map()
  latest.forEach((entry) => {
    const { doneBy, typedBy, confirmedAt } = entry
    if (!doneBy?.userId || doneBy.userId === typedBy?.userId || confirmedAt) return
    const group = groups.get(doneBy.userId) || { person: doneBy, entries: [] }
    group.entries.push(entry)
    groups.set(doneBy.userId, group)
  })
  return [...groups.values()]
}

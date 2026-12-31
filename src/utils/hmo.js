// Helpers for telling whether the person on screen is an HMO patient.
//
// A patient (or dependant) counts as an HMO patient when HMO details have been
// recorded for them. Each HMO entry carries an optional `dependantId`: entries
// with one belong to that dependant, entries without one belong to the main
// patient. When viewing a dependant, only that dependant's entries count; when
// viewing the main patient, only the patient-level entries count.

/** The HMO entries that belong to the person being viewed. */
export const hmosForSubject = (patient, dependantId = null) => {
  const hmos = patient?.hmos
  if (!Array.isArray(hmos) || hmos.length === 0) return []
  if (dependantId) {
    return hmos.filter((hmo) => String(hmo?.dependantId) === String(dependantId))
  }
  return hmos.filter((hmo) => !hmo?.dependantId)
}

/** The names of the HMOs that cover the person being viewed, or the fallback when there is none. */
export const hmoProvidersFor = (patient, dependantId = null, fallback = '') =>
  [...new Set(hmosForSubject(patient, dependantId).map((hmo) => hmo?.provider).filter(Boolean))].join(', ') || fallback

/** True when HMO details were recorded for the person being viewed. */
export const isHmoRecorded = (patient, dependantId = null) =>
  hmosForSubject(patient, dependantId).length > 0

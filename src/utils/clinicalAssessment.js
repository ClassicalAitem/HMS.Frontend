export const EXAMINATION_SYSTEMS = ['CVS', 'CHEST', 'ABDOMEN', 'CNS', 'MUSCULOSKELETAL', 'ENT', 'OTHER'];

export const emptyEntry = (system) => ({ system, findings: '', isNormal: false });

const written = (entries) => entries
  .filter((entry) => entry.system && entry.findings.trim())
  .map(({ system, findings, isNormal }) => ({ system, findings: findings.trim(), isNormal }));

/** An entry ticked Normal with nothing written would not be saved, so the doctor is asked about it. */
export const tickedWithoutFindings = (entries) =>
  entries.find((entry) => entry.isNormal && !entry.findings.trim()) || null;

const dataOf = (response) => response?.data ?? null;

const saveReviews = async ({ api, reviews, consultationId, patientId, dependantId, retrying }) => {
  const entries = written(reviews);
  if (!entries.length) return;
  // The first try may have reached the server even though its answer never came back.
  if (retrying && dataOf(await api.getReviews(consultationId))?.length) return;
  await api.createReviews(entries.map((entry) => ({
    ...entry, consultationId, patientId, ...(dependantId && { dependantId }),
  })));
};

const saveExamination = async ({ api, examination, consultationId, retrying }) => {
  const findings = written(examination.findings);
  const generalNotes = examination.generalNotes.trim();
  if (!findings.length && !generalNotes) return;
  const payload = { ...(generalNotes && { generalNotes }), findings };
  const existing = retrying ? dataOf(await api.getExamination(consultationId)) : null;
  if (existing) await api.updateExamination(existing.id || existing._id, payload);
  else await api.createExamination({ consultationId, ...payload });
};

/** Saves both sections of a consultation that is already saved. Gives the names of those that failed. */
export const saveClinicalAssessment = async (details) => {
  const results = await Promise.allSettled([saveReviews(details), saveExamination(details)]);
  return ['Review of Systems', 'Examination'].filter((_, index) => results[index].status === 'rejected');
};

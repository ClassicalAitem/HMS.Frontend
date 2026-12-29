// Same rule as the server: the ward has a few hours to finish its notes, then the admission is view only.
export const DISCHARGE_GRACE_HOURS = 5;

/** When a discharged admission becomes view only, in milliseconds. Null while the patient is still admitted. */
export const getDischargeLockTime = (admission) => {
  if (admission?.status !== 'discharged') return null;
  const dischargedAt = new Date(admission.dischargedAt || 0).getTime();
  return (Number.isFinite(dischargedAt) ? dischargedAt : 0) + DISCHARGE_GRACE_HOURS * 60 * 60 * 1000;
};

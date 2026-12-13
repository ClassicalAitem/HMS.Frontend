const DAY_MS = 24 * 60 * 60 * 1000;

export const getAdmissionBillingDays = (admission, now = new Date()) => {
  if (!admission?.confirmedAt) return 1;

  const start = new Date(admission.confirmedAt || admission.admittedAt || admission.createdAt);
  if (!Number.isFinite(start.getTime())) return 1;

  const end = admission.dischargedAt ? new Date(admission.dischargedAt) : now;
  if (!Number.isFinite(end.getTime())) return 1;

  return Math.max(1, Math.ceil((end.getTime() - start.getTime()) / DAY_MS));
};

export const getAdmissionChargeDays = (admission, item, now = new Date()) => {
  const configuredDays = Number(item?.billingDays);
  const plannedDays =
    Number.isInteger(configuredDays) && configuredDays >= 1 ? configuredDays : 1;

  return Math.max(getAdmissionBillingDays(admission, now), plannedDays);
};

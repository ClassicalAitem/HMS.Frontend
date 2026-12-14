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

export const isAdmissionPaymentCleared = (admission, bills = []) => {
  const admissionId = String(admission?._id || admission?.id || '');
  const appointmentId = String(admission?.appointmentId || '');
  const surgeryId = String(admission?.surgeryId || '');
  const directBillId = String(admission?.billId || '');
  const relatedItems = [];

  bills.forEach((bill) => {
    const billId = String(bill?.id || bill?._id || '');
    const isDirectAdmissionBill = directBillId && billId === directBillId;
    const matchingItems = (bill?.itemDetails || []).filter((item) =>
      isDirectAdmissionBill ||
      String(item.admissionId || '') === admissionId ||
      (appointmentId && String(item.appointmentId || '') === appointmentId) ||
      (surgeryId && String(item.surgeryId || '') === surgeryId)
    );

    if (matchingItems.length) {
      matchingItems.forEach((item) => relatedItems.push({ bill, item }));
    } else if (isDirectAdmissionBill) {
      relatedItems.push({ bill, item: null });
    }
  });

  return relatedItems.length > 0 && relatedItems.every(({ bill, item }) =>
    bill.isCleared === true ||
    (item && (
      ['paid', 'approved'].includes(String(item.paymentStatus || '').toLowerCase()) ||
      String(item.hmoStatus || '').toLowerCase() === 'approved'
    ))
  );
};

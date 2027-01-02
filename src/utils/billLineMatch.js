// One place that answers "has this order been billed, and what is the state of its bill line?"
//
// The rules copy the ones the cashier's Unbilled Items card uses to decide an item is already
// billed (PendingUnbilledItemsCard), so every screen agrees with what the cashier sees:
//   test            -> line.investigationId is the request AND the line names the same test
//   medicine        -> line.prescriptionId is the prescription AND the line is for the same inventory item
//   procedure       -> line.appointmentId (or surgeryId) is the procedure
//   admission item  -> line.admissionId is the admission AND the line names the same item
//
// Only a bill line counts. Statuses stored on the order itself (test.hmoStatus, prescription
// hmoStatus, the patient's HMO status) are never used: the backend copies one line's decision onto
// the whole prescription, so those fields can belong to a different item.

import { isLineForMedicine } from './medicineLine.js';

const norm = (value) => String(value ?? '').trim().toLowerCase();
const idOf = (value) => (value && typeof value === 'object' ? value.id || value._id : value);
const sameId = (a, b) => a != null && b != null && String(a) !== '' && String(a) === String(b);

// "PCV (Lab Test)" -> "pcv", "Ceftriaxone (1g) - administered doses" -> "ceftriaxone (1g)"
const baseName = (description) =>
  norm(description)
    .replace(/\s*-\s*administered doses$/, '')
    .replace(/\s*-\s*billed separately$/, '')
    .replace(/\s*\((lab test|scan|radiology scan|radiology|laboratory|covered by procedure package)\)$/, '')
    .trim();

// "Paracetamol 500mg (1 tab)" -> "paracetamol 500mg"
const drugName = (description) => baseName(description).replace(/\s*\(.*\)$/, '').trim();

const findLine = (billings, matches) => {
  for (const bill of billings || []) {
    for (const line of bill?.itemDetails || []) {
      if (line && matches(line, bill)) return { bill, line };
    }
  }
  return null;
};

const hasNoLink = (line, ...keys) => keys.every((key) => !line[key]);

// Legacy lines saved before orders were linked: trust them only inside the bill the order
// itself points to.
const isOrdersOwnBill = (order, bill) => Boolean(order?.billId) && sameId(idOf(bill), order.billId);

export const findTestBillLine = (investigation, test, billings) => {
  const invId = idOf(investigation);
  const testObj = test && typeof test === 'object' ? test : { name: test };
  const name = baseName(testObj.name || testObj.testName || testObj.code);
  if (!name) return null;
  return findLine(billings, (line, bill) => {
    const linkedId = line.investigationId || line.investigationRequestId;
    if (linkedId) {
      if (!sameId(linkedId, invId)) return false;
      return (
        baseName(line.description) === name ||
        (testObj.serviceChargeId && sameId(line.serviceChargeId, testObj.serviceChargeId))
      );
    }
    return (
      hasNoLink(line, 'prescriptionId', 'admissionId', 'appointmentId', 'surgeryId') &&
      isOrdersOwnBill(investigation, bill) &&
      baseName(line.description) === name
    );
  });
};

// The tests of a request that are not on a bill yet. Each line accounts for one test, because the same
// test can be ordered twice.
export const findUnbilledTests = (investigation, tests, billings) => {
  const billed = (billings || [])
    .flatMap((bill) => bill?.itemDetails || [])
    .filter((line) => sameId(line.investigationId, idOf(investigation)))
    .map((line) => baseName(line.description));
  return (tests || []).filter((test) => {
    const at = billed.indexOf(baseName(typeof test === 'string' ? test : test?.name || test?.code));
    if (at < 0) return true;
    billed.splice(at, 1);
    return false;
  });
};

export const findMedicationBillLine = (prescription, medication, billings) => {
  const rxId = idOf(prescription);
  const name = drugName(medication?.drugName || medication?.name);
  if (!name) return null;
  return findLine(billings, (line, bill) => {
    if (line.prescriptionId) {
      return (
        sameId(line.prescriptionId, rxId) &&
        isLineForMedicine(line, medication, prescription.medications || [medication])
      );
    }
    return (
      hasNoLink(line, 'investigationId', 'admissionId', 'appointmentId', 'surgeryId') &&
      isOrdersOwnBill(prescription, bill) &&
      drugName(line.description) === name
    );
  });
};

export const findProcedureBillLine = (procedure, billings) => {
  const appointmentId = procedure?.appointmentId || idOf(procedure);
  const surgeryId = procedure?.surgeryId;
  if (!appointmentId && !surgeryId) return null;
  return findLine(
    billings,
    (line) => sameId(line.appointmentId, appointmentId) || sameId(line.surgeryId, surgeryId)
  );
};

export const findAdmissionItemBillLine = (admission, itemName, billings) => {
  const admissionId = idOf(admission);
  const name = baseName(itemName);
  if (!admissionId || !name) return null;
  return findLine(
    billings,
    (line) =>
      sameId(line.admissionId, admissionId) &&
      !line.timedServiceSessionId &&
      baseName(line.description) === name
  );
};

// approved | rejected | partial  -> the HMO decision on the line
// paid                           -> paid at the cashier
// pending                        -> billed, waiting for payment or the HMO
// not_billed                     -> no bill line yet
export const billLineStatus = (match) => {
  if (!match) return 'not_billed';
  const { line, bill } = match;
  const hmo = norm(line.hmoStatus || line.hmoApprovalStatus);
  if (hmo === 'approved' || hmo === 'rejected' || hmo === 'partial') return hmo;
  const payment = norm(line.paymentStatus);
  if (payment === 'approved') return 'approved';
  if (payment === 'paid' || line.isCleared === true || bill?.isCleared === true) return 'paid';
  return 'pending';
};

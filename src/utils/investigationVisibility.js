import { findTestBillLine } from './billLineMatch';

const normalize = (value) => String(value || '').trim().toLowerCase();

const matchesSubject = (billing, investigation) => {
  const billingPatientId = billing.patientId || billing.patient?.id || billing.patient?._id;
  const investigationPatientId = investigation.patientId || investigation.patient?.id || investigation.patient?._id;
  const billingDependantId = billing.dependantId || billing.dependant?.id || billing.dependant?._id;
  const investigationDependantId = investigation.dependantId;
  const billingOpdPatientId = billing.opdPatientId || billing.opdPatient?.id || billing.opdPatient?._id;
  const investigationOpdPatientId = investigation.opdPatientId;

  if (investigationDependantId) {
    return String(billingDependantId) === String(investigationDependantId);
  }
  if (investigationOpdPatientId) {
    return String(billingOpdPatientId) === String(investigationOpdPatientId);
  }
  return String(billingPatientId) === String(investigationPatientId) && !billingDependantId;
};

// Uses the same rules as the cashier (utils/billLineMatch.js): the line must be linked to this
// request and name this test. A service charge alone is not enough, because the same test
// (e.g. FBC) billed at an earlier visit carries the same service charge.
const findBillingMatch = (investigation, test, billings) => {
  if (!investigation || !Array.isArray(billings)) return null;
  const subjectBillings = billings
    .filter((billing) => matchesSubject(billing, investigation))
    .sort((first, second) => (
      new Date(second.updatedAt || second.createdAt || 0).getTime() -
      new Date(first.updatedAt || first.createdAt || 0).getTime()
    ));
  const match = findTestBillLine(investigation, test, subjectBillings);
  return match ? { billing: match.bill, item: match.line } : null;
};

const findBillingItem = (investigation, test, billings) => (
  findBillingMatch(investigation, test, billings)?.item || null
);

export const enrichInvestigationTestPayment = (investigation, test, billings = []) => {
  const testObj = test && typeof test === 'object' ? { ...test } : { name: test };
  // Ordered after a procedure was added and the procedure is paid: there is no separate bill.
  if (investigation?.procedureCoverage === 'paid') {
    return {
      ...testObj,
      isBilled: true,
      isPaid: true,
      isCleared: false,
      paymentStatus: 'paid',
      hmoStatus: null,
      isHmoCovered: false,
      coverageType: 'procedure',
    };
  }
  const match = findBillingMatch(investigation, test, billings);
  // Not billed yet: say so explicitly. Do not keep a status stamped on the test itself,
  // or an unbilled test can look approved and unlock "Add Lab Result".
  if (!match) {
    return {
      ...testObj,
      isBilled: false,
      isPaid: false,
      isCleared: false,
      paymentStatus: 'unbilled',
      hmoStatus: null,
      isHmoCovered: false,
      coverageType: 'unknown',
    };
  }

  const { billing, item } = match;
  const hmoStatus = normalize(item.hmoStatus) ? item.hmoStatus : null;
  const isCleared = item.isCleared === true || billing.isCleared === true;
  const paymentStatus = item.paymentStatus || (isCleared ? 'paid' : 'unpaid');
  const isPaid = normalize(paymentStatus) === 'paid' || isCleared;
  const isHmoCovered = ['approved', 'partial'].includes(normalize(hmoStatus));

  return {
    ...testObj,
    isBilled: true,
    isPaid,
    isCleared,
    paymentStatus,
    hmoStatus,
    isHmoCovered,
    coverageType: hmoStatus ? 'hmo' : isPaid ? 'self_pay' : 'unknown',
  };
};

export const isInvestigationTestVisible = (investigation, test, billings = []) => {
  const billingItem = findBillingItem(investigation, test, billings);
  if (!billingItem) return false;

  const hmoStatus = normalize(billingItem.hmoStatus);
  const paymentStatus = normalize(billingItem.paymentStatus);
  const isCleared = billingItem.isCleared === true;

  // 1. HMO Approved / Covered
  if (hmoStatus === 'approved' || hmoStatus === 'partial') {
    return true;
  }

  // 2. Self-Pay or Out-Of-Pocket Paid at Cashier
  if (paymentStatus === 'paid' || isCleared) {
    return true;
  }

  // 3. Fully covered by HMO with zero balance
  if (typeof billingItem.patientOwes === 'number' && billingItem.patientOwes === 0 && billingItem.hmoCovered > 0) {
    return true;
  }

  return false;
};

export const filterVisibleInvestigation = (investigation, billings = []) => {
  if (!investigation) return null;

  const rawTests = Array.isArray(investigation.tests) && investigation.tests.length > 0
    ? investigation.tests
    : (investigation.testName || investigation.investigationType ? [{ name: investigation.testName || investigation.investigationType }] : []);

  const visibleTests = rawTests
    .map((test) => {
      const billingItem = findBillingItem(investigation, test, billings);
      if (!billingItem) return null;

      const isVisible = isInvestigationTestVisible(investigation, test, billings);
      if (!isVisible) return null;

      const testObj = typeof test === 'object' ? { ...test } : { name: test };
      const hmoStatus = normalize(billingItem.hmoStatus);
      const paymentStatus = normalize(billingItem.paymentStatus);
      const isCleared = billingItem.isCleared === true;
      const isPaid = paymentStatus === 'paid' || isCleared;
      const isHmoCovered = hmoStatus === 'approved' || hmoStatus === 'partial';

      testObj.isPaid = isPaid;
      testObj.isCleared = isCleared;
      testObj.paymentStatus = billingItem.paymentStatus || (isCleared ? 'paid' : 'unpaid');
      // Only set hmoStatus if item is actually HMO covered/approved. If paid at cashier, strip HMO status so it displays as Paid self-pay.
      testObj.hmoStatus = isHmoCovered ? billingItem.hmoStatus : null;
      testObj.isHmoCovered = isHmoCovered;
      testObj.coverageType = isHmoCovered ? 'hmo' : isPaid ? 'self_pay' : 'unknown';

      return testObj;
    })
    .filter(Boolean);

  return visibleTests.length > 0 ? { ...investigation, tests: visibleTests } : null;
};

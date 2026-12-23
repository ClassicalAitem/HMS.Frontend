// Works out what a patient's bills and receipts add up to.

const PAID_RECEIPT_STATUSES = ['paid', 'approved'];

const lower = (value) => String(value || '').toLowerCase();

export const formatNaira = (amount) => `₦${(Number(amount) || 0).toLocaleString()}`;

export const recordId = (record) => record?.id || record?._id || null;

/** The API wraps lists in different ways; this always returns a plain array. */
export const toList = (response, key) => {
  const data = response?.data?.data ?? response?.data ?? response ?? [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  return recordId(data) ? [data] : [];
};

const dependantOf = (record) => record?.dependantId ?? recordId(record?.dependant);

/** A dependant's records never show on the guardian's page, and the other way round. */
export const belongsToSubject = (record, dependantId) => {
  const owner = dependantOf(record) ?? dependantOf(record?.billing);
  return dependantId ? String(owner) === String(dependantId) : !owner;
};

export const newestFirst = (records) =>
  [...records].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

export const itemName = (item) => item?.description || item?.service || item?.code || 'Billed item';

const summariseItem = (item, bill) => {
  const covered = lower(item.hmoStatus) === 'approved';
  const paymentStatus = lower(item.paymentStatus);
  const settled = bill.isCleared || covered || PAID_RECEIPT_STATUSES.includes(paymentStatus);
  const quantity = Number(item.quantity) || 1;
  const price = Number(item.price ?? item.unitPrice) || 0;
  const hasTotal = item.total != null && Number.isFinite(Number(item.total));
  return {
    name: itemName(item),
    quantity,
    price,
    total: hasTotal ? Number(item.total) : price * quantity,
    status: covered && paymentStatus !== 'paid' ? 'Covered' : settled ? 'Paid' : 'Outstanding',
  };
};

/** One bill with its receipts, amounts and status worked out. */
export const summariseBill = (bill, receipts = []) => {
  const id = recordId(bill);
  const billReceipts = id
    ? receipts.filter((receipt) => String(receipt.billingId || recordId(receipt.billing)) === String(id))
    : [];
  const total = Number(bill.totalAmount ?? bill.subtotalAmount) || 0;
  const receiptsTotal = billReceipts
    .filter((receipt) => PAID_RECEIPT_STATUSES.includes(lower(receipt.status)))
    .reduce((sum, receipt) => sum + (Number(receipt.amountPaid) || 0), 0);

  let outstanding = Math.max(0, total - receiptsTotal);
  if (bill.isCleared) outstanding = 0;
  else if (bill.outstandingBill != null && Number.isFinite(Number(bill.outstandingBill))) {
    outstanding = Math.max(0, Number(bill.outstandingBill));
  }
  const paid = receiptsTotal || Math.max(0, total - outstanding);
  const rawItems = [bill.itemDetails, bill.itemDetail].find(Array.isArray) || [];

  return {
    id,
    bill,
    receipts: billReceipts,
    items: rawItems.map((item) => summariseItem(item, bill)),
    title: rawItems.map(itemName).join(', ') || bill.description || 'General bill',
    date: bill.createdAt || bill.created_at || bill.date || null,
    raisedBy: [bill.raisedBy?.firstName, bill.raisedBy?.lastName].filter(Boolean).join(' '),
    total,
    discount: Number(bill.discountAmount) || 0,
    paid,
    outstanding,
    status: outstanding === 0 ? 'Paid' : paid > 0 ? 'Partly paid' : 'Outstanding',
  };
};

export const totalBills = (summaries) =>
  summaries.reduce(
    (sum, bill) => ({
      billed: sum.billed + bill.total,
      paid: sum.paid + bill.paid,
      outstanding: sum.outstanding + bill.outstanding,
    }),
    { billed: 0, paid: 0, outstanding: 0 }
  );

export const cashierName = (receipt) =>
  [receipt.cashier?.firstName, receipt.cashier?.lastName].filter(Boolean).join(' ') ||
  receipt.cashier?.name ||
  receipt.cashierName ||
  'Not recorded';

export const receiptDate = (receipt) => receipt.paidAt || receipt.createdAt || null;

export const billMatches = (summary, search) => {
  const term = lower(search).trim();
  if (!term) return true;
  return [summary.title, summary.raisedBy, ...summary.receipts.map((receipt) => receipt.reference)]
    .some((text) => lower(text).includes(term));
};

export const receiptMatches = (receipt, search) => {
  const term = lower(search).trim();
  if (!term) return true;
  const items = Array.isArray(receipt.billing?.itemDetails) ? receipt.billing.itemDetails.map(itemName) : [];
  return [receipt.reference, cashierName(receipt), receipt.paymentMethod, ...items]
    .some((text) => lower(text).includes(term));
};

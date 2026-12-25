/** Where the money on a receipt belongs. Keep in step with paymentDestination.ts on the server. */
export const DESTINATION_LABELS = {
  form: 'Form Registration',
  consultation: 'Consultation',
  laboratory: 'Laboratory',
  radiology: 'Radiology / Scan',
  pharmacy: 'Pharmacy',
  admission: 'Admission',
  surgery: 'Surgery',
  delivery: 'Delivery',
  nursing: 'Nursing',
  vaccination: 'Vaccination',
  emergency: 'Emergency',
  ambulance: 'Ambulance',
  neonatal: 'Neonatal',
  other: 'Other',
};

const normalise = (value) => (value === 'lab_test' ? 'laboratory' : value);

/** [{ destination, amount }]. Older receipts hold one destination for the whole amount. */
export const getPaymentShares = (receipt) => {
  if (Array.isArray(receipt?.paymentBreakdown) && receipt.paymentBreakdown.length) return receipt.paymentBreakdown;
  if (!receipt?.paymentDestination) return [];
  return [{ destination: normalise(receipt.paymentDestination), amount: Number(receipt.amountPaid || 0) }];
};

/** "Pharmacy ₦3,000, Laboratory ₦2,000", or only the name when there is one. */
export const formatPaymentDestinations = (receipt, fallback = 'N/A') => {
  const shares = getPaymentShares(receipt);
  if (!shares.length) return fallback;
  const label = ({ destination }) => DESTINATION_LABELS[destination] || destination;
  if (shares.length === 1) return label(shares[0]);
  return shares.map((share) => `${label(share)} ₦${Number(share.amount).toLocaleString()}`).join(', ');
};

/** A copy of the receipt holding only the money for these destinations, or null when there is none. */
export const onlyDestinations = (receipt, destinations) => {
  const shares = getPaymentShares(receipt).filter((share) => destinations.includes(share.destination));
  if (!shares.length) return null;
  return {
    ...receipt,
    paymentBreakdown: shares,
    amountPaid: Math.round(shares.reduce((sum, share) => sum + Number(share.amount || 0), 0) * 100) / 100,
  };
};

/** The same split the server saves, for showing the cashier before they submit. */
export const splitPayment = (amount, lines, chosenIndices) => {
  const paying = [
    lines.filter((line) => chosenIndices.includes(line.index) && line.owes > 0),
    lines.filter((line) => !line.isSettled && line.owes > 0),
    lines.filter((line) => line.owes > 0),
  ].find((group) => group.length);
  const kobo = Math.round((Number(amount) || 0) * 100);
  if (!paying || kobo <= 0) return [];
  const totals = new Map();
  paying.forEach((line) => totals.set(line.destination, (totals.get(line.destination) || 0) + line.owes));
  const sum = [...totals.values()].reduce((a, b) => a + b, 0);
  const shares = [...totals]
    .map(([destination, owed]) => ({ destination, kobo: Math.round((owed / sum) * kobo) }))
    .sort((a, b) => b.kobo - a.kobo);
  shares[0].kobo += kobo - shares.reduce((total, share) => total + share.kobo, 0);
  return shares.filter((share) => share.kobo > 0).map((share) => ({ destination: share.destination, amount: share.kobo / 100 }));
};

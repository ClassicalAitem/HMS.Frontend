import React, { useEffect, useState } from 'react';
import { getAllBillings, getAllReceiptByPatientId } from '@/services/api/billingAPI';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import { FaFileInvoiceDollar } from 'react-icons/fa';

const getDependantId = (record) =>
  record?.dependantId ?? record?.dependant?.id ?? record?.dependant?._id ?? null;

const getList = (response, key) => {
  const data = response?.data?.data ?? response?.data ?? response ?? [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  return data?.id || data?._id ? [data] : [];
};

const formatAmount = (amount) => `₦${(Number(amount) || 0).toLocaleString()}`;

const PatientBillsHistory = ({ patientId, dependantId = null }) => {
  const [bills, setBills] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    const fetchHistory = async () => {
      if (!patientId) {
        setBills([]);
        setReceipts([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      const [billingResult, receiptResult] = await Promise.allSettled([
        getAllBillings({ patientId, ...(dependantId ? { dependantId } : {}) }),
        getAllReceiptByPatientId(patientId),
      ]);

      if (!mounted) return;

      const matchesSubject = (record) =>
        dependantId
          ? String(getDependantId(record) ?? getDependantId(record?.billing)) === String(dependantId)
          : !getDependantId(record) && !getDependantId(record?.billing);

      const errors = [];
      if (billingResult.status === 'fulfilled') {
        setBills(getList(billingResult.value, 'billings').filter(matchesSubject));
      } else {
        setBills([]);
        errors.push('Unable to load billed items.');
      }

      if (receiptResult.status === 'fulfilled') {
        setReceipts(getList(receiptResult.value, 'receipts').filter(matchesSubject));
      } else {
        setReceipts([]);
        errors.push('Unable to load payment and cashier details.');
      }

      setError(errors.join(' '));
      setLoading(false);
    };

    fetchHistory();
    return () => {
      mounted = false;
    };
  }, [patientId, dependantId]);

  if (loading) {
    return (
      <div className="card bg-base-100 shadow-sm border border-base-200 p-6 flex justify-center">
        <span className="loading loading-spinner loading-md" />
      </div>
    );
  }

  return (
    <div className="card bg-base-100 shadow-sm border border-base-200 mb-6">
      <div className="card-body p-6">
        <div className="flex items-center gap-2 mb-4 border-b border-base-200 pb-3">
          <FaFileInvoiceDollar className="text-primary text-xl" />
          <h2 className="text-lg font-bold text-base-content">Billing History</h2>
        </div>

        {error && (
          <p role="alert" className="alert alert-warning mb-3 text-sm">
            {error}
          </p>
        )}

        {bills.length === 0 ? (
          <div className="py-8 text-center text-sm text-base-content/50 border border-dashed border-base-300 rounded-lg">
            No billing history found for this patient.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-sm w-full">
              <thead>
                <tr className="bg-base-200/50">
                  <th className="text-xs font-semibold">Date & Time</th>
                  <th className="text-xs font-semibold">Billed Item(s)</th>
                  <th className="text-xs font-semibold text-right">Bill Total (₦)</th>
                  <th className="text-xs font-semibold text-right">Paid (₦)</th>
                  <th className="text-xs font-semibold text-right">Outstanding (₦)</th>
                  <th className="text-xs font-semibold">Status</th>
                  <th className="text-xs font-semibold">Cashier / Payment</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((bill, billIndex) => {
                  const billId = bill.id || bill._id;
                  const billReceipts = billId
                    ? receipts.filter((receipt) =>
                      String(receipt.billingId || receipt.billing?.id || receipt.billing?._id) === String(billId)
                    )
                    : [];
                  const paidReceipts = billReceipts.filter((receipt) =>
                    ['paid', 'approved'].includes(String(receipt.status || '').toLowerCase())
                  );
                  const totalAmount = Number(bill.totalAmount ?? bill.subtotalAmount) || 0;
                  const paidFromReceipts = paidReceipts.reduce(
                    (sum, receipt) => sum + (Number(receipt.amountPaid) || 0),
                    0
                  );
                  const outstandingAmount = bill.isCleared
                    ? 0
                    : bill.outstandingBill != null && Number.isFinite(Number(bill.outstandingBill))
                      ? Math.max(0, Number(bill.outstandingBill))
                      : Math.max(0, totalAmount - paidFromReceipts);
                  const paidAmount = paidFromReceipts || (
                    bill.isCleared ? totalAmount : Math.max(0, totalAmount - outstandingAmount)
                  );
                  const billStatus = outstandingAmount === 0
                    ? 'Paid'
                    : paidAmount > 0
                      ? 'Partially paid'
                      : 'Outstanding';
                  const billStatusClass = outstandingAmount === 0
                    ? 'badge-success'
                    : paidAmount > 0
                      ? 'badge-warning'
                      : 'badge-error';
                  const items = Array.isArray(bill.itemDetails)
                    ? bill.itemDetails
                    : Array.isArray(bill.itemDetail)
                      ? bill.itemDetail
                      : [];
                  const date = bill.createdAt || bill.created_at || bill.date;

                  return (
                    <tr key={billId || `bill-${billIndex}`} className="hover:bg-base-200/30">
                      <td className="whitespace-nowrap text-sm text-base-content/80">
                        {date ? formatNigeriaDateTime(date) : '—'}
                      </td>
                      <td className="min-w-64 text-sm text-base-content/80">
                        {items.length > 0 ? (
                          <ul className="space-y-1">
                            {items.map((item, index) => {
                              const itemStatus = String(item.paymentStatus || '').toLowerCase();
                              const isCovered = String(item.hmoStatus || '').toLowerCase() === 'approved';
                              const isPaid = bill.isCleared || ['paid', 'approved'].includes(itemStatus) || isCovered;
                              const statusLabel = isCovered && itemStatus !== 'paid' ? 'Covered' : isPaid ? 'Paid' : 'Outstanding';
                              const lineTotal = item.total != null && Number.isFinite(Number(item.total))
                                ? Number(item.total)
                                : (Number(item.price ?? item.unitPrice) || 0) * (Number(item.quantity) || 1);
                              return (
                                <li key={item.id || `${billId}-item-${index}`} className="flex items-center justify-between gap-3">
                                  <span>{item.description || item.service || item.code || 'Billed item'}</span>
                                  <span className="flex shrink-0 items-center gap-2">
                                    <span>{formatAmount(lineTotal)}</span>
                                    <span className={`badge badge-xs ${isPaid ? 'badge-success' : 'badge-warning'}`}>
                                      {statusLabel}
                                    </span>
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <span>{bill.description || 'General Bill'}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-right text-sm font-medium">
                        {formatAmount(totalAmount)}
                      </td>
                      <td className="whitespace-nowrap text-right text-sm text-success font-medium">
                        {formatAmount(paidAmount)}
                      </td>
                      <td className="whitespace-nowrap text-right text-sm text-error font-medium">
                        {formatAmount(outstandingAmount)}
                      </td>
                      <td>
                        <span className={`badge badge-sm ${billStatusClass}`}>{billStatus}</span>
                      </td>
                      <td className="min-w-48 text-sm text-base-content/80">
                        {billReceipts.length > 0 ? (
                          <ul className="space-y-1">
                            {billReceipts.map((receipt, index) => {
                              const cashierName = [
                                receipt.cashier?.firstName,
                                receipt.cashier?.lastName,
                              ].filter(Boolean).join(' ') ||
                                receipt.cashier?.name ||
                                receipt.cashierName ||
                                (receipt.cashierId ? 'Cashier' : '');
                              const paymentStatus = receipt.status
                                ? String(receipt.status).replace(/_/g, ' ')
                                : 'Payment recorded';
                              return (
                                <li key={receipt.id || receipt._id || `${billId}-receipt-${index}`}>
                                  <span className="font-medium">{cashierName || 'Cashier not recorded'}</span>
                                  <span className="block text-xs capitalize text-base-content/60">
                                    {formatAmount(receipt.amountPaid)} · {paymentStatus}
                                  </span>
                                  {(receipt.paidAt || receipt.createdAt) && (
                                    <span className="block text-xs text-base-content/50">
                                      {formatNigeriaDateTime(receipt.paidAt || receipt.createdAt)}
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <span className="text-base-content/50">No payment recorded</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default PatientBillsHistory;

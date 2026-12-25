import React, { useState, useEffect } from 'react';
import { FaTimes } from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import { useAppSelector } from '../../store/hooks';
import { getDiscountDisplay } from '@/utils/discountUtils';
import { getPaymentDestinations } from '@/services/api/billingAPI';
import { DESTINATION_LABELS, splitPayment } from '@/utils/paymentDestination';
import { applyPatientCreditToBill, getPatientCredits } from '@/services/api/patientCreditAPI';

const ReceiptModal = ({ isOpen, onClose, billingId, billing, bill, patientId, onSubmit, onCreditApplied }) => {
  const activeBilling = billing || bill;
  const user = useAppSelector((state) => state.auth.user);
  const userFullName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '';

  const [formData, setFormData] = useState({
    amountPaid: '',
    paymentMethod: '',
    paidBy: 'self',
    paymentDestination: '',
    bankName: '',
    senderName: '',
    sessionId: '',
  });

  const [selectedItems, setSelectedItems] = useState([]);
  const [billLines, setBillLines] = useState([]);
  const [linesFailed, setLinesFailed] = useState(false);
  const [corrections, setCorrections] = useState({});
  // A discount on the bill was approved by the Medical Director / Super Admin; the cashier cannot switch it off.
  const applyDiscount = Number(activeBilling?.discountAmount) > 0;
  const [excessHandling, setExcessHandling] = useState('');
  const [creditBalance, setCreditBalance] = useState(0);
  const [applyingCredit, setApplyingCredit] = useState(false);
  const canHoldCredit = Boolean(activeBilling?.patientId || (!activeBilling?.opdPatientId && patientId));

  useEffect(() => {
    let active = true;
    // The cashier must say what happened to the extra money. Nothing is assumed.
    setExcessHandling(canHoldCredit ? '' : 'change');
    if (isOpen && canHoldCredit && (activeBilling?.patientId || patientId)) {
      getPatientCredits(
        activeBilling?.patientId || patientId,
        activeBilling?.dependantId,
      )
        .then((data) => { if (active) setCreditBalance(Number(data?.totalCredit) || 0); })
        .catch(() => { if (active) setCreditBalance(0); });
    } else {
      setCreditBalance(0);
    }
    return () => { active = false; };
  }, [
    isOpen,
    activeBilling?.id,
    activeBilling?.patientId,
    activeBilling?.dependantId,
    patientId,
    canHoldCredit,
  ]);

  const lineCount = activeBilling?.itemDetails?.length || 0;
  useEffect(() => {
    setBillLines([]);
    setCorrections({});
    setLinesFailed(false);
    if (!isOpen || !billingId || !lineCount) return undefined;
    let active = true;
    getPaymentDestinations(billingId)
      .then((lines) => { if (active) setBillLines(lines); })
      .catch(() => { if (active) setLinesFailed(true); });
    return () => { active = false; };
  }, [isOpen, billingId, lineCount]);

  // Initialize selected items (unpaid items)
  useEffect(() => {
    if (isOpen && activeBilling?.itemDetails) {
      const unpaidIndices = activeBilling.itemDetails
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => item.paymentStatus !== 'paid' && item.hmoStatus !== 'approved' && item.isCleared !== true)
        .map(({ index }) => index);
      setSelectedItems(unpaidIndices);
    } else {
      setSelectedItems([]);
    }
  }, [isOpen, activeBilling]);

  // Update amountPaid when selected items change or discount is toggled
  useEffect(() => {
    if (activeBilling?.itemDetails && selectedItems.length > 0) {
      const grossTotal = selectedItems.reduce((sum, idx) => sum + Number(activeBilling.itemDetails[idx].total || 0), 0);
      const discountVal = (applyDiscount && Number(activeBilling.discountAmount) > 0)
        ? Number(activeBilling.discountAmount)
        : 0;
      const outstanding = activeBilling.outstandingBill !== undefined && activeBilling.outstandingBill !== null
        ? Math.max(0, Number(activeBilling.outstandingBill))
        : Infinity;
      const netAmount = Math.min(Math.max(0, grossTotal - discountVal), outstanding);
      setFormData(prev => ({ ...prev, amountPaid: netAmount.toString() }));
    } else if ((!activeBilling?.itemDetails || activeBilling.itemDetails.length === 0) && isOpen && activeBilling) {
      const grossTotal = Number(activeBilling.totalAmount || activeBilling.subtotalAmount || 0);
      const discountVal = (applyDiscount && Number(activeBilling.discountAmount) > 0)
        ? Number(activeBilling.discountAmount)
        : 0;
      const outstanding = activeBilling.outstandingBill !== undefined && activeBilling.outstandingBill !== null
        ? Math.max(0, Number(activeBilling.outstandingBill))
        : Infinity;
      const netAmount = Math.min(Math.max(0, grossTotal - discountVal), outstanding);
      setFormData(prev => ({ ...prev, amountPaid: netAmount.toString() }));
    } else if (selectedItems.length === 0 && isOpen && activeBilling) {
      setFormData(prev => ({ ...prev, amountPaid: '' }));
    }
  }, [selectedItems, activeBilling, isOpen, applyDiscount]);

  useEffect(() => {
    if (isOpen) {
      setFormData(prev => ({
        ...prev,
        senderName: prev.senderName || userFullName
      }));
    }
  }, [isOpen, userFullName]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      ...formData,
      paidItemIndices: selectedItems,
      excessHandling: excess > 0 ? excessHandling : '',
      itemDestinations: corrections,
    });
    onClose();
    // Reset form
    setFormData({
      amountPaid: '',
      paymentMethod: '',
      paidBy: 'self',
      paymentDestination: '',
      bankName: '',
      senderName: userFullName,
      sessionId: '',
    });
  };

  const handleCancel = () => {
    onClose();
    // Reset form
    setFormData({
      amountPaid: '',
      paymentMethod: '',
      paidBy: 'self',
      paymentDestination: '',
      bankName: '',
      senderName: userFullName,
      sessionId: '',
    });
  };

  if (!isOpen) return null;

  const grossTotal = (activeBilling?.itemDetails && selectedItems.length > 0)
    ? selectedItems.reduce((sum, idx) => sum + Number(activeBilling.itemDetails[idx].total || 0), 0)
    : Number(activeBilling?.totalAmount || activeBilling?.subtotalAmount || 0);
  const discountVal = (applyDiscount && Number(activeBilling?.discountAmount) > 0)
    ? Number(activeBilling.discountAmount)
    : 0;
  const itemsNet = Math.max(0, grossTotal - discountVal);
  const billBalance = activeBilling && activeBilling.outstandingBill !== undefined && activeBilling.outstandingBill !== null
    ? Math.max(0, Number(activeBilling.outstandingBill))
    : itemsNet;
  const netPayable = Math.min(itemsNet, billBalance);
  const tendered = Number(formData.amountPaid) || 0;
  const excess = Math.max(0, tendered - billBalance);
  const linesWithDestination = billLines.map((line) => ({
    ...line,
    destination: corrections[line.index] || line.destination,
  }));
  const paymentShares = splitPayment(Math.min(tendered, billBalance), linesWithDestination, selectedItems);
  const creditToUse = Math.floor(Math.min(creditBalance, billBalance));

  const handlePayFromCredit = async () => {
    if (!billingId || creditToUse <= 0) return;
    setApplyingCredit(true);
    try {
      const result = await applyPatientCreditToBill(billingId);
      toast.success(`₦${Number(result?.used || creditToUse).toLocaleString()} paid from patient credit`);
      onCreditApplied?.(result);
      handleCancel();
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.response?.data?.error || 'Could not pay from credit');
    } finally {
      setApplyingCredit(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-opacity-50" onClick={handleCancel} />

      {/* Modal */}
      <div className="relative z-10 w-full max-w-lg mx-4 shadow-xl card bg-base-100 max-h-[90vh] flex flex-col">
        <div className="p-6 card-body overflow-y-auto">
          {/* Header */}
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-semibold text-primary">Generate Receipt</h2>
            {/* <p>Making payment for the bill</p> */}
            <button
              type="button"
              onClick={handleCancel}
              className="btn btn-ghost btn-sm btn-circle"
            >
              <FaTimes className="w-4 h-4" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Items to Pay */}
            {activeBilling && activeBilling.itemDetails && activeBilling.itemDetails.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-base-content">
                    Items to Pay
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer hover:text-primary">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs checkbox-primary"
                      checked={
                        activeBilling.itemDetails.filter(item => item.paymentStatus !== 'paid' && item.hmoStatus !== 'approved').length > 0 &&
                        selectedItems.length === activeBilling.itemDetails.filter(item => item.paymentStatus !== 'paid' && item.hmoStatus !== 'approved').length
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          const unpaidIndices = activeBilling.itemDetails
                            .map((item, index) => ({ item, index }))
                            .filter(({ item }) => item.paymentStatus !== 'paid' && item.hmoStatus !== 'approved' && item.isCleared !== true)
                            .map(({ index }) => index);
                          setSelectedItems(unpaidIndices);
                        } else {
                          setSelectedItems([]);
                        }
                      }}
                    />
                    Select All
                  </label>
                </div>
                <div className="bg-base-200 rounded-lg p-2 max-h-56 overflow-y-auto space-y-1">
                  {activeBilling.itemDetails.map((item, index) => {
                    const isPaid = item.paymentStatus === 'paid' || item.hmoStatus === 'approved' || item.isCleared === true || activeBilling.isCleared;
                    return (
                      <div key={index} className={`flex items-center justify-between gap-2 p-2 rounded-md ${isPaid ? 'opacity-50' : 'hover:bg-base-100'}`}>
                        <label className={`flex min-w-0 flex-1 items-center gap-3 ${isPaid ? '' : 'cursor-pointer'}`}>
                          <input
                            type="checkbox"
                            className="checkbox checkbox-sm checkbox-primary"
                            checked={selectedItems.includes(index) || isPaid}
                            disabled={isPaid}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedItems(prev => [...prev, index]);
                              } else {
                                setSelectedItems(prev => prev.filter(i => i !== index));
                              }
                            }}
                          />
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">{item.description} {item.code ? `(${item.code})` : ''}</span>
                            <span className="text-xs opacity-70">Qty: {item.quantity}</span>
                          </div>
                        </label>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm font-bold">₦{Number(item.total).toLocaleString()}</span>
                          {!isPaid && linesWithDestination[index] && (
                            <select
                              className="select select-bordered select-xs w-36"
                              aria-label={`Destination for ${item.description}`}
                              value={linesWithDestination[index].destination}
                              onChange={(e) => {
                                const { value } = e.target;
                                setCorrections((prev) => ({ ...prev, [index]: value }));
                              }}
                            >
                              {Object.entries(DESTINATION_LABELS).map(([key, label]) => (
                                <option key={key} value={key}>{label}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Approved discount (read-only for the cashier) */}
            {applyDiscount && (
              <div className="p-3.5 bg-warning/10 border border-warning/30 rounded-xl space-y-1">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-bold text-sm text-base-content">
                    🏷️ {getDiscountDisplay(activeBilling)?.title || 'Approved Discount'}
                  </span>
                  <span className="badge badge-warning font-bold text-xs">
                    -₦{Number(activeBilling.discountAmount).toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-base-content/70">
                  {activeBilling.discountReason ? `Reason: ${activeBilling.discountReason}. ` : ''}
                  Given by {[activeBilling.discountApprovedBy, activeBilling.discountApprovedRole && `(${activeBilling.discountApprovedRole})`].filter(Boolean).join(' ') || 'an approver'}.
                </p>
              </div>
            )}

            {/* Patient credit */}
            {creditBalance > 0 && billBalance > 0 && (
              <div className="p-3.5 bg-success/10 border border-success/30 rounded-xl flex items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="block font-bold text-sm text-base-content">Credit on file: ₦{creditBalance.toLocaleString()}</span>
                  <span className="text-base-content/70">Money the patient overpaid before.</span>
                </div>
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  disabled={applyingCredit || creditToUse <= 0}
                  onClick={handlePayFromCredit}
                >
                  {applyingCredit ? 'Applying…' : `Pay ₦${creditToUse.toLocaleString()} from credit`}
                </button>
              </div>
            )}

            {/* Bill Payment Breakdown */}
            <div className="flex justify-between items-center bg-base-200/60 p-3 rounded-lg text-xs border border-base-200">
              <div>
                <span className="text-base-content/60 block">Whole Money (Subtotal)</span>
                <span className="font-semibold text-sm">₦{grossTotal.toLocaleString()}</span>
              </div>
              {applyDiscount && Number(activeBilling?.discountAmount) > 0 && (
                <div className="text-center text-warning">
                  <span className="block font-medium">Discount Applied</span>
                  <span className="font-bold text-sm">-₦{Number(activeBilling.discountAmount).toLocaleString()}</span>
                </div>
              )}
              <div className="text-right">
                <span className="text-base-content/60 block">Balance Due</span>
                <span className="font-bold text-base text-primary">₦{netPayable.toLocaleString()}</span>
              </div>
            </div>

            {/* amount paid & paid by*/}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="block mb-2 text-sm font-medium text-base-content">
                  Amount Paid
                </label>
                <input
                  type="number"
                  name="amountPaid"
                  value={formData.amountPaid}
                  onChange={handleInputChange}
                  placeholder="Type the amount paid"
                  className="w-full input input-bordered"
                  required
                />
              </div>
              <div>
                <label className="block mb-2 text-sm font-medium text-base-content">
                  Paid By
                </label>
                <input type="hidden" name="paidBy" value={formData.paidBy} />
                <span className="block w-full px-4 py-3 border rounded-lg bg-base-200">Self</span>
              </div>
            </div>

            {excess > 0 && (
              <div className="p-3 rounded-lg border border-info/40 bg-info/10 space-y-2 text-sm">
                <p className="font-semibold">
                  ₦{tendered.toLocaleString()} received for a ₦{billBalance.toLocaleString()} balance — ₦{excess.toLocaleString()} extra.
                </p>
                <p className="text-xs text-base-content/70">Only ₦{billBalance.toLocaleString()} is recorded against this bill.</p>
                <fieldset>
                  <legend className="mb-2 font-semibold">What happened to the extra ₦{excess.toLocaleString()}?</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[
                      { id: 'change', title: 'I gave it back', note: 'The patient left with the change.', disabled: false },
                      {
                        id: 'credit',
                        title: 'We are keeping it',
                        note: canHoldCredit ? 'Saved as credit for their next bill.' : 'This patient has no file to hold credit.',
                        disabled: !canHoldCredit,
                      },
                    ].map((choice) => (
                      <label
                        key={choice.id}
                        className={`flex items-start gap-2 rounded-lg border p-3 ${
                          excessHandling === choice.id ? 'border-primary bg-primary/10' : 'border-base-300 bg-base-100'
                        } ${choice.disabled ? 'opacity-50' : 'cursor-pointer'}`}
                      >
                        <input
                          type="radio"
                          name="excessHandling"
                          className="radio radio-sm radio-primary mt-0.5"
                          checked={excessHandling === choice.id}
                          disabled={choice.disabled}
                          onChange={() => setExcessHandling(choice.id)}
                        />
                        <span>
                          <span className="block font-semibold">{choice.title}</span>
                          <span className="block text-xs text-base-content/70">{choice.note}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            {/* payment method & destination */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
              <label className="block mb-2 text-sm font-medium text-base-content">
                Payment Method
              </label>
              <select
                name="paymentMethod"
                value={formData.paymentMethod}
                onChange={handleInputChange}
                className="w-full select select-bordered"
                required
              >
                <option value="">Select payment method</option>
                <option value="cash">Cash</option>
                <option value="transfer">Bank transfer</option>
                <option value="pos">POS</option>
              </select>
            </div>
              <div>
                <label className="block mb-2 text-sm font-medium text-base-content">
                  Payment Destination
                </label>
                {lineCount > 0 ? (
                  <div className="rounded-lg border border-base-300 bg-base-200/60 p-3 text-sm" aria-live="polite">
                    {paymentShares.length > 0 ? (
                      <ul className="space-y-1">
                        {paymentShares.map((share) => (
                          <li key={share.destination} className="flex justify-between gap-3">
                            <span>{DESTINATION_LABELS[share.destination]}</span>
                            <span className="font-semibold">₦{share.amount.toLocaleString()}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-base-content/60">
                        {linesFailed ? 'Will be worked out when you save.' : 'Pick the items being paid for.'}
                      </span>
                    )}
                  </div>
                ) : (
                  <select
                    name="paymentDestination"
                    value={formData.paymentDestination}
                    onChange={handleInputChange}
                    className="w-full select select-bordered"
                    required
                  >
                    <option value="">Select Destination</option>
                    {['form', 'consultation', 'laboratory', 'radiology', 'pharmacy', 'admission', 'surgery', 'nursing', 'vaccination'].map((key) => (
                      <option key={key} value={key}>{DESTINATION_LABELS[key]}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Conditional Bank Transfer Fields */}
            {formData.paymentMethod === 'transfer' && (
              <div className="space-y-1 p-3 bg-base-200 rounded-lg border-l-4 border-primary">
                <p className="text-sm font-medium text-base-content mb-3">Bank Transfer Details</p>

                <div>
                  <label className="block mb-2 text-sm font-medium text-base-content">
                    Bank Name <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    name="bankName"
                    value={formData.bankName}
                    onChange={handleInputChange}
                    placeholder="Enter bank name"
                    className="w-full input input-bordered"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-2 text-sm font-medium text-base-content">
                    Sender's Name <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    name="senderName"
                    value={formData.senderName}
                    onChange={handleInputChange}
                    placeholder="Enter sender's full name"
                    className="w-full input input-bordered"
                    required
                  />
                </div>


                <div>
                  <label className="block mb-2 text-sm font-medium text-base-content">
                    Session ID <span className="text-base-content/50">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    name="sessionId"
                    value={formData.sessionId}
                    onChange={handleInputChange}
                    placeholder="Enter session ID (optional)"
                    className="w-full input input-bordered"
                  />
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3 justify-end pt-4">
              <button
                type="button"
                onClick={handleCancel}
                className="btn btn-outline"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  !formData.amountPaid ||
                  !formData.paymentMethod ||
                  (excess > 0 && !excessHandling) ||
                  (formData.paymentMethod === 'transfer' && (!formData.bankName || !formData.senderName))
                }
              >
                Send Receipt
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ReceiptModal;

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { markCreditGivenBack } from '@/services/api/patientCreditAPI';

const naira = (value) => `₦${Number(value || 0).toLocaleString()}`;

/** Takes money off the patient's credit because the cash was handed back. */
const GiveBackCredit = ({ credit, onDone }) => {
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    setSaving(true);
    try {
      const result = await markCreditGivenBack(credit.id);
      toast.success(
        result.isExpense
          ? `${naira(result.removed)} given back. Sent for approval as an expense.`
          : `${naira(result.removed)} given back.`
      );
      await onDone?.();
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.response?.data?.error || 'Could not update this credit.');
    } finally {
      setSaving(false);
      setAsking(false);
    }
  };

  if (!asking) {
    return (
      <button type="button" className="btn btn-outline btn-xs whitespace-nowrap" onClick={() => setAsking(true)}>
        Cash given back
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-xs" role="group" aria-label="Confirm">
      <span>
        Take {naira(credit.canGiveBack)} off their credit?
        {credit.canGiveBack < Number(credit.amount) && ' The rest is already used.'}
      </span>
      <button type="button" className="btn btn-primary btn-xs" onClick={confirm} disabled={saving}>
        {saving ? 'Saving…' : 'Yes, cash was given'}
      </button>
      <button type="button" className="btn btn-ghost btn-xs" onClick={() => setAsking(false)} disabled={saving}>
        Cancel
      </button>
    </div>
  );
};

export default GiveBackCredit;

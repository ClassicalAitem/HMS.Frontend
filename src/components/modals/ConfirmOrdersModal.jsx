import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { updatePatientStatus } from '@/services/api/patientsAPI';
import { updateDependantStatus } from '@/services/api/dependantAPI';
import { PATIENT_STATUS } from '@/constants/patientStatus';

// Order items (from the consultation's getBillItems) are grouped under these,
// in display order. Any item whose `code` isn't listed falls into "Other".
const GROUPS = [
  { code: 'PRESCRIPTION', title: 'Prescriptions', icon: '💊' },
  { code: 'LAB', title: 'Lab Tests', icon: '🔬' },
  { code: 'RAD', title: 'Scans / Radiology', icon: '🩻' },
  { code: 'SURGERY', title: 'Procedures', icon: '🔪' },
  { code: 'ADMISSION', title: 'Admission', icon: '🏥' },
];

// The three destinations the doctor sends the reviewed orders to.
const SEND_TARGETS = [
  { role: 'pharmacist', label: 'Pharmacist', icon: '💊', color: 'btn-warning', status: PATIENT_STATUS.AWAITING_PHARMACY },
  { role: 'cashier', label: 'Cashier', icon: '💰', color: 'btn-accent', status: PATIENT_STATUS.AWAITING_CASHIER },
  { role: 'hmo', label: 'HMO', icon: '🏢', color: 'btn-primary', status: PATIENT_STATUS.AWAITING_HMO },
];

const naira = (value) =>
  `₦${Number(value || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const itemAmount = (item) =>
  item?.lineTotal != null
    ? Number(item.lineTotal) || 0
    : (Number(item?.price) || 0) * (Number(item?.quantity) || 1);

const ConfirmOrdersModal = ({
  items = [],
  patientId,
  patient = null,
  defaultDependantId = null,
  defaultDependantLabel = null,
  showPrices = true,
  onUpdated,
  buttonLabel = 'Review & Send',
  buttonClassName = 'btn btn-sm btn-primary gap-2',
  targets = ['pharmacist', 'cashier', 'hmo'],
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [sendingRole, setSendingRole] = useState(null);

  const subject = useMemo(() => {
    if (defaultDependantId) {
      return { type: 'dependant', id: defaultDependantId, label: defaultDependantLabel || 'Dependant' };
    }
    return {
      type: 'patient',
      id: patientId,
      label: `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || 'Patient',
    };
  }, [defaultDependantId, defaultDependantLabel, patientId, patient]);

  const grouped = useMemo(() => {
    const list = Array.isArray(items) ? items : [];
    const known = new Set(GROUPS.map((g) => g.code));
    const buckets = GROUPS.map((g) => ({ ...g, rows: list.filter((i) => i.code === g.code) }));
    const otherRows = list.filter((i) => !known.has(i.code));
    if (otherRows.length) buckets.push({ code: 'OTHER', title: 'Other', icon: '📋', rows: otherRows });
    return buckets.filter((b) => b.rows.length > 0);
  }, [items]);

  const total = useMemo(
    () => (Array.isArray(items) ? items.reduce((sum, i) => sum + itemAmount(i), 0) : 0),
    [items],
  );

  const sendTargets = SEND_TARGETS.filter((t) => targets.includes(t.role));

  const close = () => {
    if (sendingRole) return;
    setIsOpen(false);
  };

  const handleSend = async (target) => {
    if (!subject?.id) {
      toast.error('No patient selected');
      return;
    }
    setSendingRole(target.role);
    const promise =
      subject.type === 'dependant'
        ? updateDependantStatus(subject.id, { status: target.status })
        : updatePatientStatus(subject.id, { status: target.status });

    toast.promise(promise, {
      loading: `Sending ${subject.label} to ${target.label}...`,
      success: `${subject.label} sent to ${target.label}`,
      error: (err) => err?.response?.data?.message || `Failed to send to ${target.label}`,
    });

    try {
      await promise;
      setIsOpen(false);
      if (onUpdated) onUpdated();
    } catch {
      // surfaced by toast.promise
    } finally {
      setSendingRole(null);
    }
  };

  return (
    <>
      <button type="button" className={buttonClassName} onClick={() => setIsOpen(true)}>
        {buttonLabel}
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div className="fixed inset-0 bg-black/60" onClick={close} />

          <div className="relative z-10 w-full max-w-lg shadow-xl card bg-base-100 max-h-[90vh] flex flex-col">
            <div className="p-5 sm:p-6 flex flex-col gap-4 overflow-hidden">
              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-base-content">Confirm orders</h2>
                  <p className="text-sm text-base-content/60 truncate">
                    Review {subject.label}&apos;s orders, then send.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs btn-circle shrink-0"
                  onClick={close}
                  disabled={!!sendingRole}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              {/* Send actions (top) */}
              <div className="rounded-xl border border-base-200 bg-base-200/40 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-base-content/60 mb-2">
                  Send to
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {sendTargets.map((target) => (
                    <button
                      key={target.role}
                      type="button"
                      className={`btn btn-sm ${target.color} gap-1`}
                      onClick={() => handleSend(target)}
                      disabled={!!sendingRole}
                    >
                      {sendingRole === target.role ? (
                        <span className="loading loading-spinner loading-xs" />
                      ) : (
                        <span>{target.icon}</span>
                      )}
                      <span>{target.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Item list */}
              <div className="space-y-4 overflow-y-auto flex-1 -mx-1 px-1">
                {grouped.length === 0 ? (
                  <div className="text-center py-10 text-sm text-base-content/50 border border-dashed border-base-300 rounded-xl">
                    No prescriptions, tests, scans or procedures have been ordered yet.
                  </div>
                ) : (
                  grouped.map((group) => (
                    <div key={group.code}>
                      <div className="flex items-center gap-2 mb-2">
                        <span>{group.icon}</span>
                        <h3 className="text-sm font-semibold text-base-content">{group.title}</h3>
                        <span className="badge badge-ghost badge-sm">{group.rows.length}</span>
                      </div>
                      <ul className="space-y-1.5">
                        {group.rows.map((item, idx) => {
                          const unavailable = item.availability === 'unavailable';
                          return (
                            <li
                              key={`${group.code}-${idx}`}
                              className="flex items-start justify-between gap-3 px-3 py-2 bg-base-200/50 rounded-lg"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-base-content break-words">
                                  {item.description || '—'}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  {Number(item.quantity) > 1 && (
                                    <span className="text-xs text-base-content/60">
                                      Qty: {item.quantity}
                                    </span>
                                  )}
                                  {unavailable && (
                                    <span className="badge badge-error badge-xs text-white">
                                      Out of stock
                                    </span>
                                  )}
                                </div>
                              </div>
                              {showPrices && (
                                <span className="text-sm font-semibold text-base-content whitespace-nowrap">
                                  {naira(itemAmount(item))}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))
                )}
              </div>

              {/* Total */}
              {showPrices && grouped.length > 0 && (
                <div className="flex items-center justify-between pt-3 border-t border-base-200">
                  <span className="text-sm font-semibold text-base-content/70">Estimated total</span>
                  <span className="text-base font-bold text-base-content">{naira(total)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ConfirmOrdersModal;

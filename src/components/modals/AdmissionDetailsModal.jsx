import React from 'react';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import AdmissionClinicalSummaryTab from '@/components/admitted/AdmissionClinicalSummaryTab';

const AdmissionDetailsModal = ({
  admission,
  doctorName,
  showPrices = true,
  onClose,
}) => {
  if (!admission) return null;

  const status = String(admission.status || 'active').toLowerCase();
  const statusClass = status === 'active'
    ? 'badge-success'
    : status === 'discharged'
      ? 'badge-neutral'
      : 'badge-warning';
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="admission-details-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-base-200 bg-base-100 shadow-xl"
      >
        <header className="flex items-center justify-between border-b border-base-200 bg-base-100 p-5">
          <div>
            <h2 id="admission-details-title" className="text-lg font-bold text-base-content">
              Admission Details
            </h2>
            <p className="mt-1 text-xs text-base-content/60">
              {admission.admittedAt || admission.createdAt
                ? `Created ${formatNigeriaDateTime(admission.admittedAt || admission.createdAt)}`
                : 'Admission plan'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-circle btn-ghost"
            aria-label="Close admission details"
            onClick={onClose}
          >
            ✕
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge ${statusClass} badge-sm capitalize`}>{status}</span>
            <span className={`badge ${admission.confirmedAt ? 'badge-info' : 'badge-warning'} badge-sm`}>
              {admission.confirmedAt ? 'Confirmed by nurse' : 'Awaiting nurse confirmation'}
            </span>
            {admission.isBilled && <span className="badge badge-outline badge-sm">Billed</span>}
            {doctorName && <span className="text-sm text-base-content/60">Admitted by Dr. {doctorName}</span>}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Ward', admission.ward || '—'],
              ['Bed number', admission.bedNumber || '—'],
              ['Admission date', admission.admittedAt || admission.createdAt
                ? formatNigeriaDateTime(admission.admittedAt || admission.createdAt)
                : '—'],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-base-200/50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-base-content/50">{label}</p>
                <p className="mt-1 font-medium text-base-content">{value}</p>
              </div>
            ))}
          </div>

          <section>
            <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-base-content/70">
              Consultation and admission details
            </h3>
            <AdmissionClinicalSummaryTab admission={admission} showPrices={showPrices} />
          </section>

          {admission.admissionNotes && (
            <section className="rounded-lg border border-warning/30 bg-warning/5 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-base-content/60">Additional note for nursing</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-base-content">{admission.admissionNotes}</p>
            </section>
          )}

          {admission.dischargeNotes && (
            <section className="rounded-lg border border-base-200 bg-base-200/20 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-base-content/60">Discharge notes</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-base-content">{admission.dischargeNotes}</p>
            </section>
          )}
        </div>

        <footer className="flex justify-end border-t border-base-200 bg-base-100 p-4">
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
            Close
          </button>
        </footer>
      </section>
    </div>
  );
};

export default AdmissionDetailsModal;

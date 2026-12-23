import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FaArrowLeft, FaSearch } from 'react-icons/fa';
import RoleBasedLayout from '@/layouts/RoleBasedLayout';
import BillsList, { BillTotals } from '@/components/patient-details/BillsList';
import { EmptyLine, StatusPill } from '@/components/patient-details/Section';
import AdjustDiscountModal from '@/components/modals/AdjustDiscountModal';
import usePatientProfile from '@/hooks/usePatientProfile';
import usePatientBills from '@/hooks/usePatientBills';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import { billMatches, cashierName, formatNaira, itemName, receiptDate, receiptMatches } from '@/utils/patientBills';

const PER_PAGE = 10;
const BILL_STATUSES = ['Outstanding', 'Partly paid', 'Paid'];
const RECEIPT_TONES = { paid: 'good', approved: 'good', pending: 'waiting', active: 'info' };

const ReceiptsList = ({ receipts }) => (
  <ul className="divide-y divide-base-300">
    {receipts.map((receipt, index) => {
      const status = String(receipt.status || 'recorded').toLowerCase();
      const items = Array.isArray(receipt.billing?.itemDetails) ? receipt.billing.itemDetails : [];
      return (
        <li key={receipt.id || receipt._id || index} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-2">
          <div className="min-w-0 flex-1">
            <p className="break-words font-medium">{receipt.reference || 'No reference'}</p>
            <p className="truncate text-sm text-base-content/60">{items.map(itemName).join(', ') || 'General bill'}</p>
            <p className="text-sm text-base-content/60">
              {receiptDate(receipt) ? formatNigeriaDateTime(receiptDate(receipt)) : 'No date'}, cashier: {cashierName(receipt)}
            </p>
          </div>
          <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
            <StatusPill tone={RECEIPT_TONES[status] || 'bad'}>{status.replace(/_/g, ' ')}</StatusPill>
            <p className="text-right sm:w-32">
              <span className="block font-semibold tabular-nums">{formatNaira(receipt.amountPaid)}</span>
              <span className={`block text-sm text-base-content/60 ${/^(pos|hmo)$/i.test(receipt.paymentMethod) ? 'uppercase' : 'capitalize'}`}>
                {receipt.paymentMethod}
              </span>
            </p>
          </div>
        </li>
      );
    })}
  </ul>
);

/** Every bill and receipt of one patient or dependant. Opened with "View all" on the details page. */
const PatientBilling = ({ basePath, listPath, canDiscount = false }) => {
  const { patientId, dependantId, isDependant, patient, subject } = usePatientProfile({ listPath, withRecords: false });
  const { bills, receipts, totals, error, loading, reload } = usePatientBills(patientId, dependantId);
  const [tab, setTab] = useState('bills');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [discountBill, setDiscountBill] = useState(null);

  const showingBills = tab === 'bills';
  const found = showingBills
    ? bills.filter((bill) => (status === 'all' || bill.status === status) && billMatches(bill, search))
    : receipts.filter((receipt) => receiptMatches(receipt, search));
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const currentPage = Math.min(page, pages);
  const shown = found.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
  const total = showingBills ? bills.length : receipts.length;

  const change = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  return (
    <RoleBasedLayout>
      <div className="space-y-4 pb-6">
        <div className="flex items-center gap-2">
          <Link
            to={`${basePath}/${patientId}${isDependant ? `?dependantId=${dependantId}` : ''}`}
            className="btn btn-ghost btn-circle btn-sm"
            aria-label="Back to details"
            title="Back to details"
          >
            <FaArrowLeft />
          </Link>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold sm:text-2xl">Billing and receipts</h1>
            {patient && (
              <p className="text-sm text-base-content/60">
                {[subject.fullName, subject.hospitalId].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
          <BillTotals totals={totals} loading={loading} />
        </div>
        {error && <p role="alert" className="alert alert-warning text-sm">{error}</p>}

        <div className="rounded-2xl border border-base-300 bg-base-100">
          <div className="flex flex-col gap-3 border-b border-base-300 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-1 self-start rounded-xl bg-base-200 p-1" role="group" aria-label="Show">
              {[
                { id: 'bills', label: 'Bills', count: bills.length },
                { id: 'receipts', label: 'Receipts', count: receipts.length },
              ].map(({ id, label, count }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => change(setTab)(id)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-medium ${tab === id ? 'bg-base-100 text-base-content shadow-sm' : 'text-base-content/65 hover:text-base-content'}`}
                >
                  {label} <span className="font-normal text-base-content/60">{count}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              {showingBills && (
                <select
                  aria-label="Status"
                  value={status}
                  onChange={(event) => change(setStatus)(event.target.value)}
                  className="select select-bordered w-full rounded-xl sm:w-44"
                >
                  <option value="all">All statuses</option>
                  {BILL_STATUSES.map((name) => <option key={name}>{name}</option>)}
                </select>
              )}
              <label className="input input-bordered flex w-full items-center gap-2 rounded-xl sm:w-72">
                <FaSearch className="shrink-0 text-sm text-base-content/50" />
                <input
                  type="search"
                  aria-label={showingBills ? 'Search bills' : 'Search receipts'}
                  placeholder={showingBills ? 'Item or receipt number' : 'Receipt number, item or cashier'}
                  value={search}
                  onChange={(event) => change(setSearch)(event.target.value)}
                  className="grow"
                />
              </label>
            </div>
          </div>

          <div className="px-4 py-1">
            {loading ? (
              <div className="space-y-3 py-3">
                {[1, 2, 3, 4].map((row) => <div key={row} className="skeleton h-14 w-full" />)}
              </div>
            ) : found.length === 0 ? (
              !(error && total === 0) && (
                <EmptyLine>{total === 0 ? `No ${tab} yet.` : `No ${tab} match your search.`}</EmptyLine>
              )
            ) : showingBills ? (
              <BillsList bills={shown} onDiscount={canDiscount ? setDiscountBill : undefined} />
            ) : (
              <ReceiptsList receipts={shown} />
            )}
          </div>

          {found.length > PER_PAGE && (
            <div className="flex items-center justify-between gap-3 border-t border-base-300 px-4 py-3 text-sm">
              <span className="text-base-content/60">
                {(currentPage - 1) * PER_PAGE + 1} to {Math.min(currentPage * PER_PAGE, found.length)} of {found.length}
              </span>
              <div className="flex gap-2">
                <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="btn btn-outline btn-sm rounded-xl">
                  Previous
                </button>
                <button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className="btn btn-outline btn-sm rounded-xl">
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {canDiscount && (
        <AdjustDiscountModal
          isOpen={Boolean(discountBill)}
          onClose={() => setDiscountBill(null)}
          billing={discountBill}
          patientName={subject.fullName}
          approverRole="Super Admin"
          onSuccess={reload}
        />
      )}
    </RoleBasedLayout>
  );
};

export default PatientBilling;

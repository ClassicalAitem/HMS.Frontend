import React from 'react';
import { Link } from 'react-router-dom';
import { FaFileInvoiceDollar } from 'react-icons/fa';
import BillsList, { BillTotals } from '@/components/patient-details/BillsList';
import { EmptyLine, Section } from '@/components/patient-details/Section';

const SHOWN = 5;

/** The newest bills on a details page. Everything else is on the "View all" page. */
const PatientBillsHistory = ({ id, billing, viewAllPath, onDiscount }) => {
  const { bills, receipts, totals, error, loading } = billing;
  const hasRecords = bills.length > 0 || receipts.length > 0;

  return (
    <Section
      id={id}
      icon={FaFileInvoiceDollar}
      title="Billing and receipts"
      count={bills.length}
      action={hasRecords && <Link to={viewAllPath} className="btn btn-outline btn-primary btn-sm rounded-xl">View all</Link>}
    >
      {error && <p role="alert" className="alert alert-warning mb-4 text-sm">{error}</p>}
      <BillTotals totals={totals} loading={loading} />
      <div className="mt-3">
        {loading ? (
          <div className="skeleton h-24 w-full" />
        ) : bills.length === 0 ? (
          !error && <EmptyLine>No bills yet.</EmptyLine>
        ) : (
          <BillsList bills={bills.slice(0, SHOWN)} onDiscount={onDiscount} />
        )}
      </div>
      {bills.length > SHOWN && (
        <p className="mt-3 text-sm text-base-content/60">
          Showing the {SHOWN} newest of {bills.length} bills.{' '}
          <Link to={viewAllPath} className="font-medium text-primary hover:underline">View all bills and receipts</Link>
        </p>
      )}
    </Section>
  );
};

export default PatientBillsHistory;

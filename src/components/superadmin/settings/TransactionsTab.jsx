import { todayText } from '@/utils/serverClock';
import { formatPaymentDestinations } from '@/utils/paymentDestination';
import { fullNameOf, personName, receiptSubject } from '@/utils/person';
import React, { useEffect, useState, useMemo } from 'react';
import {
  FaDownload,
  FaSearch,
  FaFilter,
  FaCalendarAlt,
  FaMoneyBillWave,
  FaClock,
  FaCheckCircle,
  FaUndo,
  FaFileInvoiceDollar,
} from 'react-icons/fa';
import { getBillingSummary, getReceiptRecords, getReceiptSummary } from '@/services/api/billingAPI';
import { exportRowsToCsv } from '@/pages/superadmin/reports/reportUtils';
import { formatNigeriaDateTime, formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { showErrorToast } from '@/utils/errorHandler';
import toast from 'react-hot-toast';
import { PaginationBar } from '@/pages/accountant/accountantUtils';
import { RECORD_PAGE_SIZES, useRecordPage } from '@/hooks/useRecordPage';
import { todayAndMonth } from '@/utils/recordPeriod';

const toTransaction = (receipt) => {
  const items = receipt.billing?.itemDetails || [];
  return {
    id: receipt.id,
    reference: receipt.reference || receipt.id,
    patient: personName(receiptSubject(receipt), receipt.senderName || 'Medical Patient'),
    service:
      formatPaymentDestinations(receipt, '') ||
      (items.length
        ? `${items[0].description || items[0].code || 'Item'} (${items.length} items)`
        : 'Clinical Services'),
    amount: Number(receipt.amountPaid || 0),
    rawDate: receipt.paidAt || receipt.createdAt,
    paymentMethod: receipt.paymentMethod || 'Cash',
    status: receipt.status || 'paid',
    cashier: fullNameOf(receipt.cashier) || 'Cashier Desk',
  };
};

const TransactionsTab = () => {
  const [period, setPeriod] = useState('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [isExporting, setIsExporting] = useState(false);
  const [income, setIncome] = useState(null);
  const [pendingBills, setPendingBills] = useState(0);

  const {
    records,
    totals,
    loading,
    failed,
    refresh,
    readAll,
    search: searchTerm,
    setSearch: setSearchTerm,
    table,
  } = useRecordPage(getReceiptRecords, {
    period,
    customStart: customStartDate,
    customEnd: customEndDate,
    method: methodFilter,
  });
  const transactions = useMemo(() => records.map(toTransaction), [records]);

  // The four cards always cover the whole hospital, whatever is filtered below them
  useEffect(() => {
    let isCurrent = true;
    Promise.all([getReceiptSummary(todayAndMonth()), getBillingSummary()])
      .then(([incomeRes, billedRes]) => {
        if (!isCurrent) return;
        setIncome(incomeRes?.data?.data || null);
        setPendingBills(billedRes?.data?.data?.outstanding || 0);
      })
      .catch((error) => isCurrent && showErrorToast(error, 'Failed to load the totals'));
    return () => {
      isCurrent = false;
    };
  }, []);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
    }).format(amount || 0);
  };

  // Export to CSV
  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    let exported = [];
    try {
      exported = (await readAll()).map(toTransaction);
    } catch (error) {
      showErrorToast(error, 'The export could not be prepared. Please try again.');
      return;
    } finally {
      setIsExporting(false);
    }
    if (!exported.length) {
      toast.error('No transactions available to export');
      return;
    }

    const columns = [
      { key: 'reference', label: 'Transaction / Receipt ID' },
      { key: 'patient', label: 'Patient Name' },
      { key: 'service', label: 'Service / Department' },
      { key: 'amount', label: 'Amount Paid (₦)' },
      { key: 'paymentMethod', label: 'Payment Method' },
      { key: 'date', label: 'Transaction Date' },
      { key: 'cashier', label: 'Cashier / Officer' },
      { key: 'status', label: 'Status' },
    ];

    const rows = exported.map((t) => ({
      reference: t.reference,
      patient: t.patient,
      service: t.service,
      amount: t.amount,
      paymentMethod: t.paymentMethod,
      date: t.rawDate ? formatNigeriaDate(t.rawDate) : '—',
      cashier: t.cashier,
      status: t.status,
    }));

    const filename = `hospital_transactions_${period}_${todayText()}.csv`;
    exportRowsToCsv(rows, columns, filename);
    toast.success(`Exported ${rows.length} transactions to ${filename}`);
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setPeriod('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setMethodFilter('all');
  };

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    period !== 'all' ||
    customStartDate !== '' ||
    customEndDate !== '' ||
    methodFilter !== 'all';

  return (
    <div className="space-y-6">
      {/* Real Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Today's Revenue */}
        <div className="bg-base-100 rounded-2xl p-5 border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider block mb-0.5">
              Today's Collections
            </span>
            <span className="text-2xl font-bold text-primary">
              {formatCurrency(income?.today)}
            </span>
            <span className="text-[11px] text-base-content/50 block mt-1">Live payments today</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center text-xl font-bold">
            <FaMoneyBillWave />
          </div>
        </div>

        {/* This Month's Revenue */}
        <div className="bg-base-100 rounded-2xl p-5 border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider block mb-0.5">
              This Month's Revenue
            </span>
            <span className="text-2xl font-bold text-success">
              {formatCurrency(income?.month)}
            </span>
            <span className="text-[11px] text-base-content/50 block mt-1">Current calendar month</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-success/10 text-success flex items-center justify-center text-xl font-bold">
            <FaCheckCircle />
          </div>
        </div>

        {/* Pending / Outstanding Bills */}
        <div className="bg-base-100 rounded-2xl p-5 border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider block mb-0.5">
              Pending Bills Due
            </span>
            <span className="text-2xl font-bold text-warning">
              {formatCurrency(pendingBills)}
            </span>
            <span className="text-[11px] text-warning/80 font-medium block mt-1">
              Active ledger outstandings
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-warning/10 text-warning flex items-center justify-center text-xl font-bold">
            <FaClock />
          </div>
        </div>

        {/* Total Ledger Revenue */}
        <div className="bg-base-100 rounded-2xl p-5 border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider block mb-0.5">
              Total Receipts Recorded
            </span>
            <span className="text-2xl font-bold text-base-content">
              {formatCurrency(income?.amount)}
            </span>
            <span className="text-[11px] text-base-content/50 block mt-1">
              {(income?.count || 0).toLocaleString()} issued receipts
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-base-200 text-base-content flex items-center justify-center text-xl font-bold">
            <FaFileInvoiceDollar />
          </div>
        </div>
      </div>

      {/* Main Filter & Action Bar */}
      <div className="bg-base-100 rounded-2xl border border-base-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search Box */}
          <div className="relative w-full lg:w-96">
            <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base-content/40 w-3.5 h-3.5" />
            <input
              type="text"
              placeholder="Search by receipt ID, patient, service, cashier..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input input-bordered input-sm w-full pl-10 rounded-xl bg-base-200/50 focus:bg-base-100"
            />
          </div>

          {/* Filters & Export */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Period Filter */}
            <div className="flex items-center gap-1.5 text-xs text-base-content/70">
              <FaCalendarAlt className="w-3 h-3 text-primary" />
              <span>Period:</span>
              <select
                className="select select-bordered select-xs rounded-lg"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="1_month">Last 1 Month</option>
                <option value="3_months">Last 3 Months</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            {/* Payment Method Filter */}
            <div className="flex items-center gap-1.5 text-xs text-base-content/70">
              <FaFilter className="w-3 h-3" />
              <span>Method:</span>
              <select
                className="select select-bordered select-xs rounded-lg"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
              >
                <option value="all">All Methods</option>
                <option value="cash">Cash</option>
                <option value="pos">POS</option>
                <option value="transfer">Transfer</option>
                <option value="hmo">HMO</option>
              </select>
            </div>

            {/* Reset Button */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="btn btn-ghost btn-xs text-xs gap-1 text-error hover:bg-error/10 rounded-lg"
                title="Reset all filters"
              >
                <FaUndo className="w-2.5 h-2.5" />
                <span>Reset</span>
              </button>
            )}

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="btn btn-primary btn-sm rounded-xl gap-1.5 shadow-sm text-white"
            >
              <FaDownload className="w-3.5 h-3.5" />
              <span>{isExporting ? 'Preparing...' : 'Export CSV'}</span>
            </button>
          </div>
        </div>

        {/* Custom Date Pickers */}
        {period === 'custom' && (
          <div className="flex items-center gap-2 pt-2 border-t border-base-200 text-xs">
            <span className="text-base-content/70 font-medium">Custom Range:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="input input-bordered input-xs rounded-lg"
            />
            <span className="text-base-content/50">to</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="input input-bordered input-xs rounded-lg"
            />
          </div>
        )}
      </div>

      {/* Transactions Table */}
      <div className="bg-base-100 rounded-2xl border border-base-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-base-content flex items-center gap-2">
            <span>Payment Receipt Ledger</span>
            <span className="badge badge-sm badge-neutral font-semibold">
              {(totals?.count || 0).toLocaleString()} records
            </span>
          </h3>
        </div>

        {loading && !totals ? (
          <div className="space-y-3 py-8">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-12 bg-base-200/70 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className={`overflow-x-auto rounded-xl border border-base-200 transition-opacity ${loading ? 'opacity-50' : ''}`} aria-busy={loading}>
            <table className="table table-zebra w-full text-xs sm:text-sm">
              <thead className="bg-base-200/60 text-base-content/70">
                <tr>
                  <th className="font-semibold py-3">Receipt / Ref</th>
                  <th className="font-semibold py-3">Patient Name</th>
                  <th className="font-semibold py-3">Destination / Service</th>
                  <th className="font-semibold py-3">Amount Paid</th>
                  <th className="font-semibold py-3">Date Paid</th>
                  <th className="font-semibold py-3">Method</th>
                  <th className="font-semibold py-3">Cashier</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length > 0 ? (
                  transactions.map((txn) => (
                    <tr key={txn.id} className="hover:bg-base-200/40 transition-colors">
                      <td className="py-3 font-mono font-bold text-xs text-primary">
                        {txn.reference}
                      </td>
                      <td className="py-3 font-semibold text-base-content">
                        {txn.patient}
                      </td>
                      <td className="py-3 text-base-content/80 text-xs">
                        {txn.service}
                      </td>
                      <td className="py-3 font-bold text-base-content">
                        {formatCurrency(txn.amount)}
                      </td>
                      <td className="py-3 text-xs text-base-content/70">
                        {txn.rawDate ? formatNigeriaDateTime(txn.rawDate) : '—'}
                      </td>
                      <td className="py-3">
                        <span className="badge badge-sm badge-outline font-medium uppercase text-[10px]">
                          {txn.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 text-xs text-base-content/70">
                        {txn.cashier}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="text-center text-base-content/50 py-12">
                      {failed ? (
                        <>
                          The receipts could not be loaded.{' '}
                          <button type="button" onClick={refresh} className="font-medium text-primary hover:underline">
                            Try again
                          </button>
                        </>
                      ) : (
                        'No transaction records match the specified filters.'
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          currentPage={table.page}
          totalPages={Math.max(1, Math.ceil(table.total / table.pageSize))}
          totalItems={table.total}
          pageSize={table.pageSize}
          onPageChange={table.onPage}
          onPageSizeChange={table.onPageSize}
          pageSizeOptions={RECORD_PAGE_SIZES}
        />
      </div>
    </div>
  );
};

export default TransactionsTab;

import { formatPaymentDestinations } from '@/utils/paymentDestination';
import React, { useState, useMemo } from 'react';
import { DataTable } from '@/components/common';
import OwedCredits from '@/components/cashier/OwedCredits';
import { CashierLayout } from '@/layouts/cashier';
import {
  FaEye,
  FaPrint,
  FaDownload,
  FaCalendarAlt,
  FaFilter,
  FaUndo,
  FaReceipt,
  FaMoneyBillWave,
  FaCheckCircle,
  FaClock,
} from 'react-icons/fa';
import { getReceiptRecords, updateReceipt } from '@/services/api/billingAPI';
import { fullNameOf, personName, receiptSubject } from '@/utils/person';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import toast from 'react-hot-toast';
import KolakLoader from '@/components/common/KolakLoader';
import PeriodEmptyNote from '@/components/common/PeriodEmptyNote';
import { useRecordPage } from '@/hooks/useRecordPage';
import { PERIOD_NAMES } from '@/utils/recordPeriod';

const searchInAddress = () => {
  const params = new URLSearchParams(window.location.search);
  return params.get('search') || params.get('q') || '';
};

const exportToCsv = (filename, headers, rows) => {
  const escapeCsv = (val) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const csvContent = [
    headers.map(escapeCsv).join(','),
    ...rows.map((row) => row.map(escapeCsv).join(',')),
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const naira = (amount) => `₦ ${Number(amount || 0).toLocaleString()}`;

const toRow = (receipt) => {
  const subject = receiptSubject(receipt);
  const { dependantId, patient: guardian } = subject;

  return {
    id: receipt.id,
    receiptId: receipt.id,
    transactionId: receipt.reference || 'N/A',
    name: personName(subject, 'N/A'),
    isForDependant: !!dependantId,
    guardianName: dependantId ? fullNameOf(guardian) || null : null,
    paymentMethod: receipt.paymentMethod || 'N/A',
    paymentDestination: formatPaymentDestinations(receipt),
    paidBy: receipt.paidBy || 'N/A',
    status: receipt.status || 'pending',
    amountNum: Number(receipt.amountPaid || 0),
    amount: naira(receipt.amountPaid),
    dateTime: formatNigeriaDateTime(receipt.paidAt || receipt.createdAt),
    cashierName: fullNameOf(receipt.cashier) || 'N/A',
    bankName: receipt.bankName || 'N/A',
    senderName: receipt.senderName || 'N/A',
  };
};

const ReceiptRecord = () => {
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editStatus, setEditStatus] = useState('');
  const [updating, setUpdating] = useState(false);

  // Filter States
  const [periodFilter, setPeriodFilter] = useState('month'); // 'all' | 'today' | 'week' | 'month' | 'custom'
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'paid' | 'pending' | 'declined' | 'reversed' | 'refunded'
  const [methodFilter, setMethodFilter] = useState('all'); // 'all' | 'cash' | 'transfer' | 'pos' | 'hmo'

  const handleClose = () => {
    setIsModalOpen(false);
    setIsEditing(false);
    setEditStatus('');
  };

  const { records: page, totals, loading, refresh, readAll, table } = useRecordPage(
    getReceiptRecords,
    {
      period: periodFilter,
      customStart: customStartDate,
      customEnd: customEndDate,
      status: statusFilter,
      method: methodFilter,
    },
    searchInAddress()
  );
  const records = useMemo(() => page.map(toRow), [page]);
  const isFirstLoad = loading && !totals && !table.failed;
  const [isExporting, setIsExporting] = useState(false);

  const handleSave = async () => {
    try {
      setUpdating(true);
      await toast.promise(
        updateReceipt(selectedPayment.receiptId, { status: editStatus || selectedPayment.status }),
        {
          loading: 'Updating payment...',
          success: 'Payment updated successfully',
          error: 'Failed to update payment',
        }
      );
      setIsEditing(false);
      setUpdating(false);
      handleClose();
      refresh();
    } catch (err) {
      setUpdating(false);
      console.error('Update payment failed', err);
    }
  };

  const handleResetFilters = () => {
    setPeriodFilter('month');
    setCustomStartDate('');
    setCustomEndDate('');
    setStatusFilter('all');
    setMethodFilter('all');
  };

  const isFilterActive =
    periodFilter !== 'month' ||
    statusFilter !== 'all' ||
    methodFilter !== 'all' ||
    customStartDate ||
    customEndDate;

  const handleExportCSV = async () => {
    if (isExporting) return;
    setIsExporting(true);
    let exported = [];
    try {
      exported = (await readAll()).map(toRow);
    } catch (err) {
      console.error('Export failed:', err);
      toast.error('The export could not be prepared. Please try again.');
      return;
    } finally {
      setIsExporting(false);
    }
    if (exported.length === 0) {
      toast.error('No records to export');
      return;
    }

    const headers = [
      'Receipt ID',
      'Transaction Ref',
      'Patient Name',
      'Patient Type',
      'Guardian Name',
      'Payment Method',
      'Destination',
      'Amount Paid (NGN)',
      'Status',
      'Bank Name',
      'Cashier Name',
      'Date & Time',
    ];

    const rows = exported.map((r) => [
      r.receiptId,
      r.transactionId,
      r.name,
      r.isForDependant ? 'Dependant' : 'Patient',
      r.guardianName || 'N/A',
      r.paymentMethod,
      r.paymentDestination,
      r.amountNum,
      r.status,
      r.bankName,
      r.cashierName,
      r.dateTime,
    ]);

    const dateStr = new Date().toISOString().split('T')[0];
    exportToCsv(`Kolak_Payment_Receipts_${dateStr}.csv`, headers, rows);
    toast.success(`Exported ${exported.length.toLocaleString()} payment receipts!`);
  };

  const getStatusBadgeClass = (status) => {
    switch (String(status).toLowerCase()) {
      case 'paid':
      case 'completed':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'pending':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'declined':
      case 'failed':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'reversed':
      case 'refunded':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const handleViewDetails = (payment) => {
    setSelectedPayment(payment);
    setIsModalOpen(true);
  };

  const generateReceiptHTML = (payment) => {
    return `
    <html>
    <head>
    <title>Receipt - ${payment.transactionId}</title>
    <style>
      body{
        font-family: monospace;
        background:#fff;
        display:flex;
        justify-content:center;
        padding:20px;
      }
      .receipt{
        width:280px;
        border:1px dashed #ccc;
        padding:15px;
      }
      h2{
        text-align:center;
        font-size:16px;
        margin-bottom:10px;
      }
      .row{
        display:flex;
        justify-content:space-between;
        font-size:12px;
        margin:4px 0;
      }
      .label{
        font-weight:bold;
      }
      .divider{
        border-top:1px dashed #999;
        margin:10px 0;
      }
      .footer{
        text-align:center;
        font-size:11px;
        margin-top:10px;
      }
      @media print {
        body{
          padding:0;
        }
      }
    </style>
    </head>
    <body>
    <div class="receipt">
      <h2>KOLAK HOSPITAL</h2>
      <div class="divider"></div>
      <div class="row"><span class="label">Txn:</span> <span>${payment.transactionId}</span></div>
      <div class="row"><span class="label">Patient:</span> <span>${payment.name}</span></div>
      <div class="row"><span class="label">Amount:</span> <span>${payment.amount}</span></div>
      <div class="row"><span class="label">Method:</span> <span>${payment.paymentMethod}</span></div>
      <div class="row"><span class="label">Bank:</span> <span>${payment.bankName}</span></div>
      <div class="row"><span class="label">Paid By:</span> <span>${payment.paidBy}</span></div>
      <div class="row"><span class="label">Cashier:</span> <span>${payment.cashierName}</span></div>
      <div class="row"><span class="label">Date:</span> <span>${payment.dateTime}</span></div>
      <div class="row"><span class="label">Status:</span> <span>${payment.status}</span></div>
      <div class="divider"></div>
      <div class="footer">
        Thank you for your payment
      </div>
    </div>
    </body>
    </html>
    `;
  };

  const handlePrintReceipt = (payment) => {
    const receiptWindow = window.open('', '_blank');
    receiptWindow.document.write(generateReceiptHTML(payment));
    receiptWindow.document.close();
    receiptWindow.focus();
    setTimeout(() => {
      receiptWindow.print();
    }, 500);
  };

  const columns = useMemo(
    () => [
      {
        key: 'transactionId',
        title: 'Transaction / ID',
        sortable: true,
        className: 'font-mono text-xs font-semibold text-primary',
      },
      {
        key: 'name',
        title: 'Patient Name',
        sortable: true,
        className: 'text-base-content font-medium',
        render: (value, row) => (
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-base-content">{value}</span>
              {row.isForDependant && (
                <span className="badge badge-xs badge-outline badge-primary">Dependant</span>
              )}
            </div>
            {row.isForDependant && row.guardianName && (
              <span className="text-xs text-base-content/50 block">Guardian: {row.guardianName}</span>
            )}
          </div>
        ),
      },
      {
        key: 'paymentMethod',
        title: 'Method',
        sortable: true,
        className: 'capitalize text-sm font-medium',
        render: (value) => (
          <span className="badge badge-sm badge-ghost font-medium uppercase tracking-wide text-xs">
            {value}
          </span>
        ),
      },
      {
        key: 'amount',
        title: 'Amount Paid',
        sortable: true,
        className: 'text-base-content font-black text-sm',
      },
      {
        key: 'paymentDestination',
        title: 'Destination',
        sortable: true,
        className: 'capitalize text-base-content/70 text-xs',
        render: (value) => <span className="block w-52 whitespace-normal">{value}</span>,
      },
      {
        key: 'dateTime',
        title: 'Date & Time',
        sortable: true,
        className: 'text-base-content/70 text-xs sm:text-sm',
      },
      {
        key: 'cashierName',
        title: 'Cashier',
        sortable: true,
        className: 'text-base-content/70 text-xs',
      },
      {
        key: 'status',
        title: 'Status',
        sortable: true,
        render: (value) => (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeClass(
              value
            )}`}
          >
            {String(value).toLowerCase() === 'paid' ? (
              <FaCheckCircle className="w-2.5 h-2.5" />
            ) : (
              <FaClock className="w-2.5 h-2.5" />
            )}
            <span className="capitalize">{value}</span>
          </span>
        ),
      },
      {
        key: 'actions',
        title: 'Actions',
        className: 'text-base-content/70',
        render: (value, row) => (
          <div className="flex items-center space-x-1">
            <button
              onClick={() => handleViewDetails(row)}
              className="btn btn-ghost btn-xs text-primary"
              title="View Details"
            >
              <FaEye className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => handlePrintReceipt(row)}
              className="btn btn-ghost btn-xs text-base-content/70"
              title="Print Receipt"
            >
              <FaPrint className="w-3.5 h-3.5" />
            </button>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <CashierLayout>
      {isFirstLoad && <KolakLoader fullscreen />}

      <div className="p-3 sm:p-6 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-base-content tracking-tight">
              Payment Receipts
            </h1>
            <p className="text-sm text-base-content/70 mt-1">
              Verify cashier transactions, audit payment receipts, and download financial reports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <OwedCredits />
            <button
              onClick={handleExportCSV}
              disabled={isExporting}
              className="btn btn-outline btn-primary gap-2 shadow-sm"
              title="Export receipts to CSV"
            >
              <FaDownload className="w-4 h-4" />
              <span>{isExporting ? 'Preparing...' : 'Export CSV'}</span>
            </button>
            <button
              onClick={refresh}
              className="btn btn-ghost btn-square"
              title="Refresh Data"
            >
              <FaUndo className="w-4 h-4 text-base-content/70" />
            </button>
          </div>
        </div>

        {/* KPI Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-base-100 rounded-2xl p-4 sm:p-5 border border-base-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-base-content/60">
                Total Receipts
              </p>
              <h3 className="text-2xl font-black text-base-content mt-1">
                {(totals?.count || 0).toLocaleString()}
              </h3>
              <p className="text-xs text-base-content/60 mt-0.5">{PERIOD_NAMES[periodFilter]}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <FaReceipt className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-base-100 rounded-2xl p-4 sm:p-5 border border-base-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-base-content/60">
                Today's Receipts
              </p>
              <h3 className="text-2xl font-black text-emerald-600 mt-1">
                {(totals?.today || 0).toLocaleString()}
              </h3>
              <p className="text-xs text-base-content/60 mt-0.5">Receipts issued today</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <FaCheckCircle className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-base-100 rounded-2xl p-4 sm:p-5 border border-base-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-base-content/60">
                Paid Receipts
              </p>
              <h3 className="text-2xl font-black text-success mt-1">
                {(totals?.paid || 0).toLocaleString()}
              </h3>
              <p className="text-xs text-base-content/60 mt-0.5">{naira(totals?.collected)} collected</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-success/10 text-success flex items-center justify-center">
              <FaCheckCircle className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-base-100 rounded-2xl p-4 sm:p-5 border border-base-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-base-content/60">
                Pending / Other
              </p>
              <h3 className="text-2xl font-black text-amber-600 mt-1">
                {(totals?.pending || 0).toLocaleString()}
              </h3>
              <p className="text-xs text-base-content/60 mt-0.5">Requires audit</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <FaClock className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Filter Toolbar Card */}
        <div className="bg-base-100 rounded-2xl p-4 border border-base-200 shadow-sm space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Period Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-base-content/60 uppercase tracking-wider mr-1 flex items-center gap-1">
                <FaCalendarAlt className="w-3 h-3 text-primary" /> Period:
              </span>
              {[
                { id: 'all', label: 'All Time' },
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'custom', label: 'Custom Range' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriodFilter(p.id)}
                  className={`btn btn-xs rounded-full px-3 transition-all ${
                    periodFilter === p.id
                      ? 'btn-primary font-bold shadow-sm'
                      : 'btn-ghost text-base-content/70 hover:bg-base-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Dropdown Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Status Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-base-content/60 uppercase tracking-wider flex items-center gap-1">
                  <FaFilter className="w-3 h-3 text-primary" /> Status:
                </span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="select select-bordered select-xs rounded-lg text-xs capitalize"
                >
                  <option value="all">All Status</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="declined">Declined</option>
                  <option value="reversed">Reversed</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>

              {/* Method Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-base-content/60 uppercase tracking-wider">
                  Method:
                </span>
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value)}
                  className="select select-bordered select-xs rounded-lg text-xs capitalize"
                >
                  <option value="all">All Methods</option>
                  <option value="cash">Cash</option>
                  <option value="transfer">Bank Transfer</option>
                  <option value="pos">POS Terminal</option>
                  <option value="hmo">HMO Insurance</option>
                </select>
              </div>

              {isFilterActive && (
                <button
                  onClick={handleResetFilters}
                  className="btn btn-ghost btn-xs text-error gap-1"
                  title="Reset all filters"
                >
                  <FaUndo className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Custom Date Pickers */}
          {periodFilter === 'custom' && (
            <div className="pt-3 border-t border-base-200 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-base-content/70">From:</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="input input-bordered input-xs rounded-lg text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-base-content/70">To:</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="input input-bordered input-xs rounded-lg text-xs"
                />
              </div>
              {(customStartDate || customEndDate) && (
                <button
                  onClick={() => {
                    setCustomStartDate('');
                    setCustomEndDate('');
                  }}
                  className="btn btn-ghost btn-xs text-xs"
                >
                  Clear Dates
                </button>
              )}
            </div>
          )}

          {/* Record Count Badge */}
          <div className="pt-2 border-t border-base-200/60 flex items-center justify-between text-xs text-base-content/60">
            <span>
              Found <strong className="text-primary font-bold">{(totals?.count || 0).toLocaleString()}</strong>{' '}
              payment receipts
            </span>
            {isFilterActive && (
              <span className="badge badge-sm badge-ghost text-xs">Filtered view</span>
            )}
          </div>
        </div>

        {/* Data Table Card */}
        <div className="card bg-base-100 shadow-xl border border-base-200 w-full min-w-0">
          <div className="card-body p-2 sm:p-5 min-w-0">
            {isFirstLoad ? (
              <div className="py-20 flex justify-center items-center">
                <KolakLoader size="lg" />
              </div>
            ) : (
              <DataTable
                data={records}
                server={table}
                emptyNote={
                  periodFilter !== 'all' && (
                    <PeriodEmptyNote period={periodFilter} onAllTime={() => setPeriodFilter('all')} />
                  )
                }
                columns={columns}
                searchable={true}
                sortable={true}
                paginated={true}
                showEntries={true}
                searchPlaceholder="Search by patient, reference, hospital ID, amount or cashier..."
              />
            )}
          </div>
        </div>
      </div>

      {/* Payment Details Modal */}
      {isModalOpen && selectedPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div className="w-full max-w-lg mx-auto shadow-2xl card bg-base-100 max-h-[90vh] flex flex-col overflow-hidden rounded-2xl">
            <div className="p-5 card-body overflow-y-auto space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-base-200">
                <div>
                  <h2 className="text-xl font-black text-base-content">
                    Payment Details
                  </h2>
                  <p className="text-xs text-base-content/60 font-mono">
                    Ref: {selectedPayment.transactionId}
                  </p>
                </div>
                <button
                  onClick={handleClose}
                  className="btn btn-ghost btn-sm btn-circle"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 bg-base-200/50 p-4 rounded-xl text-sm">
                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Patient:</span>
                  <div className="text-right">
                    <span className="font-bold text-base-content">{selectedPayment.name}</span>
                    {selectedPayment.isForDependant && (
                      <span className="badge badge-xs badge-outline badge-primary ml-1.5">
                        Dependant
                      </span>
                    )}
                    {selectedPayment.isForDependant && selectedPayment.guardianName && (
                      <p className="text-xs text-base-content/50">
                        Guardian: {selectedPayment.guardianName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Amount:</span>
                  <span className="text-lg font-black text-primary">{selectedPayment.amount}</span>
                </div>

                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Payment Method:</span>
                  <span className="font-semibold uppercase tracking-wide text-xs badge badge-ghost">
                    {selectedPayment.paymentMethod}
                  </span>
                </div>

                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Payment Destination:</span>
                  <span className="font-semibold capitalize text-base-content">
                    {selectedPayment.paymentDestination}
                  </span>
                </div>

                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Bank Name:</span>
                  <span className="font-semibold text-base-content">{selectedPayment.bankName}</span>
                </div>

                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Sender:</span>
                  <span className="font-semibold text-base-content">{selectedPayment.senderName}</span>
                </div>

                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Paid By:</span>
                  <span className="font-semibold text-base-content">{selectedPayment.paidBy}</span>
                </div>

                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Cashier:</span>
                  <span className="font-semibold text-base-content">{selectedPayment.cashierName}</span>
                </div>

                <div className="flex justify-between border-b border-base-200 pb-2">
                  <span className="text-base-content/60 font-medium">Date & Time:</span>
                  <span className="font-semibold text-base-content">{selectedPayment.dateTime}</span>
                </div>

                <div className="flex justify-between items-center pt-1">
                  <span className="text-base-content/60 font-medium">Status:</span>
                  {isEditing ? (
                    <select
                      value={editStatus || selectedPayment.status || ''}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="select select-bordered select-xs"
                    >
                      <option value="pending">Pending</option>
                      <option value="paid">Paid</option>
                      <option value="declined">Declined</option>
                      <option value="reversed">Reversed</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeClass(
                        selectedPayment.status
                      )}`}
                    >
                      <span className="capitalize">{selectedPayment.status}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex gap-3 pt-3 border-t border-base-200">
                <button
                  onClick={() => handlePrintReceipt(selectedPayment)}
                  className="btn btn-primary flex-1 gap-2"
                >
                  <FaPrint className="w-4 h-4" />
                  Print Receipt
                </button>

                {selectedPayment.status !== 'paid' && !isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditStatus(selectedPayment.status || 'pending');
                      setIsEditing(true);
                    }}
                    className="btn btn-outline btn-warning"
                  >
                    Edit Status
                  </button>
                )}

                {selectedPayment.status !== 'paid' && isEditing && (
                  <button
                    type="button"
                    onClick={handleSave}
                    className="btn btn-success text-white"
                    disabled={updating}
                  >
                    {updating ? 'Saving...' : 'Save'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClose}
                  className="btn btn-outline"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </CashierLayout>
  );
};

export default ReceiptRecord;

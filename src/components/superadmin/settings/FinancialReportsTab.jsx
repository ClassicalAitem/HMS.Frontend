import { todayText } from '@/utils/serverClock';
import React, { useEffect, useState, useMemo } from 'react';
import { personName, receiptSubject } from '@/utils/person';
import {
  FaFileAlt,
  FaChartBar,
  FaDownload,
  FaMoneyBillWave,
  FaCreditCard,
  FaCalendarAlt,
  FaHandHoldingUsd,
  FaCheckCircle,
  FaChartPie,
  FaSyncAlt,
} from 'react-icons/fa';
import toast from 'react-hot-toast';
import { getBillingSummary, getReceiptRecords, getReceiptSummary } from '@/services/api/billingAPI';
import { exportRowsToCsv } from '@/pages/superadmin/reports/reportUtils';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { showErrorToast } from '@/utils/errorHandler';
import { todayAndMonth } from '@/utils/recordPeriod';

const TIMEFRAME_DAYS = { today: 1, 'last-7-days': 7, 'last-30-days': 30, 'last-90-days': 90 };

const sinceTimeframe = (timeframe) => {
  const days = TIMEFRAME_DAYS[timeframe];
  return days ? { from: new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString() } : {};
};

const FinancialReportsTab = () => {
  const [income, setIncome] = useState(null);
  const [billed, setBilled] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timeframe, setTimeframe] = useState('all');
  const [isExporting, setIsExporting] = useState(false);

  // Only the totals are asked for; the receipts themselves are read when exporting
  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      try {
        const [incomeRes, billedRes] = await Promise.all([
          getReceiptSummary({ ...sinceTimeframe(timeframe), ...todayAndMonth() }),
          getBillingSummary(),
        ]);
        if (!isCurrent) return;
        setIncome(incomeRes?.data?.data || null);
        setBilled(billedRes?.data?.data || null);
      } catch (error) {
        if (!isCurrent) return;
        setIncome(null);
        showErrorToast(error, 'Failed to load financial records');
      } finally {
        if (isCurrent) setLoading(false);
      }
    };
    load();
    return () => {
      isCurrent = false;
    };
  }, [timeframe]);

  const metrics = useMemo(() => {
    const totalBilled = billed?.billed || 0;
    const totalOutstanding = billed?.outstanding || 0;
    const byMethod = income?.methods || {};
    const { cash = 0, pos = 0, transfer = 0, hmo = 0 } = byMethod;
    const totalCollected = income?.amount || 0;

    return {
      totalCollected,
      totalBilled,
      totalOutstanding,
      collectionRate:
        totalBilled > 0
          ? Math.min(100, Math.round(((totalBilled - totalOutstanding) / totalBilled) * 100))
          : 100,
      methods: { Cash: cash, POS: pos, Transfer: transfer, HMO: hmo, Other: totalCollected - cash - pos - transfer - hmo },
      categoriesMap: billed?.departments || {},
    };
  }, [income, billed]);

  const handleExportReport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    let receipts = [];
    try {
      const response = await getReceiptRecords({ ...sinceTimeframe(timeframe), limit: 'all' });
      receipts = response?.data?.data?.records || [];
    } catch (error) {
      showErrorToast(error, 'The export could not be prepared. Please try again.');
      return;
    } finally {
      setIsExporting(false);
    }
    if (!receipts.length) {
      toast.error('No transaction data to export.');
      return;
    }

    const columns = [
      { key: 'receiptNumber', label: 'Receipt ID' },
      { key: 'patientName', label: 'Patient Name' },
      { key: 'amountPaid', label: 'Amount (₦)' },
      { key: 'paymentMethod', label: 'Payment Method' },
      { key: 'paidAt', label: 'Date Paid' },
      { key: 'cashier', label: 'Cashier / Officer' },
    ];

    const rows = receipts.map((r, i) => ({
      receiptNumber: r.receiptNumber || r.id || `RCPT-${i + 1}`,
      patientName: personName(receiptSubject(r), 'Medical Patient'),
      amountPaid: r.amountPaid,
      paymentMethod: r.paymentMethod || 'Cash',
      paidAt: (r.paidAt || r.createdAt) ? formatNigeriaDate(r.paidAt || r.createdAt) : '—',
      cashier: r.cashierName || r.attendedBy || 'Cashier Desk',
    }));

    exportRowsToCsv(rows, columns, `revenue_report_${timeframe}_${todayText()}.csv`);
    toast.success('Financial revenue report exported successfully!');
  };

  if (loading) {
    return (
      <div className="bg-base-100 rounded-2xl border border-base-200 p-8 flex flex-col items-center justify-center min-h-[350px]">
        <span className="loading loading-spinner loading-lg text-primary mb-3"></span>
        <p className="text-sm font-medium text-base-content/60">Compiling financial analytics & ledger records...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Timeframe Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-base-100 rounded-2xl border border-base-200 p-5 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-base-content flex items-center gap-2">
            <FaChartBar className="text-primary" /> Financial Reports & Revenue Analytics
          </h2>
          <p className="text-xs text-base-content/60 mt-0.5">
            Real-time revenue reconciliation from cashier receipts, bills, and HMO claims
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-base-200/70 p-1 rounded-xl border border-base-300/60 text-xs font-semibold">
            {['all', 'today', 'last-7-days', 'last-30-days', 'last-90-days'].map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-lg capitalize transition-all ${
                  timeframe === tf
                    ? 'bg-primary text-primary-content shadow-sm'
                    : 'text-base-content/70 hover:text-base-content hover:bg-base-100'
                }`}
              >
                {tf.replace(/-/g, ' ')}
              </button>
            ))}
          </div>

          <button
            onClick={handleExportReport}
            disabled={isExporting}
            className="btn btn-primary btn-sm rounded-xl px-4 shadow-sm shadow-primary/20"
          >
            <FaDownload className="w-3.5 h-3.5 mr-1.5" />
            {isExporting ? 'Preparing...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-base-100 border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider block mb-0.5">
              Collected Collections
            </span>
            <span className="text-2xl font-black text-primary">
              ₦{metrics.totalCollected.toLocaleString()}
            </span>
            <span className="text-[11px] text-base-content/50 block mt-1">
              {(income?.count || 0).toLocaleString()} verified receipts
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-xl font-bold">
            <FaMoneyBillWave />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-base-100 border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider block mb-0.5">
              Gross Invoiced Total
            </span>
            <span className="text-2xl font-black text-base-content">
              ₦{metrics.totalBilled.toLocaleString()}
            </span>
            <span className="text-[11px] text-base-content/50 block mt-1">
              {(billed?.count || 0).toLocaleString()} total hospital bills
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-secondary/10 text-secondary flex items-center justify-center text-xl font-bold">
            <FaCreditCard />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-base-100 border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider block mb-0.5">
              Outstanding Receivables
            </span>
            <span className="text-2xl font-black text-error">
              ₦{metrics.totalOutstanding.toLocaleString()}
            </span>
            <span className="text-[11px] text-error/70 block mt-1">Pending patient balances</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-error/10 text-error flex items-center justify-center text-xl font-bold">
            <FaHandHoldingUsd />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-base-100 border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider block mb-0.5">
              Clearance / Collection Rate
            </span>
            <span className="text-2xl font-black text-success">
              {metrics.collectionRate}%
            </span>
            <span className="text-[11px] text-success/70 block mt-1">Billed amounts realized</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-success/10 text-success flex items-center justify-center text-xl font-bold">
            <FaCheckCircle />
          </div>
        </div>
      </div>

      {/* Revenue Breakdown Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payment Channels */}
        <div className="bg-base-100 rounded-2xl border border-base-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-base-200 pb-3">
            <h3 className="font-bold text-base text-base-content flex items-center gap-2">
              <FaCreditCard className="text-primary w-4 h-4" /> Collections by Payment Method
            </h3>
            <span className="text-xs text-base-content/50 font-mono">Real-time breakdown</span>
          </div>

          <div className="space-y-3.5 pt-2">
            {Object.entries(metrics.methods).map(([method, amount]) => {
              const pct =
                metrics.totalCollected > 0
                  ? Math.round((amount / metrics.totalCollected) * 100)
                  : 0;
              return (
                <div key={method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-base-content">{method}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-base-content">
                        ₦{amount.toLocaleString()}
                      </span>
                      <span className="badge badge-sm badge-ghost text-[10px]">{pct}%</span>
                    </div>
                  </div>
                  <progress
                    className="progress progress-primary w-full h-2 rounded-full"
                    value={pct}
                    max="100"
                  ></progress>
                </div>
              );
            })}
          </div>
        </div>

        {/* Clinical Service Breakdown */}
        <div className="bg-base-100 rounded-2xl border border-base-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-base-200 pb-3">
            <h3 className="font-bold text-base text-base-content flex items-center gap-2">
              <FaChartPie className="text-secondary w-4 h-4" /> Invoiced Volume by Department
            </h3>
            <span className="text-xs text-base-content/50 font-mono">Service charges</span>
          </div>

          <div className="space-y-3.5 pt-2">
            {Object.entries(metrics.categoriesMap).map(([category, amount]) => {
              const pct =
                metrics.totalBilled > 0
                  ? Math.round((amount / metrics.totalBilled) * 100)
                  : 0;
              return (
                <div key={category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-base-content">{category}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-base-content">
                        ₦{amount.toLocaleString()}
                      </span>
                      <span className="badge badge-sm badge-ghost text-[10px]">{pct}%</span>
                    </div>
                  </div>
                  <progress
                    className="progress progress-secondary w-full h-2 rounded-full"
                    value={pct}
                    max="100"
                  ></progress>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FinancialReportsTab;

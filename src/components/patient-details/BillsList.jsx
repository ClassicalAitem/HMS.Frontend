import React, { useState } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import { getDiscountDisplay } from '@/utils/discountUtils';
import { cashierName, formatNaira, receiptDate } from '@/utils/patientBills';
import { StatusPill } from './Section';

const TONES = { Paid: 'good', Covered: 'good', 'Partly paid': 'waiting', Outstanding: 'bad' };

export const BillTotals = ({ totals, loading }) => (
  <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
    {[
      { label: 'Total billed', value: totals.billed },
      { label: 'Paid', value: totals.paid },
      { label: 'Outstanding', value: totals.outstanding, isBad: totals.outstanding > 0 },
    ].map(({ label, value, isBad }) => (
      <div key={label} className="flex items-baseline justify-between gap-3 rounded-xl bg-base-200 px-4 py-3 sm:block">
        <dt className="text-sm text-base-content/70">{label}</dt>
        <dd className={`text-xl font-semibold tabular-nums ${isBad ? 'text-error' : 'text-base-content'}`}>
          {loading ? <span className="skeleton block h-7 w-24" /> : formatNaira(value)}
        </dd>
      </div>
    ))}
  </dl>
);

const BillBreakdown = ({ summary, onDiscount }) => (
  <div className="space-y-4 rounded-xl bg-base-200 p-4 text-sm">
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="text-left text-base-content/60">
            <th className="pb-2 font-medium">Item</th>
            <th className="pb-2 pl-4 text-right font-medium">Price</th>
            <th className="pb-2 pl-4 text-right font-medium">Qty</th>
            <th className="pb-2 pl-4 text-right font-medium">Total</th>
            <th className="pb-2 pl-4 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {summary.items.length === 0 && (
            <tr><td colSpan={5} className="py-2 text-base-content/60">No items were recorded on this bill.</td></tr>
          )}
          {summary.items.map((item, index) => (
            <tr key={index} className="border-t border-base-300">
              <td className="min-w-40 py-2">{item.name}</td>
              <td className="whitespace-nowrap py-2 pl-4 text-right tabular-nums">{formatNaira(item.price)}</td>
              <td className="py-2 pl-4 text-right tabular-nums">{item.quantity}</td>
              <td className="whitespace-nowrap py-2 pl-4 text-right font-medium tabular-nums">{formatNaira(item.total)}</td>
              <td className="py-2 pl-4"><StatusPill tone={TONES[item.status]}>{item.status}</StatusPill></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div className="border-t border-base-300 pt-3">
      <p className="mb-1 text-base-content/60">Payments</p>
      {summary.receipts.length === 0 ? (
        <p>No payment recorded.</p>
      ) : (
        <ul className="space-y-1">
          {summary.receipts.map((receipt, index) => (
            <li key={receipt.id || receipt._id || index}>
              <span className="font-medium">{formatNaira(receipt.amountPaid)}</span>
              {`, ${String(receipt.status || 'recorded').replace(/_/g, ' ')}, cashier: ${cashierName(receipt)}`}
              {receiptDate(receipt) && `, ${formatNigeriaDateTime(receiptDate(receipt))}`}
            </li>
          ))}
        </ul>
      )}
    </div>

    {(summary.raisedBy || summary.discount > 0 || onDiscount) && (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-3">
        <div>
          {summary.raisedBy && <p>Raised by {summary.raisedBy}</p>}
          {summary.discount > 0 && <p className="font-medium">{getDiscountDisplay(summary.bill)?.badgeText}</p>}
        </div>
        {onDiscount && (
          <button type="button" onClick={() => onDiscount(summary.bill)} className="btn btn-outline btn-sm rounded-xl">
            {summary.discount > 0 ? 'Edit discount' : 'Add discount'}
          </button>
        )}
      </div>
    )}
  </div>
);

/** Bills as rows that open to show their items and payments. */
const BillsList = ({ bills, onDiscount }) => {
  const [openId, setOpenId] = useState(null);
  return (
    <ul className="divide-y divide-base-300">
      {bills.map((summary, index) => {
        const key = summary.id || `bill-${index}`;
        const isOpen = openId === key;
        return (
          <li key={key}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : key)}
              className="flex w-full items-center gap-3 rounded-xl py-3 text-left transition-colors hover:bg-base-200 sm:px-2"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-base-content">{summary.title}</span>
                  <span className="block text-sm text-base-content/60">
                    {summary.date ? formatNigeriaDateTime(summary.date) : 'No date'}
                  </span>
                </span>
                <span className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                  <StatusPill tone={TONES[summary.status]}>{summary.status}</StatusPill>
                  <span className="text-right tabular-nums sm:w-32">
                    <span className="block font-semibold text-base-content">{formatNaira(summary.total)}</span>
                    {summary.status === 'Partly paid' && (
                      <span className="block text-sm text-base-content/60">{formatNaira(summary.outstanding)} left</span>
                    )}
                  </span>
                </span>
              </span>
              <FiChevronDown className={`h-4 w-4 shrink-0 text-base-content/60 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && <div className="pb-4"><BillBreakdown summary={summary} onDiscount={onDiscount} /></div>}
          </li>
        );
      })}
    </ul>
  );
};

export default BillsList;

import React from 'react';
import { Link } from 'react-router-dom';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import GiveBackCredit from './GiveBackCredit';

const naira = (value) => `₦${Number(value || 0).toLocaleString()}`;

/** Money owed to patients, or already given back. The button only shows for whoever hands the cash back. */
const OwedList = ({ credits, emptyText, patientPath, canGiveBack = false, onDone }) => {
  if (!credits.length) {
    return <p className="py-10 text-center text-sm text-base-content/60">{emptyText}</p>;
  }
  return (
    <ul className="divide-y divide-base-300">
      {credits.map((credit) => (
        <li key={credit.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Link
              to={`${patientPath}/${credit.patientId}`}
              className="font-semibold capitalize text-base-content hover:underline"
            >
              {credit.patientName}
            </Link>
            <p className="text-sm text-base-content/80">{credit.reason}</p>
            <p className="text-xs text-base-content/60">
              {[credit.hospitalId, formatNigeriaDateTime(credit.createdAt), credit.createdByName && `by ${credit.createdByName}`]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 sm:justify-end">
            <span className="font-semibold">{naira(credit.canGiveBack || Math.abs(credit.amount))}</span>
            {canGiveBack && <GiveBackCredit credit={credit} onDone={onDone} />}
          </div>
        </li>
      ))}
    </ul>
  );
};

export default OwedList;

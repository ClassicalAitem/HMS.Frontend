import React from 'react';
import { PERIOD_NAMES } from '@/utils/recordPeriod';

/** Says which dates were looked in, so an older record does not seem to be missing. */
const PeriodEmptyNote = ({ period, onAllTime }) => (
  <p className="text-base-content/70 mb-1">
    Nothing found for {PERIOD_NAMES[period]}.{' '}
    <button type="button" onClick={onAllTime} className="font-medium text-primary hover:underline">
      Look in All Time
    </button>
  </p>
);

export default PeriodEmptyNote;

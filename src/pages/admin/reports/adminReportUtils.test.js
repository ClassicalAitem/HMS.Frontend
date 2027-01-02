import test from 'node:test';
import assert from 'node:assert/strict';
import { todayText } from '../../../utils/serverClock.js';
import { getDateRangeFromSelection } from './adminReportUtils.js';

test('today is today, not yesterday', () => {
  assert.deepEqual(getDateRangeFromSelection('today'), { startDate: todayText(), endDate: todayText() });
});

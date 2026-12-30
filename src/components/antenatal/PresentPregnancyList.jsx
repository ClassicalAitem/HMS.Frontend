import React from 'react';
import { dateOrText, staffName } from '@/utils/antenatalRecord';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { PREGNANCY_FIELDS, pregnancyEntriesOf } from '@/utils/presentPregnancy';

const NEEDS_ATTENTION = /^\s*(yes|pos|\+)/i;
// Feeling the baby move is a good sign, not a problem
const isProblem = (name, value) => name !== 'FMF' && NEEDS_ATTENTION.test(value);

/** The history of present pregnancy taken at each visit, newest first, with the newest one open. */
const PresentPregnancyList = ({ record }) => {
  const entries = pregnancyEntriesOf(record);
  if (!entries.length) {
    return <p className="py-3 text-center text-sm text-base-content/60">No history of present pregnancy recorded</p>;
  }
  return (
    <div className="space-y-3">
      {entries.map((entry, index) => (
        <details key={entry.itemId || index} open={index === 0} className="collapse collapse-arrow rounded-lg border border-base-200">
          <summary className="collapse-title min-h-0 bg-base-200/40 py-3 text-sm">
            <span className="font-semibold">{entry.Date ? formatNigeriaDate(entry.Date) : 'No date'}</span>
            {entry.addedByName && (
              <span className="block text-xs text-base-content/70">
                Taken by {staffName(entry.addedByName, entry.addedByRole)}
              </span>
            )}
          </summary>
          <div className="collapse-content">
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-x-4 gap-y-3 pt-3 text-sm">
            {PREGNANCY_FIELDS.map(({ saved, label, type }) => {
              const value = type === 'date' ? dateOrText(entry[saved]) : entry[saved];
              return (
                <div key={saved} className="min-w-0">
                  <dt className="text-xs text-base-content/70">{label}</dt>
                  <dd
                    className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${
                      !value ? 'text-base-content/50' : isProblem(saved, value) ? 'font-bold text-error' : 'font-medium'
                    }`}
                  >
                    {value || 'Not recorded'}
                  </dd>
                </div>
              );
            })}
          </dl>
          </div>
        </details>
      ))}
    </div>
  );
};

export default PresentPregnancyList;

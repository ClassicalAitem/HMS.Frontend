import React from 'react';
import LockedNote from '@/components/antenatal/LockedNote';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { PREGNANCY_FIELDS, newPregnancyEntry } from '@/utils/presentPregnancy';

/**
 * The history of present pregnancy on the antenatal form, one dated entry for each visit.
 * `onChange` is given a function that turns the current entries into the new ones.
 */
const PresentPregnancyFields = ({ entries, onChange, staffName }) => {
  const update = (index, field, value) =>
    onChange((current) => current.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  // A saved entry keeps the person who added it; a new one belongs to whoever is typing
  const takenBy = (entry) => (entry.itemId ? entry.addedByName : staffName) || '';
  const remove = (index) => onChange((current) => current.filter((_, i) => i !== index));

  return (
    <div className="space-y-4">
      {entries.map((entry, index) => (
        <details key={entry.itemId || `new-${index}`} open={!entry.locked} className="collapse collapse-arrow rounded-lg border border-base-200">
          <summary className="collapse-title min-h-0 bg-base-200/40 py-3 text-sm font-semibold">
            History of Present Pregnancy #{index + 1}
            <span className="block text-xs font-normal text-base-content/70">
              {[entry.date && formatNigeriaDate(entry.date), takenBy(entry) && `Taken by ${takenBy(entry)}`].filter(Boolean).join(' • ')}
            </span>
          </summary>
          <div className="collapse-content">
            <div className="flex justify-end pt-3">
              {entry.locked ? <LockedNote addedByName={entry.addedByName} /> : (
                <button type="button" className="btn btn-ghost btn-xs text-error" onClick={() => remove(index)}>
                  Remove
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {[{ field: 'date', label: 'Date', type: 'date' }, ...PREGNANCY_FIELDS].map(
                ({ field, label, type = 'text', placeholder }) => (
                  <label key={field} className="block">
                    <span className="label"><span className="label-text">{label}</span></span>
                    <input
                      type={type}
                      className="input input-bordered w-full"
                      placeholder={placeholder}
                      value={entry[field] || ''}
                      onChange={(event) => update(index, field, event.target.value)}
                      disabled={entry.locked}
                    />
                  </label>
                )
              )}
              <label className="block">
                <span className="label"><span className="label-text">Taken By</span></span>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  value={takenBy(entry) || 'Not recorded'}
                  disabled
                />
              </label>
            </div>
          </div>
        </details>
      ))}
      <button
        type="button"
        className="btn btn-sm btn-outline w-full sm:w-auto"
        onClick={() => onChange((current) => [...current, newPregnancyEntry(current)])}
      >
        + Add History of Present Pregnancy
      </button>
    </div>
  );
};

export default PresentPregnancyFields;

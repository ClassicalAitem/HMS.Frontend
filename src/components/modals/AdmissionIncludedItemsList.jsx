import React from 'react';

const currency = (amount) => `₦${Number(amount || 0).toLocaleString()}`;

const formatDuration = (duration) => {
  const fraction = String(duration || '').match(/^(\d+)\/(7|52|12)$/);
  if (fraction) {
    const unit = { 7: 'day', 52: 'week', 12: 'month' }[fraction[2]];
    const amount = Number(fraction[1]);
    return `${amount} ${unit}${amount === 1 ? '' : 's'}`;
  }

  const year = String(duration || '').match(/^(\d+)yr$/);
  if (year) {
    const amount = Number(year[1]);
    return `${amount} year${amount === 1 ? '' : 's'}`;
  }

  return duration || '—';
};

const AdmissionIncludedItemsList = ({
  items = [],
  additionalItems = [],
  coveredNotes = [],
  showPrices = true,
}) => {
  const includedNames = new Set([
    ...items.map((item) => String(item.name || '').trim().toLowerCase()),
    ...additionalItems.map((item) => String(item.name || '').trim().toLowerCase()),
  ]);
  const notes = coveredNotes.filter(
    (note) => !includedNames.has(String(note || '').trim().toLowerCase())
  );

  if (!items.length && !additionalItems.length && !notes.length) return null;

  return (
    <div className="mt-3 space-y-2 border-t border-base-200 pt-3">
      <h6 className="text-xs font-semibold uppercase tracking-wide text-base-content/60">
        Included items and regimens
      </h6>

      {items.map((item, index) => (
        <div
          key={`${item.type}-${item.inventoryId || item.name}-${index}`}
          className="rounded-lg border border-base-200 bg-base-200/30 p-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="font-medium text-base-content">
              {item.name}
              {item.strength ? ` · ${item.strength}` : ''}
            </div>
            {showPrices && item.price != null && (
              <span className="text-xs font-medium text-base-content/70">
                {currency(item.price)} / {item.type === 'medication' ? 'pack' : 'day'}
              </span>
            )}
          </div>

          {item.type === 'medication' ? (
            <div className="mt-1 space-y-1 text-xs text-base-content/70">
              <p>{[item.medicationType, item.form].filter(Boolean).join(' · ') || 'Medication'}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {item.dosageAmount != null && item.dosageUnit && (
                  <span>Dose: {item.dosageAmount} {item.dosageUnit}</span>
                )}
                {item.frequency && <span>Frequency: {item.frequency}</span>}
                {item.duration && <span>Duration: {formatDuration(item.duration)}</span>}
              </div>
              {item.instructions && <p>Instructions: {item.instructions}</p>}
            </div>
          ) : (
            <p className="mt-1 text-xs text-base-content/60">
              {item.type === 'ward' ? 'Ward' : 'Nursing care'} component · per day
            </p>
          )}
        </div>
      ))}

      {additionalItems.map((item, index) => (
        <div
          key={`additional-${item.name}-${index}`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-base-200 bg-base-200/30 p-3"
        >
          <span className="text-sm font-medium">{item.name}</span>
          {showPrices && item.price != null && (
            <span className="text-xs font-medium text-base-content/70">
              {currency(item.price)} / day
            </span>
          )}
        </div>
      ))}

      {notes.length > 0 && (
        <div className="rounded-lg bg-base-200/30 p-3">
          <p className="text-xs font-medium text-base-content/70">Other included notes</p>
          <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-base-content/60">
            {notes.map((note, index) => <li key={`${note}-${index}`}>{note}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
};

export default AdmissionIncludedItemsList;

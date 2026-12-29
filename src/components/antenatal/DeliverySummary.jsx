import React from 'react';
import { formatNigeriaDate, formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import { isPostnatalWindowActive, POSTNATAL_VALIDITY_MS } from '@/utils/postnatalWindow';

const roleName = (role) => String(role || '').replace(/-/g, ' ');
const babyText = ({ sex, weight }) =>
  [sex, weight && (/[a-z]/i.test(weight) ? weight : `${weight} kg`)].filter(Boolean).join(', ') || 'No sex or weight written';

/** Read only: the birth comes from the baby the surgeon records. */
const DeliverySummary = ({ delivery }) => {
  if (!delivery?.deliveryAt) {
    return (
      <p className="text-sm text-base-content/70">
        No birth recorded yet. It shows here once the surgeon records the baby.
      </p>
    );
  }

  const born = new Date(delivery.deliveryAt);
  const babies = delivery.babies || [];
  const facts = [
    ['Delivered', delivery.timeNotRecorded ? `${formatNigeriaDate(born)} (time not written)` : formatNigeriaDateTime(born)],
    ['Babies', delivery.babyCount],
    ...babies.map((baby, index) => [babies.length > 1 ? `Baby ${index + 1}` : 'Baby', babyText(baby)]),
    ['Procedure', delivery.procedureName],
    ['Outcome', delivery.outcome],
    ['Mother', delivery.maternalOutcome],
    ['Notes', delivery.notes],
    ['Recorded by', delivery.recordedByName && `${delivery.recordedByName} (${roleName(delivery.recordedByRole)})`],
    ['Postnatal period ends', formatNigeriaDateTime(new Date(born.getTime() + POSTNATAL_VALIDITY_MS))],
  ].filter(([, value]) => value);

  return (
    <div className="space-y-3 text-sm">
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-base-content/60">{label}</dt>
            <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      <p className={isPostnatalWindowActive(born) ? 'text-success' : 'text-base-content/70'}>
        {isPostnatalWindowActive(born)
          ? 'Postnatal consultations can be written until the period ends.'
          : 'The 41-day postnatal period has ended.'}
      </p>
    </div>
  );
};

export default DeliverySummary;

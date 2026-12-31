import { findLineMedicines } from './medicineLine.js';

export const normalizePrescriptionAvailability = (availability) => {
  const value = String(availability || '').trim().toLowerCase();
  if (value === 'available') return 'available';
  if (value === 'unavailable' || value === 'out_of_stock') return 'unavailable';
  return null;
};

const getId = (value) => String(value?._id || value?.id || value || '');

export const getPrescriptionAvailabilityForBillingItem = (item, prescriptions = []) => {
  const prescription = prescriptions.find(
    (record) => getId(record) === String(item?.prescriptionId || '')
  );
  const medications = Array.isArray(prescription?.medications) ? prescription.medications : [];
  const medication = item?.medicationId
    ? medications.find((record) => getId(record) === String(item.medicationId))
    : findLineMedicines(item, medications, (record) => {
        const description = String(item?.description || '').trim().toLowerCase();
        const drugName = String(record.drugName || '').trim().toLowerCase();
        return drugName && (description === drugName || description.startsWith(`${drugName} (`));
      }).sort((a, b) => String(b.drugName || '').length - String(a.drugName || '').length)[0];

  const availability = normalizePrescriptionAvailability(item?.availability || medication?.availability);
  const pharmacistVerified = Boolean(
    item?.pharmacistVerified ?? item?.isPharmacistVerified ?? prescription?.pharmacistId
  );

  return { availability, pharmacistVerified };
};

/** The same bill line after its prescription changed: what was worked out before must not win. */
export const refreshBillingItemAvailability = (item, prescriptions = []) => {
  if (!prescriptions.some((record) => getId(record) === String(item?.prescriptionId || ''))) return item;
  const { availability, pharmacistVerified: _old, isPharmacistVerified: _older, ...rest } = item;
  const fresh = getPrescriptionAvailabilityForBillingItem(rest, prescriptions);
  return { ...item, ...fresh, availability: fresh.availability ?? availability };
};

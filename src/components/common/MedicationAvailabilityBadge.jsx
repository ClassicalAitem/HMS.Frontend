import React from 'react';

const MedicationAvailabilityBadge = ({ availability, pharmacistVerified }) => {
  if (!pharmacistVerified || !availability) return null;

  const isAvailable = availability === 'available';
  return (
    <span
      className={`badge badge-xs mt-0.5 ${isAvailable ? 'badge-success' : 'badge-error'}`}
      title="Availability confirmed by the pharmacist"
    >
      {isAvailable ? 'Available' : 'Not Available'}
    </span>
  );
};

export default MedicationAvailabilityBadge;

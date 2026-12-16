import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { createAdmission } from '@/services/api/admissionApi';
import { getErrorMessage } from '@/utils/errorHandler';

const AdmissionConfirmationModal = ({
  isOpen,
  onClose,
  patientId,
  dependantId,
  consultationId,
  diagnosis = '',
  visitReason = '',
  onAdmissionCreated,
}) => {
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    setReason([
      diagnosis && `Diagnosis: ${diagnosis}`,
    ].filter(Boolean).join('\n'));
  }, [diagnosis, isOpen, visitReason]);

  const handleConfirm = async () => {
    const cleanReason = reason.trim();
    if (!cleanReason) {
      toast.error('Enter what the patient is being admitted for.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await createAdmission({
        patientId,
        dependantId: dependantId || undefined,
        reason: cleanReason,
        status: 'active',
      }, consultationId);
      onAdmissionCreated?.(response?.data ?? response);
      toast.success('Admission confirmed. Consultation orders are ready for cashier billing.');
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to confirm admission'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ConfirmationModal
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={handleConfirm}
      title="Confirm admission"
      message="The cashier will receive this consultation’s unbilled orders. Your authenticated doctor ID will be recorded as the initiator."
      confirmText={isSubmitting ? 'Confirming...' : 'Confirm admission'}
      isSubmitting={isSubmitting}
      wide
    >
      <div className="space-y-4 text-left">
        <div>
          <label htmlFor="consultation-admission-reason" className="mb-1 block text-sm font-medium text-gray-700">
            What is the patient being admitted for? <span className="text-red-600">*</span>
          </label>
          <textarea
            id="consultation-admission-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            maxLength={500}
            disabled={isSubmitting}
            className="w-full rounded-md border border-gray-300 p-2 text-sm text-gray-900 focus:border-green-600 focus:outline-none focus:ring-1 focus:ring-green-600"
            placeholder="Enter the admission reason or diagnosis"
          />
        </div>
      </div>
    </ConfirmationModal>
  );
};

export default AdmissionConfirmationModal;

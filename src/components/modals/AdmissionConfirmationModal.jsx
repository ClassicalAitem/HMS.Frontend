import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { createAdmission } from '@/services/api/admissionApi';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';
import { getErrorMessage } from '@/utils/errorHandler';

const emptyService = () => ({
  name: '',
  amount: 0,
  serviceChargeId: '',
  coverageDays: 1,
  clinicalInstructions: '',
});

const getAdmissionCharges = (response) => {
  const data = response?.data ?? response ?? [];
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.data?.data)
        ? data.data.data
        : [];
  return list.filter((charge) =>
    String(charge.category || '').trim().toLowerCase() === 'admission' &&
    String(charge.status || 'active').trim().toLowerCase() === 'active'
  );
};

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
  const [services, setServices] = useState([emptyService()]);
  const [serviceCharges, setServiceCharges] = useState([]);
  const [chargesError, setChargesError] = useState('');
  const [isLoadingCharges, setIsLoadingCharges] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    setReason([
      diagnosis && `Diagnosis: ${diagnosis}`,
    ].filter(Boolean).join('\n'));
    setServices([emptyService()]);
    setChargesError('');

    let active = true;
    const loadCharges = async () => {
      setIsLoadingCharges(true);
      try {
        const response = await getServiceCharges();
        if (active) setServiceCharges(getAdmissionCharges(response));
      } catch (error) {
        if (active) {
          setServiceCharges([]);
          setChargesError(getErrorMessage(error, 'Failed to load admission services'));
        }
      } finally {
        if (active) setIsLoadingCharges(false);
      }
    };

    loadCharges();
    return () => {
      active = false;
    };
  }, [diagnosis, isOpen, visitReason]);

  const updateService = (index, updates) => {
    setServices((previous) => previous.map((service, serviceIndex) =>
      serviceIndex === index ? { ...service, ...updates } : service
    ));
  };

  const handleConfirm = async () => {
    const cleanReason = reason.trim();
    if (!cleanReason) {
      toast.error('Enter what the patient is being admitted for.');
      return;
    }

    const invalidService = services.find((service) =>
      !service.serviceChargeId ||
      !Number.isInteger(Number(service.coverageDays)) ||
      Number(service.coverageDays) < 1 ||
      !service.clinicalInstructions.trim()
    );
    if (invalidService) {
      toast.error('Select an admission service and complete its duration and instructions.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await createAdmission({
        patientId,
        dependantId: dependantId || undefined,
        reason: cleanReason,
        admissions: services.map((service) => ({
          name: service.name,
          amount: Number(service.amount) || 0,
          serviceChargeId: service.serviceChargeId,
          coverageDays: Number(service.coverageDays),
          clinicalInstructions: service.clinicalInstructions.trim(),
        })),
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

        <section className="space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-gray-800">Admission services &amp; instructions</h4>
            <p className="text-xs text-gray-500">Choose each service and document its care instructions.</p>
          </div>

          {isLoadingCharges ? (
            <p className="text-sm text-gray-500">Loading admission services...</p>
          ) : chargesError ? (
            <p role="alert" className="text-sm text-red-600">{chargesError}</p>
          ) : serviceCharges.length === 0 ? (
            <p className="text-sm text-red-600">No active admission services are configured.</p>
          ) : null}

          {services.map((service, index) => {
            const selectedIds = services
              .filter((_, serviceIndex) => serviceIndex !== index)
              .map((item) => item.serviceChargeId)
              .filter(Boolean);

            return (
              <article key={index} className="space-y-2 rounded-lg border border-gray-200 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-800">Service {index + 1}</p>
                  {services.length > 1 && (
                    <button
                      type="button"
                      className="text-xs text-red-600 hover:underline"
                      disabled={isSubmitting}
                      onClick={() => setServices((previous) => previous.filter((_, serviceIndex) => serviceIndex !== index))}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <label className="sr-only" htmlFor={`consultation-admission-service-${index}`}>Admission service</label>
                <select
                  id={`consultation-admission-service-${index}`}
                  value={service.serviceChargeId}
                  disabled={isSubmitting || isLoadingCharges}
                  onChange={(event) => {
                    const charge = serviceCharges.find((item) => String(item.id || item._id) === event.target.value);
                    updateService(index, charge ? {
                      name: charge.service,
                      amount: charge.isBillable === false ? 0 : Number(charge.amount || 0),
                      serviceChargeId: String(charge.id || charge._id),
                    } : emptyService());
                  }}
                  className="w-full rounded-md border border-gray-300 p-2 text-sm text-gray-900"
                >
                  <option value="">Select an admission service</option>
                  {serviceCharges
                    .filter((charge) => !selectedIds.includes(String(charge.id || charge._id)))
                    .map((charge) => (
                      <option key={charge.id || charge._id} value={charge.id || charge._id}>
                        {charge.service} · ₦{Number(charge.isBillable === false ? 0 : charge.amount || 0).toLocaleString()} / day
                      </option>
                    ))}
                </select>
                <label className="block text-xs font-medium text-gray-600" htmlFor={`consultation-admission-days-${index}`}>
                  Care-plan duration (days)
                </label>
                <input
                  id={`consultation-admission-days-${index}`}
                  type="number"
                  min="1"
                  step="1"
                  value={service.coverageDays}
                  disabled={isSubmitting}
                  onChange={(event) => updateService(index, { coverageDays: event.target.value })}
                  className="w-full rounded-md border border-gray-300 p-2 text-sm text-gray-900"
                />
                <label className="block text-xs font-medium text-gray-600" htmlFor={`consultation-admission-instructions-${index}`}>
                  Doctor&apos;s instructions <span className="text-red-600">*</span>
                </label>
                <textarea
                  id={`consultation-admission-instructions-${index}`}
                  value={service.clinicalInstructions}
                  rows={2}
                  disabled={isSubmitting}
                  onChange={(event) => updateService(index, { clinicalInstructions: event.target.value })}
                  className="w-full rounded-md border border-gray-300 p-2 text-sm text-gray-900"
                  placeholder="Document care, route, monitoring, or other instructions"
                />
              </article>
            );
          })}

          <button
            type="button"
            className="text-sm font-medium text-green-700 hover:underline"
            disabled={isSubmitting || isLoadingCharges || serviceCharges.length === 0}
            onClick={() => setServices((previous) => [...previous, emptyService()])}
          >
            + Add another service
          </button>
        </section>
      </div>
    </ConfirmationModal>
  );
};

export default AdmissionConfirmationModal;

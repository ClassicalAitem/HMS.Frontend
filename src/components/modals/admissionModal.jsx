import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { FaTimes, FaPlus, FaHospital, FaTrash, FaBed } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { filledRoutineTests } from '@/utils/routineTests';
import { getErrorMessage } from '@/utils/errorHandler';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';
import { getAllWards } from '@/services/api/wardAPI';
import {
  createAdmission,
  getAdmissions,
  updateAdmission,
  updateAdmissionCharges,
} from '@/services/api/admissionApi';

const createAdmissionSchema = (
  requireClinicalInstructions,
  requireCoverageDays,
  requireServiceChargeId,
  requireBillingDays,
  requireAdmissionItems,
  requireReason
) => yup.object({
  reason: requireReason
    ? yup.string().trim().required('Enter what the patient is being admitted for')
    : yup.string().optional(),
  admissions: requireAdmissionItems
    ? yup.array().of(
        yup.object({
          name: yup.string().required('Item is required'),
          serviceChargeId: requireServiceChargeId
            ? yup.string().required('Select an admission tariff')
            : yup.string().optional(),
          coverageDays: requireCoverageDays
            ? yup
              .number()
              .typeError('Days to use must be a number')
              .integer('Days to use must be a whole number')
              .min(1, 'Use each item for at least one day')
              .required('Days to use are required')
            : yup.number().optional(),
          clinicalInstructions: requireClinicalInstructions
            ? yup.string().trim().required('Document what the patient needs for this item')
            : yup.string().trim().optional(),
          billingDays: requireBillingDays
            ? yup
              .number()
              .typeError('Days to bill must be a number')
              .integer('Days to bill must be a whole number')
              .min(1, 'Bill each item for at least one day')
              .required('Days to bill are required')
            : yup.number().optional(),
        })
      ).min(1, 'At least one item is required')
    : yup.array().optional(),
});

const hasContent = (value) =>
  value !== null && value !== undefined && String(value).trim() !== '';

// Kept by the system on each entry, of no use to the reader
const STAMP_KEYS = ['itemId', 'addedAt', 'addedById', 'addedByRole', 'locked'];

const AntenatalSummarySection = ({ title, records = [] }) => {
  const rows = Array.isArray(records) ? records : records ? [records] : [];
  const entries = rows.flatMap((record) =>
    Object.entries(record || {}).filter(([key, value]) =>
      key !== '_id' &&
      key !== 'id' &&
      key !== '__v' &&
      !STAMP_KEYS.includes(key) &&
      hasContent(value)
    )
  );

  if (!entries.length) return null;

  return (
    <section className="rounded-xl border border-base-300 p-4">
      <h4 className="mb-3 text-sm font-bold">{title}</h4>
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        {entries.map(([key, value], index) => (
          <div key={`${key}-${index}`}>
            <dt className="text-xs capitalize text-base-content/50">{key.replace(/([A-Z])/g, ' $1')}</dt>
            <dd className="whitespace-pre-wrap font-medium text-base-content/80">
              {Array.isArray(value)
                ? value.map((item) => typeof item === 'object' ? JSON.stringify(item) : item).join(', ')
                : typeof value === 'object'
                  ? JSON.stringify(value)
                  : String(value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

const AdmissionModal = ({
  isOpen,
  onClose,
  patientId,
  dependantId,
  consultationId,
  antenatalId,
  admission, // <-- pass this to edit an existing admission
  onAdmissionCreated,
  requireClinicalInstructions = true,
  cashierMode = false,
  antenatalRecord,
  antenatalPrescriptions = [],
  antenatalInvestigations = [],
  loadingAntenatalOrders = false,
}) => {
  const isEdit = !!admission;
  const isAntenatalConfirmation = Boolean(antenatalId && !cashierMode && !isEdit);
  const antenatalReason = [
    antenatalRecord?.diagnosis || antenatalRecord?.complaints?.[0]?.diagnosis,
    antenatalRecord?.complaint || antenatalRecord?.complaints?.[0]?.complaint,
  ].filter(Boolean).join(' — ');

  const [isLoading, setIsLoading] = useState(false);
  const [serviceCharges, setServiceCharges] = useState([]);
  const [wards, setWards] = useState([]);
  const [wardAdmissions, setWardAdmissions] = useState([]);
  const [suggestedWardId, setSuggestedWardId] = useState('');
  const [isLoadingCharges, setIsLoadingCharges] = useState(false);
  const [isLoadingWards, setIsLoadingWards] = useState(false);
  const [chargesError, setChargesError] = useState('');
  const [wardsError, setWardsError] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [itemDropdownIndex, setItemDropdownIndex] = useState(null);

  const itemWrapperRef = useRef(null);
  const validationSchema = useMemo(
    () => createAdmissionSchema(
      requireClinicalInstructions && !cashierMode,
      !cashierMode && !isAntenatalConfirmation,
      cashierMode,
      cashierMode,
      !isAntenatalConfirmation,
      isAntenatalConfirmation
    ),
    [requireClinicalInstructions, cashierMode, isAntenatalConfirmation]
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(validationSchema),
    defaultValues: {
      reason: '',
      admissions: [{ name: '', amount: 0, coverageDays: 1, billingDays: 1, clinicalInstructions: '' }],
    },
  });

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'admissions',
  });

  const selectedChargeIds = (watch('admissions') || [])
    .map((item, index) => (index === itemDropdownIndex ? null : item.serviceChargeId))
    .filter(Boolean);
  const filteredItems = serviceCharges.filter((item) =>
    !selectedChargeIds.includes(item.id || item._id) &&
    (itemSearch
      ? item.service?.toLowerCase().includes(itemSearch.toLowerCase())
      : true)
  );
  const availableWards = useMemo(() => {
    const activeAdmissions = wardAdmissions.filter((wardAdmission) => (
      String(wardAdmission.status || '').toLowerCase() === 'active' &&
      !!wardAdmission.confirmedAt &&
      !!String(wardAdmission.bedNumber || '').trim() &&
      !wardAdmission.dischargedAt
    ));

    return wards
      .filter((ward) => String(ward.status || 'active').trim().toLowerCase() === 'active')
      .map((ward) => {
        const capacity = Number(ward.occupancy || ward.capacity) || 0;
        const occupiedBeds = new Set(
          activeAdmissions
            .filter((wardAdmission) => (
              String(wardAdmission.wardId || '') === String(ward.id || ward._id) ||
              String(wardAdmission.ward || '').trim().toLowerCase() === String(ward.name || '').trim().toLowerCase()
            ))
            .map((wardAdmission) => String(
              wardAdmission.bedOccupancyKey || wardAdmission.bedNumber || ''
            ).trim().toLowerCase().replace(/^bed\s*/i, ''))
            .filter(Boolean)
        );
        return {
          ...ward,
          capacity,
          availableBedCount: Math.max(0, capacity - occupiedBeds.size),
        };
      })
      .filter((ward) => ward.capacity > 0 && ward.availableBedCount > 0);
  }, [wardAdmissions, wards]);

  // Only active admission tariffs may be selected for a new admission.
  useEffect(() => {
    const loadCharges = async () => {
      setIsLoadingCharges(true);
      setChargesError('');
      try {
        const res = await getServiceCharges();
        const payload = res?.data ?? res ?? [];
        const data = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload?.data?.data)
              ? payload.data.data
              : null;

        if (!data) throw new Error('Service charge response was not a list');

        setServiceCharges(
          data.filter((item) =>
            String(item.category || '').trim().toLowerCase() === 'admission' &&
            String(item.status || 'active').trim().toLowerCase() === 'active' &&
            (item.id || item._id)
          )
        );
      } catch (err) {
        setServiceCharges([]);
        setChargesError(getErrorMessage(err, 'Failed to load admission service charges'));
      } finally {
        setIsLoadingCharges(false);
      }
    };

    if (isOpen && !isAntenatalConfirmation) loadCharges();
  }, [isOpen, isAntenatalConfirmation]);

  useEffect(() => {
    if (!isOpen || !cashierMode) return undefined;

    let active = true;
    const loadWardAvailability = async () => {
      setIsLoadingWards(true);
      setWardsError('');
      try {
        const [wardResponse, admissionResponse] = await Promise.all([
          getAllWards(),
          getAdmissions({ status: 'active' }),
        ]);
        const wardPayload = wardResponse?.data?.data ?? wardResponse?.data ?? wardResponse ?? [];
        const admissionPayload = admissionResponse?.data?.data ?? admissionResponse?.data ?? admissionResponse ?? [];
        const wardList = Array.isArray(wardPayload) ? wardPayload : wardPayload?.wards;
        const admissionList = Array.isArray(admissionPayload) ? admissionPayload : admissionPayload?.admissions;

        if (!Array.isArray(wardList) || !Array.isArray(admissionList)) {
          throw new Error('Ward availability response was not a list');
        }
        if (active) {
          setWards(wardList);
          setWardAdmissions(admissionList);
        }
      } catch (error) {
        if (active) {
          setWards([]);
          setWardAdmissions([]);
          setWardsError(getErrorMessage(error, 'Failed to load available wards'));
        }
      } finally {
        if (active) setIsLoadingWards(false);
      }
    };

    loadWardAvailability();
    return () => {
      active = false;
    };
  }, [isOpen, cashierMode]);

  // Prefill when editing
  useEffect(() => {
    if (isOpen) setSuggestedWardId(admission?.suggestedWardId || '');
    if (admission && isOpen) {
      const savedItems = Array.isArray(admission.admissions)
        ? admission.admissions.filter((item) => !cashierMode || item.serviceChargeId)
        : [];
      const items = savedItems.length
        ? savedItems.map((item) => ({
            name: item.name || '',
            amount: Number(item.amount) || 0,
            ...(item.serviceChargeId && { serviceChargeId: item.serviceChargeId }),
            coverageDays: Math.max(
              1,
              Number(item.coverageDays ?? admission.initialCoverageDays) || 1
            ),
            billingDays: Math.max(1, Number(item.billingDays) || 1),
            clinicalInstructions: item.clinicalInstructions || '',
          }))
        : [{ name: '', amount: 0, coverageDays: 1, billingDays: 1, clinicalInstructions: '' }];

      replace(items);

      reset({
        reason: admission.reason || '',
        admissions: items,
      });
    } else if (isOpen) {
      reset({
        reason: isAntenatalConfirmation ? antenatalReason : '',
        admissions: [{ name: '', amount: 0, coverageDays: 1, billingDays: 1, clinicalInstructions: '' }],
      });
    }
  }, [admission, antenatalReason, cashierMode, isAntenatalConfirmation, isOpen, replace, reset]);

  // close dropdown on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (itemWrapperRef.current && !itemWrapperRef.current.contains(e.target)) {
        setItemDropdownIndex(null);
      }
    };

    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const onSubmit = async (data) => {
    const selectedWardIsAvailable = availableWards.some(
      (ward) => String(ward.id || ward._id) === String(suggestedWardId)
    );
    if (cashierMode && availableWards.length > 0 && !selectedWardIsAvailable) {
      toast.error('Choose a ward with a vacant bed as the admission recommendation');
      return;
    }

    setIsLoading(true);

    try {
      const normalizedAdmissions = (isAntenatalConfirmation ? [] : data.admissions).map((item) => ({
        name: item.name,
        amount: Number(item.amount) || 0,
        ...(item.serviceChargeId && { serviceChargeId: item.serviceChargeId }),
        ...(cashierMode
          ? { billingDays: Number(item.billingDays) || 1 }
          : {
              coverageDays: Number(item.coverageDays) || 1,
              clinicalInstructions: item.clinicalInstructions,
            }),
      }));
      const payload = {
        patientId,
        dependantId,
        reason: data.reason,
        admissions: normalizedAdmissions,
      };

      let result;

      if (isEdit && cashierMode) {
        result = await updateAdmissionCharges(
          admission._id || admission.id,
          normalizedAdmissions.map((item) => ({
            serviceChargeId: item.serviceChargeId,
            billingDays: item.billingDays,
          })),
          selectedWardIsAvailable ? suggestedWardId : null
        );
        toast.success('Admission charges updated successfully');
      } else if (isEdit) {
        result = await updateAdmission(admission._id || admission.id, {
          ...(!cashierMode && { reason: payload.reason }),
          admissions: payload.admissions,
        });
        toast.success('Admission updated successfully');
      } else if (antenatalId) {
        result = await createAdmission({ ...payload, status: 'active' }, antenatalId, 'antenatal');
        toast.success('Antenatal admission request submitted for nurse placement review');
      } else {
        result = await createAdmission({ ...payload, status: 'active' }, consultationId, 'consultation');
        toast.success('Patient admitted successfully');
      }

      const created = result?.data ?? result;

      reset();

      if (onAdmissionCreated) onAdmissionCreated(created);

      onClose();
    } catch (error) {
      console.error('Admission error:', error);

      toast.error(getErrorMessage(error, 'Failed to save admission'));
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const btn =
            e.currentTarget.querySelector('button.btn-circle') ||
            Array.from(e.currentTarget.querySelectorAll('button')).find(
              (b) =>
                b.textContent.includes('✕') ||
                b.textContent.toLowerCase().includes('cancel') ||
                b.textContent.toLowerCase().includes('close')
            );
          if (btn) btn.click();
        }
      }}
    >
      <div className="w-full max-w-5xl mx-2 sm:mx-4 bg-base-100 rounded-2xl shadow-2xl border border-base-200 max-h-[94dvh] flex flex-col overflow-hidden">
        {/* HEADER */}
        <div className="shrink-0 px-4 py-4 sm:px-6 sm:py-5 border-b border-base-200 bg-base-100 flex justify-between items-center">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-primary/10 p-3 rounded-xl text-primary shrink-0">
              <FaHospital />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold">
                {cashierMode
                  ? 'Add Admission Charges'
                  : isEdit
                    ? 'Edit Admission Plan'
                    : isAntenatalConfirmation
                      ? 'Confirm Antenatal Admission'
                      : 'Create Admission Plan'}
              </h2>
              {!cashierMode && (
                <p className="text-sm text-base-content/60">
                  {isAntenatalConfirmation
                    ? 'Review the selected antenatal visit and linked orders before submitting the admission request.'
                    : 'Add admission services, patient-specific items, and instructions.'}
                </p>
              )}
            </div>
          </div>

          <button onClick={onClose} className="btn btn-ghost btn-circle btn-sm shrink-0" aria-label="Close admission modal">
            <FaTimes />
          </button>
        </div>

        {/* FORM */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <form id="admission-form" onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-4xl space-y-5">
            {!cashierMode && <section className="rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5 shadow-sm">
              <div className="mb-3">
                <h3 className="font-semibold">What is the patient being admitted for?</h3>
                <p className="text-xs text-base-content/60 mt-1">
                  Briefly document why the patient requires admission.
                </p>
              </div>
              <textarea
                id="admission-reason"
                {...register('reason')}
                className="textarea textarea-bordered w-full min-h-24"
                placeholder="Document the reason for admission"
                rows={3}
              />
              {errors.reason && <span className="mt-1 block text-xs text-error">{errors.reason.message}</span>}
            </section>}

            {isAntenatalConfirmation && (
              <section className="space-y-4 rounded-2xl border border-secondary/30 bg-secondary/5 p-4 sm:p-5">
                <div>
                  <h3 className="font-semibold">Antenatal information for admission review</h3>
                  <p className="mt-1 text-xs text-base-content/60">
                    This selected antenatal visit and its orders will be linked to the admission for the care team and cashier.
                  </p>
                </div>
                <AntenatalSummarySection
                  title="History of present pregnancy"
                  records={antenatalRecord?.presentPregnancyHistories || []}
                />
                <AntenatalSummarySection title="Complaints and diagnosis" records={[
                  ...(antenatalRecord?.complaints || []),
                  ...(antenatalRecord?.complaint || antenatalRecord?.diagnosis
                    ? [{ complaint: antenatalRecord.complaint, complaintHistory: antenatalRecord.complaintHistory, diagnosis: antenatalRecord.diagnosis }]
                    : []),
                ]} />
                <AntenatalSummarySection title="Medical history" records={antenatalRecord?.medicalHistories || []} />
                <AntenatalSummarySection title="Family history" records={antenatalRecord?.familyHistories || []} />
                <AntenatalSummarySection title="Obstetric history" records={antenatalRecord?.obstetricHistories || []} />
                <AntenatalSummarySection title="Routine tests" records={filledRoutineTests(antenatalRecord)} />
                <AntenatalSummarySection title="Antenatal examinations" records={antenatalRecord?.anteNatalExamination || []} />

                <section className="rounded-xl border border-base-300 p-4">
                  <h4 className="mb-3 text-sm font-bold">Linked prescriptions</h4>
                  {loadingAntenatalOrders ? (
                    <p className="text-sm text-base-content/60">Loading antenatal orders...</p>
                  ) : antenatalPrescriptions.length ? (
                    <ul className="space-y-2 text-sm">
                      {antenatalPrescriptions.flatMap((prescription, prescriptionIndex) =>
                        (prescription.medications || []).map((medication, medicationIndex) => (
                          <li key={`${prescription._id || prescriptionIndex}-${medicationIndex}`} className="rounded-lg bg-base-200/50 p-3">
                            <span className="font-semibold">{medication.drugName || 'Medication'}</span>
                            <span className="ml-2 text-base-content/70">
                              {[medication.dosage, medication.frequency, medication.duration, medication.instructions]
                                .filter(Boolean).join(' · ') || 'No regimen details'}
                            </span>
                          </li>
                        ))
                      )}
                    </ul>
                  ) : (
                    <p className="text-sm text-base-content/60">No prescriptions are linked to this antenatal visit.</p>
                  )}
                </section>

                <section className="rounded-xl border border-base-300 p-4">
                  <h4 className="mb-3 text-sm font-bold">Linked laboratory and scan orders</h4>
                  {loadingAntenatalOrders ? (
                    <p className="text-sm text-base-content/60">Loading antenatal orders...</p>
                  ) : antenatalInvestigations.length ? (
                    <ul className="space-y-2 text-sm">
                      {antenatalInvestigations.map((investigation, index) => (
                        <li key={investigation._id || investigation.id || index} className="rounded-lg bg-base-200/50 p-3">
                          <span className="font-semibold capitalize">{investigation.type || 'Investigation'}</span>
                          <span className="ml-2 text-base-content/70">
                            {(investigation.tests || []).map((test) =>
                              typeof test === 'string' ? test : test?.name || test?.code
                            ).filter(Boolean).join(', ') || investigation.name || 'Order details unavailable'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-base-content/60">No laboratory or scan orders are linked to this antenatal visit.</p>
                  )}
                </section>
              </section>
            )}

            {cashierMode && (
              <section className="rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5 shadow-sm">
                <div className="mb-3 flex items-center gap-2">
                  <FaBed className="text-primary" />
                  <div>
                    <h3 className="font-semibold">Available wards</h3>
                    <p className="text-xs text-base-content/60">
                      Choose a ward with vacant capacity as a suggestion for nursing. The nurse will make the final ward and bed assignment.
                    </p>
                  </div>
                </div>
                {isLoadingWards ? (
                  <p className="text-sm text-base-content/60">Loading available wards...</p>
                ) : wardsError ? (
                  <p className="text-sm text-error">{wardsError}</p>
                ) : availableWards.length === 0 ? (
                  <p className="text-sm text-warning">
                    No active wards currently have a vacant bed. Admission charges can still be saved; nursing will assign a ward and bed later.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <label className="label py-0" htmlFor="cashier-suggested-ward">
                      <span className="label-text font-medium">Suggested ward</span>
                      <span className="label-text-alt text-base-content/60">Nurse confirms final placement</span>
                    </label>
                    <select
                      id="cashier-suggested-ward"
                      className="select select-bordered w-full"
                      value={availableWards.some((ward) => String(ward.id || ward._id) === String(suggestedWardId)) ? suggestedWardId : ''}
                      onChange={(event) => setSuggestedWardId(event.target.value)}
                      required
                      disabled={isLoading || isLoadingWards}
                    >
                      <option value="">Choose a ward with vacant beds</option>
                      {availableWards.map((ward) => (
                        <option key={ward.id || ward._id} value={ward.id || ward._id}>
                          {ward.name} · {ward.availableBedCount} vacant of {ward.capacity}
                          {[ward.department?.name, ward.floorLocation].filter(Boolean).length
                            ? ` · ${[ward.department?.name, ward.floorLocation].filter(Boolean).join(' · ')}`
                            : ''}
                        </option>
                      ))}
                    </select>
                    {suggestedWardId && !availableWards.some((ward) => String(ward.id || ward._id) === String(suggestedWardId)) && (
                      <p className="text-xs text-warning">
                        The previously suggested ward no longer has a vacant bed. Choose another ward or clear the suggestion.
                      </p>
                    )}
                    {suggestedWardId && !availableWards.some((ward) => String(ward.id || ward._id) === String(suggestedWardId)) && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => setSuggestedWardId('')}
                      >
                        Clear ward suggestion
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}

            {!isAntenatalConfirmation && <section className="space-y-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3 className="text-lg font-bold">
                    {cashierMode ? 'Admission charges' : 'Admission services & instructions'}
                  </h3>
                  {!cashierMode && (
                    <p className="text-sm text-base-content/60">
                      Choose admission services and document patient-specific instructions for each one.
                    </p>
                  )}
                </div>
                <span className="badge badge-outline">{fields.length} plan item{fields.length === 1 ? '' : 's'}</span>
              </div>

            {/* ITEMS LIST */}
            {fields.map((item, index) => {
              const serviceChargeId = watch(`admissions.${index}.serviceChargeId`);
              const durationFieldName = cashierMode
                ? `admissions.${index}.billingDays`
                : `admissions.${index}.coverageDays`;
              const durationError = cashierMode
                ? errors.admissions?.[index]?.billingDays
                : errors.admissions?.[index]?.coverageDays;

              return (
                <article key={item.id} className="rounded-2xl border border-base-300 bg-base-200/30 shadow-sm overflow-visible">
                  <div className={`p-4 ${cashierMode ? 'sm:p-4 space-y-3' : 'sm:p-5 space-y-5'}`}>
                    <div className="flex justify-between items-center border-b border-base-300 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="badge badge-primary badge-outline">#{index + 1}</span>
                        {!cashierMode && <h4 className="font-semibold">Admission plan item</h4>}
                      </div>

                      {fields.length > 1 && (
                        <button
                          type="button"
                          onClick={() => remove(index)}
                          className="btn btn-ghost btn-xs text-error"
                          aria-label={`Remove plan item ${index + 1}`}
                        >
                          <FaTrash />
                        </button>
                      )}
                    </div>

                    <div className={`grid grid-cols-1 ${cashierMode ? 'md:grid-cols-[minmax(0,1fr)_190px]' : 'lg:grid-cols-[minmax(0,1fr)_240px]'} gap-4 items-start`}>
                      <div className="form-control relative" ref={itemWrapperRef}>
                        <label className="label" htmlFor={`admission-item-service-${index}`}>
                          <span className="label-text font-semibold">{cashierMode ? 'Service charge' : 'Admission service / tariff'}</span>
                        </label>
                        <input
                          id={`admission-item-service-${index}`}
                          type="text"
                          placeholder={cashierMode ? 'Search service charges...' : 'Search active admission services...'}
                          className="input input-bordered w-full"
                          value={
                            itemDropdownIndex === index
                              ? itemSearch
                              : watch(`admissions.${index}.name`) || ''
                          }
                          onFocus={() => {
                            setItemDropdownIndex(index);
                            setItemSearch('');
                          }}
                          onChange={(e) => {
                            setItemSearch(e.target.value);
                            setItemDropdownIndex(index);
                          }}
                        />

                        {itemDropdownIndex === index && (
                          <div className="absolute z-50 top-full mt-1 w-full bg-base-100 border border-base-300 rounded-md shadow-lg max-h-60 overflow-auto">
                            {isLoadingCharges ? (
                              <div className="px-4 py-3 text-sm text-base-content/60">Loading admission services...</div>
                            ) : chargesError ? (
                              <div className="px-4 py-3 text-sm text-error">{chargesError}</div>
                            ) : filteredItems.length === 0 ? (
                              <div className="px-4 py-3 text-sm text-base-content/60">
                                {serviceCharges.length === 0
                                  ? 'No active admission services configured.'
                                  : 'No admission services match your search.'}
                              </div>
                            ) : filteredItems.map((chargeItem) => (
                              <button
                                key={chargeItem.id || chargeItem._id}
                                type="button"
                                className="w-full px-4 py-2 text-left flex justify-between gap-3 hover:bg-base-200"
                                onClick={() => {
                                  const chargeId = chargeItem.id || chargeItem._id;
                                  const chargeChanged = String(chargeId) !== String(serviceChargeId);
                                  if (chargeChanged) {
                                    setValue(`admissions.${index}.clinicalInstructions`, '');
                                  }
                                  setValue(`admissions.${index}.name`, chargeItem.service);
                                  setValue(
                                    `admissions.${index}.amount`,
                                    chargeItem.isBillable === false
                                      ? 0
                                      : Number(chargeItem.amount ?? chargeItem.price ?? 0)
                                  );
                                  setValue(`admissions.${index}.serviceChargeId`, chargeId);
                                  setItemDropdownIndex(null);
                                  setItemSearch('');
                                }}
                              >
                                <span>{chargeItem.service}</span>
                                <span className="text-sm text-base-content/70 whitespace-nowrap">
                                  ₦{Number(chargeItem.isBillable === false ? 0 : chargeItem.amount ?? chargeItem.price ?? 0).toLocaleString()} / day
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {!cashierMode && watch(`admissions.${index}.name`) && itemDropdownIndex !== index && (
                          <p className="mt-2 inline-flex items-center rounded-lg bg-primary/5 px-3 py-2 text-sm text-base-content/80">
                            Daily tariff: <strong className="ml-1">₦{Number(watch(`admissions.${index}.amount`) || 0).toLocaleString()}</strong>
                          </p>
                        )}

                        {errors.admissions?.[index]?.name && (
                          <span className="text-error text-xs">
                            {errors.admissions[index].name.message}
                          </span>
                        )}
                      </div>

                      <div className="form-control rounded-xl border border-base-300 bg-base-100 p-3">
                        <label className="label" htmlFor={`admission-item-days-${index}`}>
                          <span className="label-text font-semibold">
                            {cashierMode ? 'Duration (days)' : 'Duration'}
                          </span>
                        </label>
                        {!cashierMode && (
                          <span className="mb-2 text-xs text-base-content/60">
                            How many days is this service needed?
                          </span>
                        )}
                        <input
                          id={`admission-item-days-${index}`}
                          type="number"
                          min="1"
                          step="1"
                          {...register(durationFieldName, { valueAsNumber: true })}
                          className={`input input-bordered ${durationError ? 'input-error' : ''}`}
                        />
                        {cashierMode && watch(`admissions.${index}.name`) && (
                          <span className="mt-2 text-xs font-medium text-base-content/70">
                            ₦{Number(watch(`admissions.${index}.amount`) || 0).toLocaleString()}/day ×{' '}
                            {Math.max(1, Number(watch(durationFieldName)) || 1)} days = ₦{(
                              (Number(watch(`admissions.${index}.amount`)) || 0) *
                              Math.max(1, Number(watch(durationFieldName)) || 1)
                            ).toLocaleString()}
                          </span>
                        )}
                        {durationError && (
                          <span className="text-error text-xs">
                            {durationError.message}
                          </span>
                        )}
                        {!cashierMode && (
                          <span className="mt-2 rounded-lg bg-primary/5 px-3 py-2 text-xs font-medium text-base-content/70">
                            This care-plan duration does not determine the bill; billing follows actual admission duration.
                          </span>
                        )}
                      </div>
                    </div>

                    {!cashierMode && <div className="form-control rounded-xl border border-base-300 bg-base-100 p-4">
                      <label className="label pt-0" htmlFor={`admission-item-instructions-${index}`}>
                        <span className="label-text font-semibold">
                          Doctor's instructions
                          {requireClinicalInstructions && <span className="text-error"> *</span>}
                        </span>
                      </label>
                      <p className="mb-2 text-xs text-base-content/60">
                        Include route, monitoring, or other patient-specific care notes.
                      </p>
                      <textarea
                        id={`admission-item-instructions-${index}`}
                        {...register(`admissions.${index}.clinicalInstructions`)}
                        className={`textarea textarea-bordered w-full min-h-24 ${errors.admissions?.[index]?.clinicalInstructions ? 'textarea-error' : ''}`}
                        placeholder="Document dose or volume, route, frequency, and any care or monitoring instructions."
                        rows={3}
                      />
                      {errors.admissions?.[index]?.clinicalInstructions && (
                        <span className="text-error text-xs">
                          {errors.admissions[index].clinicalInstructions.message}
                        </span>
                      )}
                    </div>}
                  </div>
                </article>
              );
            })}

            {/* ADD ITEM */}
            <button
              type="button"
              className="btn btn-outline btn-primary w-full h-12 border-dashed"
              onClick={() => append({ name: '', amount: 0, coverageDays: 1, billingDays: 1, clinicalInstructions: '' })}
            >
              <FaPlus /> Add Another Item
            </button>

            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-base-content/70">
                  {cashierMode ? 'Estimated total for selected durations' : 'Total daily tariffs'}
                </span>
                <span>
                  ₦{(
                    (Array.isArray(watch('admissions')) ? watch('admissions') : [])
                      .reduce(
                        (sum, item) => sum + (Number(item.amount) || 0) * (
                          cashierMode ? Math.max(1, Number(item.billingDays) || 1) : 1
                        ),
                        0
                      )
                  ).toLocaleString()}
                </span>
              </div>

            </div>
            </section>}
          </form>
        </div>

        {/* FOOTER */}
        <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-4 border-t border-base-200 bg-base-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>

          <button
            type="submit"
            form="admission-form"
            className="btn btn-primary"
            disabled={isLoading}
          >
            {isLoading
              ? 'Saving...'
              : cashierMode
                ? 'Save Admission Charges'
                : isAntenatalConfirmation
                  ? 'Confirm Admission'
                  : isEdit
                  ? 'Update Admission'
                  : 'Admit Patient'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdmissionModal;

import React, { useEffect, useMemo, useState } from 'react';
import { FaTimes, FaHospital, FaBed, FaCheckCircle, FaExclamationTriangle } from 'react-icons/fa';
import toast from 'react-hot-toast';
import {
  cancelAdmission,
  confirmAdmission,
  confirmAdmissionPlacement,
  getAdmissions,
  updateAdmission,
} from '@/services/api/admissionApi';
import { getAllWards } from '@/services/api/wardAPI';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';
import { getPrescriptionsByAntenatalId } from '@/services/api/prescriptionsAPI';
import { getInvestigationsByAntenatalId } from '@/services/api/investigationRequestAPI';
import { getAnteNatalRecordByPatientId } from '@/services/api/anteNatalAPI';
import { usersAPI } from '@/services/api/usersAPI';
import AdmissionClinicalSummaryTab from '@/components/admitted/AdmissionClinicalSummaryTab';

// Module-level cache so wards and active admissions persist across opens and do not re-block UI
let memoryCachedWards = [];
let memoryCachedAdmissions = [];

const ConfirmAdmissionModal = ({
  isOpen,
  onClose,
  item,
  onConfirmed,
  availableWards = [],
  existingAdmissions = [],
  editMode = false,
  onAdmissionUpdated,
}) => {
  const doctorIdValue = item?.admission?.doctorId;
  const admissionDoctorId = String(
    typeof doctorIdValue === 'object' ? doctorIdValue?.id || doctorIdValue?._id || '' : doctorIdValue || ''
  );
  const embeddedDoctor = item?.admission?.doctor;
  const embeddedDoctorName = item?.admission?.doctorName ||
    item?.admission?.admittedByDoctor?.name ||
    (embeddedDoctor && typeof embeddedDoctor === 'object'
      ? embeddedDoctor.fullName || `${embeddedDoctor.firstName || ''} ${embeddedDoctor.lastName || ''}`.trim()
      : typeof embeddedDoctor === 'string' && embeddedDoctor !== admissionDoctorId
        ? embeddedDoctor
        : '');
  const isProcedureLinked = Boolean(
    item?.admission?.surgeryId ||
    item?.admission?.appointmentId ||
    item?.admission?.isProcedureLinked ||
    item?.admission?.coveredByProcedure
  );
  const [consultationOrders, setConsultationOrders] = useState({ prescriptions: [], investigations: [] });
  const [antenatalRecord, setAntenatalRecord] = useState(null);
  const [ordersError, setOrdersError] = useState('');
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [wards, setWards] = useState(() => {
    if (Array.isArray(availableWards) && availableWards.length > 0) {
      return availableWards.filter((w) => !w.status || w.status === 'active');
    }
    return memoryCachedWards;
  });
  const [allAdmissions, setAllAdmissions] = useState(() => {
    if (Array.isArray(existingAdmissions) && existingAdmissions.length > 0) {
      return existingAdmissions;
    }
    return memoryCachedAdmissions;
  });
  const [loadingData, setLoadingData] = useState(false);
  const [wardId, setWardId] = useState('');
  const [serviceCharges, setServiceCharges] = useState([]);
  const [loadingServiceCharges, setLoadingServiceCharges] = useState(false);
  const [serviceChargesError, setServiceChargesError] = useState('');
  const [selectedAdmissionCharges, setSelectedAdmissionCharges] = useState([]);
  const [selectedBed, setSelectedBed] = useState('');
  const [isCustomBed, setIsCustomBed] = useState(false);
  const [customBedInput, setCustomBedInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [emergencyReason, setEmergencyReason] = useState('');
  const [showEmergencyForm, setShowEmergencyForm] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancellationReasonCode, setCancellationReasonCode] = useState('');
  const [cancellationReason, setCancellationReason] = useState('');
  const [editReason, setEditReason] = useState('');
  const [admissionDoctorName, setAdmissionDoctorName] = useState(embeddedDoctorName);
  const [doctorNameError, setDoctorNameError] = useState('');
  const [loadingDoctorName, setLoadingDoctorName] = useState(false);

  useEffect(() => {
    if (!isOpen || editMode || isProcedureLinked) {
      if (isProcedureLinked) {
        setServiceCharges([]);
        setSelectedAdmissionCharges([]);
        setLoadingServiceCharges(false);
        setServiceChargesError('');
      }
      return undefined;
    }

    let active = true;
    setLoadingServiceCharges(true);
    setServiceChargesError('');
    getServiceCharges()
      .then((response) => {
        const payload = response?.data?.data ?? response?.data ?? response ?? [];
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.data)
            ? payload.data
            : null;
        if (!list) throw new Error('Service charge response was not a list');
        if (active) {
          setServiceCharges(list.filter((charge) =>
            String(charge.category || '').trim().toLowerCase() === 'admission' &&
            String(charge.status || 'active').trim().toLowerCase() === 'active' &&
            (charge.id || charge._id)
          ));
        }
      })
      .catch((error) => {
        console.error('Failed to load admission service charges for nurse review:', error);
        if (active) {
          setServiceCharges([]);
          setServiceChargesError(
            error?.response?.data?.error ||
            error?.response?.data?.message ||
            'Could not load active admission service charges.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingServiceCharges(false);
      });

    return () => {
      active = false;
    };
  }, [editMode, isOpen, isProcedureLinked]);

  useEffect(() => {
    if (!isOpen || editMode) return;
    if (isProcedureLinked) {
      setSelectedAdmissionCharges([]);
      return;
    }
    const admissionPlan = Array.isArray(item?.admission?.admissions)
      ? item.admission.admissions
      : [];
    setSelectedAdmissionCharges(admissionPlan.map((charge) => ({
      ...charge,
      billingDays: Math.max(1, Number(charge.billingDays) || 1),
    })));
  }, [editMode, isOpen, isProcedureLinked, item?.admission?._id, item?.admission?.id, item?.admission?.admissions]);

  useEffect(() => {
    if (!isOpen) return;
    if (embeddedDoctorName) {
      setAdmissionDoctorName(embeddedDoctorName);
      setDoctorNameError('');
      setLoadingDoctorName(false);
      return;
    }
    if (!admissionDoctorId) {
      setAdmissionDoctorName('');
      setDoctorNameError('');
      setLoadingDoctorName(false);
      return;
    }

    let active = true;
    setAdmissionDoctorName('');
    setDoctorNameError('');
    setLoadingDoctorName(true);
    usersAPI.getUserById(admissionDoctorId)
      .then((response) => {
        const user = response?.data?.data || response?.data || response;
        const name = String(user?.fullName ||
          user?.name ||
          `${user?.firstName || ''} ${user?.lastName || ''}`.trim()).trim();
        if (active) {
          if (name && name !== admissionDoctorId) {
            setAdmissionDoctorName(name);
          } else {
            setDoctorNameError('Doctor name is not available.');
          }
        }
      })
      .catch((error) => {
        console.error('Failed to load admission doctor name:', error);
        if (active) setDoctorNameError('Could not load the doctor name.');
      })
      .finally(() => {
        if (active) setLoadingDoctorName(false);
      });

    return () => {
      active = false;
    };
  }, [admissionDoctorId, embeddedDoctorName, isOpen]);

  // Sync props whenever availableWards or existingAdmissions change
  useEffect(() => {
    if (Array.isArray(availableWards) && availableWards.length > 0) {
      const active = availableWards.filter((w) => !w.status || w.status === 'active');
      const list = active.length ? active : availableWards;
      setWards(list);
      memoryCachedWards = list;
      setLoadingData(false);
    }
  }, [availableWards]);

  useEffect(() => {
    if (Array.isArray(existingAdmissions) && existingAdmissions.length > 0) {
      setAllAdmissions(existingAdmissions);
      memoryCachedAdmissions = existingAdmissions;
    }
  }, [existingAdmissions]);

  useEffect(() => {
    if (!isOpen || editMode) return;

    // If wards and admissions are already present (from props or memory cache), no need to wait or block
    const hasWards = wards.length > 0 || memoryCachedWards.length > 0;
    const hasAdmissions = allAdmissions.length > 0 || memoryCachedAdmissions.length > 0;

    if (hasWards && hasAdmissions) {
      if (wards.length === 0 && memoryCachedWards.length > 0) {
        setWards(memoryCachedWards);
      }
      if (allAdmissions.length === 0 && memoryCachedAdmissions.length > 0) {
        setAllAdmissions(memoryCachedAdmissions);
      }
      setLoadingData(false);
      return;
    }

    let mounted = true;
    const loadData = async () => {
      try {
        if (!hasWards) setLoadingData(true);

        const fetchWardsPromise = !hasWards
          ? getAllWards()
          : Promise.resolve(wards.length ? wards : memoryCachedWards);

        const fetchAdmissionsPromise = !hasAdmissions
          ? getAdmissions({ status: 'active', limit: 100 })
          : Promise.resolve(allAdmissions.length ? allAdmissions : memoryCachedAdmissions);

        const [wardsRes, admissionsRes] = await Promise.allSettled([
          fetchWardsPromise,
          fetchAdmissionsPromise,
        ]);

        if (wardsRes.status === 'fulfilled' && !hasWards) {
          const rawWards = wardsRes.value?.data ?? wardsRes.value ?? [];
          const wardList = Array.isArray(rawWards) ? rawWards : (rawWards?.wards ?? []);
          const activeWards = wardList.filter((w) => !w.status || w.status === 'active');
          const finalList = activeWards.length ? activeWards : wardList;
          memoryCachedWards = finalList;
          if (mounted) setWards(finalList);
        }

        if (admissionsRes.status === 'fulfilled' && !hasAdmissions) {
          const rawAdmissions = admissionsRes.value?.data ?? admissionsRes.value ?? [];
          const admissionsList = Array.isArray(rawAdmissions) ? rawAdmissions : [];
          memoryCachedAdmissions = admissionsList;
          if (mounted) setAllAdmissions(admissionsList);
        }
      } catch (err) {
        console.error('Failed to load wards or admissions', err);
      } finally {
        if (mounted) setLoadingData(false);
      }
    };

    loadData();
    return () => {
      mounted = false;
    };
  }, [editMode, isOpen, wards.length, allAdmissions.length]);

  useEffect(() => {
    if (!isOpen) {
      setShowCancelForm(false);
      setCancellationReasonCode('');
      setCancellationReason('');
      setShowEmergencyForm(false);
      setEmergencyReason('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !editMode || !item?.admission) return undefined;

    setEditReason(item.admission.reason || '');
    return undefined;
  }, [editMode, isOpen, item?.admission]);

  useEffect(() => {
    const antenatalId = item?.admission?.antenatalId;
    if (!isOpen || !antenatalId) {
      setConsultationOrders({ prescriptions: [], investigations: [] });
      setAntenatalRecord(null);
      setOrdersError('');
      setLoadingOrders(false);
      return undefined;
    }

    let active = true;
    setLoadingOrders(true);
    setOrdersError('');
    const loadAntenatalRecord = async () => {
      if (!antenatalId || !item?.admission?.patientId) return null;
      const response = await getAnteNatalRecordByPatientId(item.admission.patientId);
      const records = response.flatMap((wrapper) =>
        Array.isArray(wrapper?.anteNatalRecords)
          ? wrapper.anteNatalRecords.map((record) => ({
              ...record,
              __wrapperId: wrapper._id || wrapper.id,
            }))
          : []
      );
      return records.find((record) =>
        String(record._id || record.id || record.__wrapperId || '') === String(antenatalId)
      ) || null;
    };
    Promise.allSettled([
      getPrescriptionsByAntenatalId(antenatalId),
      getInvestigationsByAntenatalId(antenatalId),
      loadAntenatalRecord(),
    ]).then(([prescriptionsResult, investigationsResult, antenatalResult]) => {
      if (!active) return;
      const unwrapList = (response) => {
        const payload = response?.data?.data ?? response?.data ?? response ?? [];
        if (Array.isArray(payload)) return payload;
        if (Array.isArray(payload?.data)) return payload.data;
        return [];
      };
      setConsultationOrders({
        prescriptions: prescriptionsResult.status === 'fulfilled'
          ? unwrapList(prescriptionsResult.value)
          : [],
        investigations: investigationsResult.status === 'fulfilled'
          ? unwrapList(investigationsResult.value)
          : [],
      });
      setAntenatalRecord(
        antenatalResult.status === 'fulfilled' ? antenatalResult.value : null
      );

      const failedRequests = [
        prescriptionsResult.status === 'rejected' && 'prescriptions',
        investigationsResult.status === 'rejected' && 'investigations',
        antenatalId && antenatalResult.status === 'rejected' && 'antenatal clinical details',
      ].filter(Boolean);
      if (failedRequests.length) {
        setOrdersError(`Could not load admission ${failedRequests.join(' and ')}.`);
      }
    }).finally(() => {
      if (active) setLoadingOrders(false);
    });

    return () => {
      active = false;
    };
  }, [
    isOpen,
    item?.admission?.antenatalId,
    item?.admission?.patientId,
  ]);

  // Prefill the cashier's ward suggestion, but leave final placement to the nurse.
  useEffect(() => {
    if (!item) return;

    if (editMode) return;
    const recWardId = item.admission?.placementWardId ||
      item.admission?.suggestedWardId ||
      item.admission?.wardId;
    const recWardName = item.admission?.suggestedWardName || item.admission?.ward;

    const matchedWard = wards.find(
      (w) =>
        (recWardId && (w.id === recWardId || w._id === recWardId)) ||
        (recWardName && w.name?.toLowerCase() === recWardName?.toLowerCase())
    );

    if (matchedWard) {
      setWardId(matchedWard.id || matchedWard._id);
    } else if (wards.length === 1) {
      setWardId(wards[0].id || wards[0]._id);
    } else {
      setWardId('');
    }

    setSelectedBed(
      item.admission?.placementBedNumber ||
      item.admission?.bedNumber ||
      ''
    );
    setIsCustomBed(false);
    setCustomBedInput('');
  }, [editMode, item, wards]);

  const selectedWard = useMemo(() => {
    if (!wardId) return null;
    return wards.find((w) => (w.id || w._id) === wardId) || null;
  }, [wards, wardId]);

  // Compute available and occupied beds for selected ward
  const { capacity, availableBeds, occupiedList, isFull } = useMemo(() => {
    if (!selectedWard) {
      return { capacity: 0, availableBeds: [], occupiedList: [], isFull: false };
    }

    const cap = Math.max(0, parseInt(selectedWard.occupancy || selectedWard.capacity, 10) || 0);
    const currentAdmId = String(item?.admission?._id || item?.admission?.id || '');

    // Active confirmed admissions in this ward
    const activeInWard = allAdmissions.filter((a) => {
      const aId = String(a._id || a.id || '');
      if (aId === currentAdmId) return false;
      if (['discharged', 'cancelled'].includes(String(a.status || '').toLowerCase()) || a.dischargedAt) return false;
      if (!a.confirmedAt) return false;

      const matchesWardId =
        a.wardId &&
        (a.wardId === selectedWard.id || a.wardId === selectedWard._id);
      const matchesWardName =
        a.ward &&
        selectedWard.name &&
        a.ward.toLowerCase() === selectedWard.name.toLowerCase();
      return matchesWardId || matchesWardName;
    });

    // Map of normalized occupied bed numbers
    const occupiedMap = new Map();
    activeInWard.forEach((a) => {
      if (a.bedNumber) {
        const raw = String(a.bedNumber).trim();
        const norm = raw.toLowerCase().replace(/^bed\s*/i, '');
        const pName = a.patient
          ? `${a.patient.firstName || ''} ${a.patient.lastName || ''}`.trim()
          : a.dependant
          ? `${a.dependant.firstName || ''} ${a.dependant.lastName || ''}`.trim()
          : 'Admitted Patient';
        occupiedMap.set(norm, { raw, patientName: pName });
      }
    });

    const avail = [];
    const occList = [];

    // If capacity is defined (> 0), generate Bed 1 to Bed N
    if (cap > 0) {
      for (let i = 1; i <= cap; i++) {
        const bedLabel = `Bed ${i}`;
        const norm = String(i);
        const occ =
          occupiedMap.get(norm) ||
          occupiedMap.get(bedLabel.toLowerCase()) ||
          occupiedMap.get(String(i).padStart(2, '0'));

        if (occ) {
          occList.push({ bed: bedLabel, patientName: occ.patientName });
        } else {
          avail.push(bedLabel);
        }
      }

      // Any occupied bed beyond 1..cap or with custom string
      occupiedMap.forEach((occ, norm) => {
        const num = parseInt(norm, 10);
        if (isNaN(num) || num < 1 || num > cap) {
          occList.push({ bed: occ.raw, patientName: occ.patientName });
        }
      });
    }

    return {
      capacity: cap,
      availableBeds: avail,
      occupiedList: occList,
      isFull: cap > 0 && avail.length === 0,
    };
  }, [selectedWard, allAdmissions, item]);

  // When ward changes, reset bed choice
  const handleWardChange = (newWardId) => {
    setWardId(newWardId);
    setSelectedBed('');
    setIsCustomBed(false);
    setCustomBedInput('');
  };

  const handleBedSelectChange = (e) => {
    const val = e.target.value;
    if (val === '__custom__') {
      setIsCustomBed(true);
      setSelectedBed('');
    } else {
      setIsCustomBed(false);
      setSelectedBed(val);
    }
  };

  const handleAdmissionChargeChange = (index, serviceChargeId) => {
    const charge = serviceCharges.find(
      (item) => String(item.id || item._id) === String(serviceChargeId)
    );
    if (!charge) return;

    const duplicate = selectedAdmissionCharges.some(
      (item, itemIndex) =>
        itemIndex !== index &&
        String(item.serviceChargeId || '') === String(serviceChargeId)
    );
    if (duplicate) {
      toast.error('An admission service can only be selected once.');
      return;
    }

    setSelectedAdmissionCharges((current) => current.map((item, itemIndex) => (
      itemIndex === index
        ? {
            ...item,
            name: charge.service,
            amount: charge.isBillable === false
              ? 0
              : Number(charge.amount ?? charge.price ?? 0),
            serviceChargeId,
            billingDays: Math.max(1, Number(item.billingDays) || 1),
            clinicalInstructions: item.serviceChargeId === serviceChargeId
              ? item.clinicalInstructions
              : '',
          }
        : item
    )));
  };

  const addAdmissionCharge = () => {
    setSelectedAdmissionCharges((current) => [
      ...current,
      { name: '', amount: 0, serviceChargeId: '', billingDays: 1 },
    ]);
  };

  const removeAdmissionCharge = (index) => {
    setSelectedAdmissionCharges((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const updateAdmissionChargeDays = (index, value) => {
    setSelectedAdmissionCharges((current) => current.map((item, itemIndex) => (
      itemIndex === index
        ? { ...item, billingDays: value === '' ? '' : Number(value) }
        : item
    )));
  };

  if (!isOpen || !item) return null;

  const admissionId = item.admission?._id || item.admission?.id;
  const prescriptions = consultationOrders.prescriptions;
  const investigations = consultationOrders.investigations;
  const paymentInfo = item.paymentInfo || {
    status: item.admission?.isBilled ? 'unpaid' : 'unbilled',
    totalAmount: 0,
    paidAmount: 0,
    outstandingAmount: 0,
  };
  const isProc = isProcedureLinked || paymentInfo.isProcedureCovered;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (editMode) {
      if (!admissionId) {
        toast.error('No admission record found for this patient');
        return;
      }
      if (!editReason.trim()) {
        toast.error('Enter what the patient is being admitted for');
        return;
      }
      setIsSubmitting(true);
      try {
        const response = await updateAdmission(admissionId, {
          reason: editReason.trim(),
        });
        const updatedAdmission = response?.data ?? response;
        toast.success('Admission updated successfully');
        onAdmissionUpdated?.(updatedAdmission);
        onClose();
      } catch (error) {
        toast.error(
          error?.response?.data?.error ||
          error?.response?.data?.message ||
          'Failed to update admission'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!wardId) {
      toast.error('Ward is required');
      return;
    }
    if (!admissionId) {
      toast.error('No admission record found for this patient');
      return;
    }

    const finalBed = (isCustomBed ? customBedInput : selectedBed).trim();
    if (!finalBed) {
      toast.error('Please pick an available bed or enter a bed number');
      return;
    }

    // Verify bed is not already occupied
    const normFinal = finalBed.toLowerCase().replace(/^bed\s*/i, '');
    const isAlreadyOccupied = occupiedList.some(
      (o) => o.bed.toLowerCase().replace(/^bed\s*/i, '') === normFinal
    );
    if (isAlreadyOccupied) {
      toast.error(
        `"${finalBed}" is already occupied in this ward. Please choose an available bed.`
      );
      return;
    }

    if (!isProc && selectedAdmissionCharges.some((charge) => !charge.serviceChargeId && !String(charge.name || '').trim())) {
      toast.error('Select a service charge or remove the empty charge row.');
      return;
    }
    if (!isProc && selectedAdmissionCharges.some((charge) =>
      !Number.isInteger(Number(charge.billingDays)) || Number(charge.billingDays) < 1
    )) {
      toast.error('Enter a whole number of billing days for each admission service.');
      return;
    }

    const cleanBed = finalBed.replace(/^bed\s*/i, '');
    setIsSubmitting(true);
    try {
      if (isProc && paymentInfo.status === 'paid') {
        await confirmAdmission(admissionId, {
          wardId,
          bedNumber: cleanBed || finalBed,
        });
        toast.success(`${item.name} has been admitted to ${selectedWard?.name || 'the selected ward'} (Bed ${cleanBed || finalBed}).`);
        onConfirmed?.();
        onClose();
        return;
      }

      await confirmAdmissionPlacement(admissionId, {
        wardId,
        bedNumber: cleanBed || finalBed,
        ...(!isProc && { admissions: selectedAdmissionCharges.map((charge) => ({
          name: String(charge.name || '').trim(),
          amount: Number(charge.amount) || 0,
          ...(charge.serviceChargeId && { serviceChargeId: String(charge.serviceChargeId) }),
          coverageDays: Math.max(1, Number(charge.coverageDays) || 1),
          billingDays: Number(charge.billingDays),
          ...(charge.clinicalInstructions && { clinicalInstructions: charge.clinicalInstructions }),
          ...(charge.coveredNotes && { coveredNotes: charge.coveredNotes }),
          ...(charge.includedItems && { includedItems: charge.includedItems }),
          ...(charge.additionalItems && { additionalItems: charge.additionalItems }),
        })) }),
      });
      toast.success(
        isProc
          ? `Post-operative ward placement saved for ${item.name}: ${selectedWard?.name || 'Ward'} (Bed ${cleanBed || finalBed}). Final admission follows procedure payment.`
          : `Placement and admission charges sent to cashier for ${item.name}: ${selectedWard?.name || 'Ward'} (Bed ${cleanBed || finalBed}). The bed is not reserved and admission is not final.`
      );
      onConfirmed?.();
      onClose();
    } catch (err) {
      toast.error(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
        'Failed to confirm placement for cashier'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinalizeAdmission = async (emergencyOverride = false) => {
    if (!admissionId) {
      toast.error('No admission record found for this patient');
      return;
    }
    if (emergencyOverride && !emergencyReason.trim()) {
      toast.error('Enter the clinical reason for this emergency admission');
      return;
    }
    setIsSubmitting(true);
    try {
      await confirmAdmission(admissionId, {
        emergencyOverride,
        ...(emergencyOverride && { emergencyReason: emergencyReason.trim() }),
      });
      toast.success(`${item.name} has been admitted to the ward.`);
      onConfirmed?.();
      onClose();
    } catch (error) {
      toast.error(
        error?.response?.data?.error ||
        error?.response?.data?.message ||
        'Failed to finalize admission'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelAdmission = () => {
    setShowCancelForm((isVisible) => !isVisible);
    setCancellationReasonCode('');
    setCancellationReason('');
  };

  const submitCancelAdmission = async () => {
    if (!admissionId) {
      toast.error('No admission record found for this patient');
      return;
    }
    if (!cancellationReasonCode) {
      toast.error('Select a reason for cancelling this admission');
      return;
    }
    const reason = cancellationReasonCode === 'patient_refusal'
      ? 'Patient refusal'
      : cancellationReason.trim();
    if (!reason) {
      toast.error('Enter a reason for cancelling this admission');
      return;
    }
    if (
      !window.confirm(
        `Cancel ${item.name}'s pending admission for: ${reason}?${
          cancellationReasonCode === 'patient_refusal'
            ? ' The patient will be returned to the doctor queue for re-verification.'
            : ''
        }`
      )
    ) {
      return;
    }

    setIsCancelling(true);
    try {
      await cancelAdmission(admissionId, {
        cancellationReasonCode,
        cancellationReason: reason,
      });
      toast.success(
        cancellationReasonCode === 'patient_refusal'
          ? 'Admission cancelled; patient returned to the doctor queue for re-verification'
          : 'Pending admission cancelled'
      );
      onConfirmed?.();
      onClose();
    } catch (err) {
      toast.error(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          'Failed to cancel pending admission'
      );
    } finally {
      setIsCancelling(false);
    }
  };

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
      <div className="w-full max-w-5xl mx-4 bg-base-100 rounded-2xl shadow-2xl border border-base-200 max-h-[94dvh] flex flex-col overflow-hidden">
        {/* HEADER */}
        <div className="p-5 sm:p-6 border-b border-base-200 flex justify-between items-center bg-gradient-to-r from-primary/10 via-base-100 to-base-100">
          <div className="flex items-center gap-3">
            <div className="bg-primary text-primary-content p-3 rounded-2xl shadow-sm">
              <FaHospital className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-base-content">
                {editMode ? 'Edit Admission Details' : isProc && paymentInfo.status === 'paid' ? 'Admit to a Ward' : 'Review Admission Placement'}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-base-content/60">
                {editMode
                  ? 'Update the admission reason before billing.'
                  : isProc && paymentInfo.status === 'paid'
                    ? 'Procedure payment is complete. Select the post-operative ward and bed to admit the patient.'
                    : 'Review the doctor’s plan and select a suitable ward and bed.'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-circle btn-sm">
            <FaTimes />
          </button>
        </div>

        {/* FORM */}
        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className="bg-base-200/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-base-content/70">Admitting Patient</span>
            <span className="text-sm font-bold text-base-content">{item.name}</span>
          </div>

          <section className="rounded-xl border border-base-200 p-4 space-y-3">
            <h3 className="text-sm font-bold">Admission details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-xs text-base-content/60">Patient / hospital ID</p>
                <p className="font-medium">{item.displayId || item.admission?.patientId || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-base-content/60">Admission initiated by</p>
                <p className="font-medium">
                  {loadingDoctorName
                    ? 'Loading doctor name...'
                    : admissionDoctorName
                      ? admissionDoctorName.startsWith('Dr.')
                        ? admissionDoctorName
                        : `Dr. ${admissionDoctorName}`
                      : doctorNameError || 'Not recorded'}
                </p>
              </div>
              <div>
                <p className="text-xs text-base-content/60">Admission requested</p>
                <p className="font-medium">
                  {item.admission?.admittedAt || item.admission?.createdAt
                    ? new Date(item.admission.admittedAt || item.admission.createdAt).toLocaleString()
                    : '—'}
                </p>
              </div>
            </div>

            {item.admission?.suggestedWardName && (
              <div className="rounded-lg border border-info/30 bg-info/5 p-3">
                <p className="text-xs font-semibold text-info">Cashier ward suggestion</p>
                <p className="mt-1 text-sm font-medium">{item.admission.suggestedWardName}</p>
                <p className="mt-1 text-xs text-base-content/70">
                  {editMode
                    ? 'This is only a billing suggestion and does not change the final ward or bed.'
                    : 'The nurse confirms a suitable placement for cashier billing. This is not a final admission and does not reserve the bed.'}
                </p>
              </div>
            )}

            {(editMode || item.admission?.reason) && (
              <div className="rounded-lg bg-base-200/40 p-3">
                <p className="text-xs font-semibold text-base-content/60">Reason / diagnosis</p>
                {editMode ? (
                  <textarea
                    value={editReason}
                    onChange={(event) => setEditReason(event.target.value)}
                    className="textarea textarea-bordered mt-2 w-full"
                    rows={3}
                    maxLength={500}
                    required
                    aria-label="Admission reason"
                  />
                ) : (
                  <p className="mt-1 whitespace-pre-wrap text-sm">{item.admission.reason}</p>
                )}
              </div>
            )}
          </section>

          {!editMode && item.admission?.consultationId && (
            <section className="rounded-xl border border-primary/20 bg-primary/[0.03] p-4 space-y-3">
              <h3 className="text-sm font-bold">Consultation documentation</h3>
              <AdmissionClinicalSummaryTab
                admission={item.admission}
                showAdmissionServices={!isProc}
              />
            </section>
          )}

          {!editMode && (
            isProc ? (
              <section className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                <h3 className="text-sm font-bold text-primary">Procedure package coverage</h3>
                <p className="mt-1 text-sm text-base-content/75">
                  The procedure package covers the post-operative stay. No additional admission service charges or billable days are required.
                  Blood products remain separate.
                </p>
              </section>
            ) : (
            <section className="rounded-xl border border-base-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">Admission services &amp; instructions</h3>
                  <p className="mt-1 text-xs text-base-content/60">
                    Review the doctor&apos;s selections, add or remove services, and set billable days for cashier.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={addAdmissionCharge}
                  disabled={loadingServiceCharges}
                >
                  Add service
                </button>
              </div>
              {serviceChargesError && <p className="text-sm text-error">{serviceChargesError}</p>}
              {loadingServiceCharges && (
                <p className="text-sm text-base-content/60">Loading active admission service charges...</p>
              )}
              {selectedAdmissionCharges.length ? (
                <div className="space-y-3">
                  {selectedAdmissionCharges.map((charge, index) => {
                    const chargeId = String(charge.serviceChargeId || '');
                    const hasActiveOption = serviceCharges.some(
                      (service) => String(service.id || service._id) === chargeId
                    );
                    const unavailableExistingCharge = chargeId && !hasActiveOption;
                    const availableCharges = serviceCharges.filter((service) => {
                      const id = String(service.id || service._id);
                      return !selectedAdmissionCharges.some(
                        (selected, selectedIndex) =>
                          selectedIndex !== index &&
                          String(selected.serviceChargeId || '') === id
                      );
                    });

                    return (
                      <article key={charge._id || charge.serviceChargeId || `new-${index}`} className="rounded-lg border border-base-200 p-3 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_7rem_auto] items-end gap-3">
                          <label className="form-control min-w-0 flex-1">
                            <span className="label-text mb-1 text-xs">Admission service</span>
                            <select
                              className="select select-bordered select-sm w-full"
                              value={chargeId || (charge.name ? '__existing_custom__' : '')}
                              onChange={(event) => handleAdmissionChargeChange(index, event.target.value)}
                              required
                              aria-label={`Admission service ${index + 1}`}
                            >
                              <option value="" disabled>Select a service charge</option>
                              {!chargeId && charge.name && (
                                <option value="__existing_custom__">{charge.name} (existing plan item)</option>
                              )}
                              {unavailableExistingCharge && (
                                <option value={chargeId}>{charge.name || 'Existing service'} (existing)</option>
                              )}
                              {availableCharges.map((service) => {
                                const id = String(service.id || service._id);
                                return (
                                  <option key={id} value={id}>
                                    {service.service} — ₦{Number(service.amount ?? service.price ?? 0).toLocaleString()}
                                  </option>
                                );
                              })}
                            </select>
                          </label>
                          <label className="form-control">
                            <span className="label-text mb-1 text-xs">Billable days</span>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              className="input input-bordered input-sm"
                              value={charge.billingDays ?? ''}
                              onChange={(event) => updateAdmissionChargeDays(index, event.target.value)}
                              required
                              aria-label={`Billable days for ${charge.name || `service ${index + 1}`}`}
                            />
                          </label>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm text-error self-end"
                            onClick={() => removeAdmissionCharge(index)}
                            aria-label={`Remove admission service ${index + 1}`}
                          >
                            Remove
                          </button>
                        </div>
                        <p className="text-xs text-base-content/60">
                          ₦{Number(charge.amount || 0).toLocaleString()} per day ×{' '}
                          {Number(charge.billingDays) > 0 ? Number(charge.billingDays) : '—'} days ={' '}
                          <span className="font-semibold text-base-content">
                            ₦{(
                              (Number(charge.amount) || 0) *
                              (Number(charge.billingDays) > 0 ? Number(charge.billingDays) : 0)
                            ).toLocaleString()}
                          </span>
                        </p>
                        {charge.clinicalInstructions && (
                          <p className="whitespace-pre-wrap text-xs text-base-content/70">
                            <span className="font-medium">Doctor&apos;s instructions: </span>
                            {charge.clinicalInstructions}
                          </p>
                        )}
                      </article>
                    );
                  })}
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-primary/5 px-3 py-2 text-sm">
                    <span className="font-medium">Estimated admission services</span>
                    <strong>
                      ₦{selectedAdmissionCharges.reduce(
                        (total, charge) =>
                          total +
                          (Number(charge.amount) || 0) *
                            (Number(charge.billingDays) > 0 ? Number(charge.billingDays) : 0),
                        0
                      ).toLocaleString()}
                    </strong>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-base-content/60">No admission services selected. Add charges if needed.</p>
              )}
            </section>
            )
          )}

          {item.admission?.antenatalId && (
            <section className="rounded-xl border border-secondary/30 bg-secondary/5 p-4 space-y-3">
              <h3 className="text-sm font-bold">Antenatal clinical information for placement review</h3>
              {antenatalRecord ? (
                <div className="space-y-3">
                  {[
                    ['Complaints and diagnosis', [
                      ...(antenatalRecord.complaints || []),
                      ...(antenatalRecord.complaint || antenatalRecord.diagnosis
                        ? [{
                            complaint: antenatalRecord.complaint,
                            complaintHistory: antenatalRecord.complaintHistory,
                            diagnosis: antenatalRecord.diagnosis,
                          }]
                        : []),
                    ]],
                    ['Present pregnancy history', antenatalRecord.presentPregnancyHistories],
                    ['Medical history', antenatalRecord.medicalHistories],
                    ['Family history', antenatalRecord.familyHistories],
                    ['Obstetric history', antenatalRecord.obstetricHistories],
                    ['Routine tests', antenatalRecord.routineTest],
                    ['Antenatal examinations', antenatalRecord.anteNatalExamination],
                  ].map(([title, source]) => {
                    const records = Array.isArray(source) ? source : source ? [source] : [];
                    const visibleRecords = records.filter((record) =>
                      record && Object.values(record).some((value) =>
                        value !== null && value !== undefined && String(value).trim() !== ''
                      )
                    );
                    if (!visibleRecords.length) return null;
                    return (
                      <div key={title} className="rounded-lg bg-base-100/80 p-3">
                        <h4 className="text-xs font-semibold">{title}</h4>
                        <div className="mt-2 space-y-2">
                          {visibleRecords.map((record, index) => (
                            <dl key={record._id || index} className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                              {Object.entries(record)
                                .filter(([key, value]) =>
                                  !['_id', 'id', '__v', 'createdAt', 'updatedAt'].includes(key) &&
                                  value !== null && value !== undefined && String(value).trim() !== ''
                                )
                                .map(([key, value]) => (
                                  <div key={key}>
                                    <dt className="capitalize text-base-content/50">{key.replace(/([A-Z])/g, ' $1')}</dt>
                                    <dd className="whitespace-pre-wrap font-medium text-base-content/80">
                                      {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                                    </dd>
                                  </div>
                                ))}
                            </dl>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-base-content/60">
                  {loadingOrders ? 'Loading the selected antenatal visit...' : ordersError || 'Antenatal visit details are unavailable.'}
                </p>
              )}
            </section>
          )}

          {item.admission?.antenatalId && (
            <section className="rounded-xl border border-base-200 p-4 space-y-3">
              <h3 className="text-sm font-bold">
                {item.admission?.antenatalId ? 'Antenatal orders for this admission' : 'Consultation orders for this admission'}
              </h3>
              {loadingOrders && <p className="text-sm text-base-content/60">Loading related orders...</p>}
              {ordersError && <p className="text-sm text-error">{ordersError}</p>}

              {prescriptions.map((prescription, index) => (
                <article key={prescription._id || prescription.id || index} className="rounded-lg bg-base-200/40 p-3">
                  <p className="text-xs font-semibold uppercase text-base-content/60">
                    Prescription{prescription.status ? ` · ${prescription.status}` : ''}
                  </p>
                  {(prescription.medications || []).map((medication, medicationIndex) => (
                    <div key={`${medication.inventoryId || medication.drugName}-${medicationIndex}`} className="mt-2 text-sm">
                      <p className="font-medium">{medication.drugName || 'Medication'}</p>
                      <p className="text-xs text-base-content/70">
                        {[
                          medication.dosage || (
                            medication.dosageAmount
                              ? `${medication.dosageAmount} ${medication.dosageUnit || ''}`.trim()
                              : ''
                          ),
                          medication.frequency,
                          medication.duration,
                          medication.route,
                        ].filter(Boolean).join(' · ') || 'No regimen details'}
                      </p>
                      {medication.instructions && (
                        <p className="text-xs text-base-content/70">Instructions: {medication.instructions}</p>
                      )}
                    </div>
                  ))}
                </article>
              ))}

              {investigations.map((investigation, index) => {
                const testNames = (investigation.tests || [])
                  .map((test) => typeof test === 'string' ? test : test?.name || test?.code)
                  .filter(Boolean);
                return (
                  <article key={investigation._id || investigation.id || index} className="rounded-lg bg-base-200/40 p-3">
                    <p className="text-xs font-semibold uppercase text-base-content/60">
                      {investigation.type || 'Investigation'}
                      {investigation.status ? ` · ${investigation.status}` : ''}
                    </p>
                    <p className="mt-1 text-sm font-medium">
                      {testNames.length ? testNames.join(', ') : investigation.name || 'No test details'}
                    </p>
                    {investigation.notes && <p className="mt-1 text-xs text-base-content/70">{investigation.notes}</p>}
                  </article>
                );
              })}

              {!loadingOrders && !ordersError && prescriptions.length === 0 && investigations.length === 0 && (
                <p className="text-sm text-base-content/60">No related prescriptions, laboratory tests, or scans were recorded.</p>
              )}
            </section>
          )}

          {/* PROCEDURE COVERAGE NOTICE */}
          {!editMode && isProc && (
            <div className="bg-primary/10 border border-primary/20 rounded-xl p-3 flex items-start gap-2.5">
              <FaHospital className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="text-xs">
                <span className="font-bold text-primary">Surgical Procedure Recovery:</span>
                <p className="text-base-content/80 mt-0.5">
                  Procedure: <span className="font-semibold">{item.admission.procedureName || 'Surgical Procedure'}</span>.
                  The inpatient ward stay is covered by the procedure fee package (blood bank separate). Assign ward and bed to complete admission.
                </p>
              </div>
            </div>
          )}

          {/* PAYMENT STATUS ALERTS */}
          {!editMode && (() => {
            const labelPrefix = isProc ? 'Procedure Package' : 'Admission';
            return (
              <>
                {paymentInfo.status === 'paid' && (
                  <div className="alert alert-success text-xs py-2.5 rounded-xl border border-success/20">
                    <div>
                      <span className="font-bold">
                        {isProc ? 'Procedure Package Paid in Full' : 'Admission Bill Paid in Full'}
                      </span>
                      {paymentInfo.totalAmount > 0 && (
                        <span className="block text-[11px] opacity-90 mt-0.5">
                          Total amount confirmed: ₦{paymentInfo.totalAmount.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {paymentInfo.status === 'partial' && (
                  <div className="alert alert-info text-xs py-2.5 rounded-xl border border-info/20">
                    <div>
                      <span className="font-bold">
                        {isProc ? 'Procedure Package Partial Payment Received' : 'Partial Payment Received'}
                      </span>
                      <span className="block text-[11px] opacity-90 mt-0.5">
                        Paid: ₦{paymentInfo.paidAmount.toLocaleString()} of ₦
                        {paymentInfo.totalAmount.toLocaleString()} (Remaining: ₦
                        {paymentInfo.outstandingAmount.toLocaleString()}). The placement can be sent to cashier; final admission follows payment unless this is an emergency.
                      </span>
                    </div>
                  </div>
                )}

                {paymentInfo.status === 'unpaid' && (
                  <div className="alert alert-warning text-xs py-2.5 rounded-xl border border-warning/20">
                    <div>
                      <span className="font-bold">
                        {isProc ? 'Procedure Package Awaiting Payment' : 'Awaiting Payment'}
                      </span>
                      <span className="block text-[11px] opacity-90 mt-0.5">
                        {isProc ? 'Procedure package amount' : 'Billed amount'}: ₦
                        {paymentInfo.totalAmount > 0
                          ? paymentInfo.totalAmount.toLocaleString()
                          : 'Pending'}
                        {isProc
                          ? '. Choose the post-operative ward and bed; the patient will be admitted after payment.'
                          : '. Confirm the proposed placement for cashier billing; this does not admit the patient.'}
                      </span>
                    </div>
                  </div>
                )}

                {paymentInfo.status === 'unbilled' && (
                  <div className="alert alert-warning text-xs py-2.5 rounded-xl border border-warning/20">
                    <div>
                      <span className="font-bold">{labelPrefix} Not Yet Billed</span>
                      <span className="block text-[11px] opacity-90 mt-0.5">
                        {isProc
                          ? 'No procedure bill has been submitted to Cashier or HMO yet. Choose the post-operative ward and bed; the selected placement will be saved while payment is arranged.'
                          : 'No bill has been submitted to Cashier or HMO yet. Confirm a suitable proposed placement so cashier can prepare the bill.'}
                      </span>
                    </div>
                  </div>
                )}
              </>
            );
          })()}

          {/* WARD SELECTION */}
          {!editMode && (
          <>
          <div className="form-control w-full">
            <div className="flex justify-between items-center mb-1">
              <label className="label p-0">
                <span className="label-text font-medium">Select Inpatient Ward *</span>
              </label>
              {selectedWard && (
                <span
                  className={`badge badge-sm font-semibold ${
                    isFull
                      ? 'badge-error text-error-content'
                      : availableBeds.length > 0
                      ? 'badge-success text-success-content'
                      : 'badge-ghost'
                  }`}
                >
                  {isFull
                    ? 'Ward Full (0 beds)'
                    : capacity > 0
                    ? `${availableBeds.length} of ${capacity} beds available`
                    : 'Active Ward'}
                </span>
              )}
            </div>
            <select
              className="select select-bordered w-full"
              value={wardId}
              onChange={(e) => handleWardChange(e.target.value)}
              disabled={loadingData}
              required
            >
              <option value="" disabled>
                {loadingData ? 'Loading wards...' : 'Choose a ward'}
              </option>
              {wards.map((ward) => (
                <option key={ward.id || ward._id} value={ward.id || ward._id}>
                  {ward.name}
                  {ward.occupancy ? ` (${ward.occupancy} Total Capacity)` : ''}
                </option>
              ))}
            </select>
            {!loadingData && wards.length === 0 && (
              <span className="text-error text-xs mt-1">
                No wards found. Create one first in Settings.
              </span>
            )}
          </div>

          {/* BED PICKING */}
          {selectedWard && (
            <div className="space-y-2 pt-1">
              <div className="flex justify-between items-center">
                <label className="label p-0">
                  <span className="label-text font-medium flex items-center gap-1.5">
                    <FaBed className="text-primary w-3.5 h-3.5" />
                    Assign Bed *
                  </span>
                </label>
                {capacity > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomBed(!isCustomBed);
                      if (!isCustomBed) setSelectedBed('');
                    }}
                    className="text-xs text-primary hover:underline font-medium"
                  >
                    {isCustomBed ? '← Choose from available beds' : 'Enter custom bed code'}
                  </button>
                )}
              </div>

              {isFull && !isCustomBed && (
                <div className="alert alert-error text-xs py-2 rounded-xl flex items-center gap-2">
                  <FaExclamationTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    This ward is at full capacity (all {capacity} beds are occupied). Select another ward or enter a specialized bed.
                  </span>
                </div>
              )}

              {/* DROPDOWN BED PICKER (WHEN CAPACITY CONFIGURED AND NOT CUSTOM) */}
              {!isCustomBed && capacity > 0 ? (
                <div className="space-y-1">
                  <select
                    className="select select-bordered w-full"
                    value={selectedBed}
                    onChange={handleBedSelectChange}
                    required
                  >
                    <option value="">-- Pick an available bed --</option>
                    {availableBeds.length > 0 && (
                      <optgroup label={`Available Beds (${availableBeds.length})`}>
                        {availableBeds.map((bed) => (
                          <option key={bed} value={bed}>
                            ✓ {bed} (Available)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {occupiedList.length > 0 && (
                      <optgroup label={`Occupied Beds (${occupiedList.length})`}>
                        {occupiedList.map((occ) => (
                          <option key={occ.bed} value={occ.bed} disabled>
                            ✕ {occ.bed} (Occupied - {occ.patientName})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="__custom__">+ Enter custom bed identifier...</option>
                  </select>
                  <span className="text-[11px] text-base-content/60 block mt-1">
                    {isProc && paymentInfo.status === 'paid'
                      ? 'The patient will be admitted directly to this ward and bed after payment verification.'
                      : 'This proposed bed is not reserved. Availability will be checked again when the patient is finally admitted.'}
                  </span>
                </div>
              ) : (
                /* MANUAL INPUT (WHEN CUSTOM MODE OR WARD CAPACITY NOT CONFIGURED) */
                <div className="space-y-1">
                  <input
                    type="text"
                    placeholder="e.g. Bed 4, B12, ICU-02"
                    className="input input-bordered w-full"
                    value={isCustomBed ? customBedInput : selectedBed}
                    onChange={(e) => {
                      if (isCustomBed) {
                        setCustomBedInput(e.target.value);
                      } else {
                        setSelectedBed(e.target.value);
                      }
                    }}
                    required
                  />
                  {occupiedList.length > 0 && (
                    <div className="text-[11px] text-base-content/60 mt-1">
                      <span className="font-semibold">Currently occupied:</span>{' '}
                      {occupiedList.map((o) => o.bed).join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          </>
          )}

          {/* FOOTER ACTIONS */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3 pt-3 border-t border-base-200">
            {!editMode && (
              <button
                type="button"
                className="btn btn-outline btn-error"
                onClick={handleCancelAdmission}
                disabled={isSubmitting || isCancelling}
              >
                {showCancelForm ? 'Keep Admission' : 'Cancel Admission'}
              </button>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onClose}
                disabled={isSubmitting || isCancelling}
              >
                Close
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSubmitting || isCancelling || (!editMode && (showCancelForm || loadingData || (isFull && !isCustomBed && !customBedInput)))}
              >
                {isSubmitting ? (
                  <>
                    <span className="loading loading-spinner loading-xs" />
                    {editMode
                      ? 'Saving...'
                      : isProc && paymentInfo.status === 'paid'
                        ? 'Admitting patient...'
                        : 'Saving placement...'}
                  </>
                ) : (
                  editMode
                    ? 'Save Admission Changes'
                    : isProc && paymentInfo.status === 'paid'
                      ? 'Admit to Selected Ward'
                    : item.admission?.placementConfirmedAt
                      ? 'Update Placement for Cashier'
                      : 'Confirm Placement for Cashier'
                )}
              </button>
            </div>
          </div>
          {!editMode && !isProc && item.admission?.placementConfirmedAt && (
            <section className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
              <div>
                <h3 className="text-sm font-bold text-base-content">Final admission</h3>
                <p className="text-xs text-base-content/60">
                  The selected bed is only proposed until admission is finalized. Current payment status: {paymentInfo.status}.
                </p>
              </div>
              {paymentInfo.status === 'paid' ? (
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() => handleFinalizeAdmission(false)}
                  disabled={isSubmitting || isCancelling}
                >
                  {isSubmitting ? <span className="loading loading-spinner loading-xs" /> : null}
                  Admit Patient
                </button>
              ) : (
                <>
                  {!showEmergencyForm ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-warning btn-sm"
                      onClick={() => setShowEmergencyForm(true)}
                      disabled={isSubmitting || isCancelling}
                    >
                      Emergency Admit Without Payment
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <textarea
                        aria-label="Emergency admission reason"
                        value={emergencyReason}
                        onChange={(event) => setEmergencyReason(event.target.value)}
                        placeholder="Document why this patient must be admitted before payment"
                        className="textarea textarea-bordered w-full"
                        rows={3}
                        maxLength={500}
                        disabled={isSubmitting}
                        required
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setShowEmergencyForm(false);
                            setEmergencyReason('');
                          }}
                          disabled={isSubmitting}
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          className="btn btn-warning btn-sm"
                          onClick={() => handleFinalizeAdmission(true)}
                          disabled={isSubmitting || !emergencyReason.trim()}
                        >
                          {isSubmitting ? <span className="loading loading-spinner loading-xs" /> : null}
                          Confirm Emergency Admission
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
          {showCancelForm && !editMode && (
            <section className="space-y-3 rounded-xl border border-error/30 bg-error/5 p-4">
              <div>
                <h3 className="text-sm font-bold text-base-content">Reason for cancellation</h3>
                <p className="text-xs text-base-content/60">
                  A reason is required and will be saved with the cancelled admission.
                </p>
              </div>
              <select
                aria-label="Admission cancellation reason"
                value={cancellationReasonCode}
                onChange={(event) => {
                  setCancellationReasonCode(event.target.value);
                  setCancellationReason('');
                }}
                className="select select-bordered w-full"
                disabled={isCancelling}
                required
              >
                <option value="">Select a reason</option>
                <option value="patient_refusal">Patient refusal</option>
                <option value="other">Other reason</option>
              </select>
              {cancellationReasonCode === 'patient_refusal' && (
                <div className="alert alert-info py-2 text-xs">
                  Patient refusal will return the patient to the doctor&apos;s incoming queue for re-verification.
                </div>
              )}
              {cancellationReasonCode === 'other' && (
                <textarea
                  aria-label="Other admission cancellation reason"
                  value={cancellationReason}
                  onChange={(event) => setCancellationReason(event.target.value)}
                  placeholder="Enter the reason for cancellation"
                  className="textarea textarea-bordered w-full"
                  rows={3}
                  maxLength={500}
                  disabled={isCancelling}
                  required
                />
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  className="btn btn-error btn-sm"
                  onClick={submitCancelAdmission}
                  disabled={
                    isCancelling ||
                    !cancellationReasonCode ||
                    (cancellationReasonCode === 'other' && !cancellationReason.trim())
                  }
                >
                  {isCancelling ? (
                    <>
                      <span className="loading loading-spinner loading-xs" /> Cancelling...
                    </>
                  ) : (
                    'Confirm Cancellation'
                  )}
                </button>
              </div>
            </section>
          )}
        </form>
      </div>
    </div>
  );
};

export default ConfirmAdmissionModal;

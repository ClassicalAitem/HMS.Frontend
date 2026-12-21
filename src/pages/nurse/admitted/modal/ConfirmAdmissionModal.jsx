import React, { useEffect, useMemo, useState } from 'react';
import { FaTimes, FaChevronDown, FaCheck, FaTrash, FaMinus, FaPlus } from 'react-icons/fa';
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
import { getPrescriptionByPatientId, getPrescriptionsByAntenatalId } from '@/services/api/prescriptionsAPI';
import { getInvestigationsByAntenatalId } from '@/services/api/investigationRequestAPI';
import { getAnteNatalRecordByPatientId } from '@/services/api/anteNatalAPI';
import { usersAPI } from '@/services/api/usersAPI';
import AdmissionClinicalSummaryTab from '@/components/admitted/AdmissionClinicalSummaryTab';
import { EMPTY_BED_INFO, getWardBedInfo, normalizeBed } from '@/utils/wardBeds';

// Module-level cache so wards and active admissions persist across opens and do not re-block UI
let memoryCachedWards = [];
let memoryCachedAdmissions = [];

const formatNaira = (value) => `₦${(Number(value) || 0).toLocaleString()}`;
const getWardKey = (ward) => String(ward?.id || ward?._id || '');
const chargeLineTotal = (charge) =>
  (Number(charge.amount) || 0) * (Number(charge.billingDays) > 0 ? Number(charge.billingDays) : 0);
const personName = (person) =>
  person ? `${person.firstName || ''} ${person.lastName || ''}`.trim() : '';

const StepStrip = ({ steps, current }) => (
  <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm">
    {steps.map((label, index) => {
      const state = index < current ? 'done' : index === current ? 'current' : 'todo';
      return (
        <li key={label} className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
              state === 'done'
                ? 'bg-primary text-primary-content'
                : state === 'current'
                  ? 'border-2 border-primary text-primary'
                  : 'border border-base-300 text-base-content/40'
            }`}
          >
            {state === 'done' ? <FaCheck className="h-2.5 w-2.5" /> : index + 1}
          </span>
          <span className={state === 'todo' ? 'text-base-content/40' : 'font-medium text-base-content'}>
            {label}
          </span>
          {index < steps.length - 1 && <span className="h-px w-4 bg-base-300 sm:w-8" />}
        </li>
      );
    })}
  </ol>
);

const Section = ({ id, title, summary, openSection, onToggle, children }) => {
  const isOpen = openSection === id;
  return (
    <section className="rounded-xl border border-base-200 bg-base-100">
      <button
        type="button"
        onClick={() => onToggle(isOpen ? null : id)}
        aria-expanded={isOpen}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-base-content">{title}</p>
          {!isOpen && summary && <p className="truncate text-sm text-base-content/60">{summary}</p>}
        </div>
        <FaChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-base-content/50 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && <div className="border-t border-base-200 p-4">{children}</div>}
    </section>
  );
};

const StatusNote = ({ tone = 'neutral', title, children }) => {
  const dot = { success: 'bg-success', warning: 'bg-warning', error: 'bg-error', neutral: 'bg-base-content/40' }[tone];
  return (
    <div className="flex items-start gap-3 rounded-xl bg-base-200/60 px-4 py-3">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-base-content">{title}</p>
        {children && <p className="text-base-content/70">{children}</p>}
      </div>
    </div>
  );
};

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
  // Medicines from the doctor's prescription that go into the first deposit.
  const [depositMeds, setDepositMeds] = useState({ count: 0, unconfirmed: 0 });
  // 'form' is the normal screen; 'cancel' and 'emergency' replace it with a single focused task.
  const [mode, setMode] = useState('form');
  const [cancellationReasonCode, setCancellationReasonCode] = useState('');
  const [cancellationReason, setCancellationReason] = useState('');
  const [editReason, setEditReason] = useState('');
  const [admissionDoctorName, setAdmissionDoctorName] = useState(embeddedDoctorName);
  const [doctorNameError, setDoctorNameError] = useState('');
  const [loadingDoctorName, setLoadingDoctorName] = useState(false);
  const [openSection, setOpenSection] = useState(null);

  const admissionId = item?.admission?._id || item?.admission?.id;
  const paymentInfo = item?.paymentInfo || {
    status: item?.admission?.isBilled ? 'unpaid' : 'unbilled',
    totalAmount: 0,
    paidAmount: 0,
    outstandingAmount: 0,
  };
  const isProc = isProcedureLinked || Boolean(paymentInfo.isProcedureCovered);
  const isPaid = paymentInfo.status === 'paid';
  const hasPlacement = Boolean(item?.admission?.placementConfirmedAt);
  const waiver = item?.admission?.paymentWaiver || null;
  const waiverApproved = waiver?.status === 'approved';
  const pharmacyStatus = item?.admission?.pharmacyCheckStatus;
  const withPharmacy = !isProc && pharmacyStatus === 'pending';
  // Where this admission is in the nurse's job:
  // setup   -> pick services + bed and send to cashier
  // waiting -> sent, waiting for the deposit to be paid
  // ready   -> paid, nurse can admit
  // direct  -> procedure already paid, pick a bed and admit straight away
  const stage = editMode
    ? 'edit'
    : isProc && isPaid
      ? 'direct'
      : !hasPlacement
        ? 'setup'
        : isPaid || waiverApproved
          ? 'ready'
          : 'waiting';
  // Admissions with medicines go to the pharmacist before the cashier.
  const needsPharmacy = !isProc && (
    pharmacyStatus === 'pending' ||
    pharmacyStatus === 'confirmed' ||
    (stage === 'setup' && depositMeds.unconfirmed > 0)
  );
  // Once the cashier has billed (or the deposit is paid) the services can no longer change.
  const servicesLocked = Boolean(item?.admission?.isBilled || item?.admission?.billId || isPaid);

  useEffect(() => {
    const admission = item?.admission;
    if (!isOpen || editMode || isProc || !admission?.patientId) {
      setDepositMeds({ count: 0, unconfirmed: 0 });
      return undefined;
    }
    let active = true;
    const relId = (value) => String(value?._id || value?.id || value || '');
    const links = {
      admissionId: relId(admission._id || admission.id),
      consultationId: relId(admission.consultationId),
      antenatalId: relId(admission.antenatalId),
    };
    getPrescriptionByPatientId(admission.patientId)
      .then((response) => {
        const raw = response?.data ?? response ?? [];
        const list = Array.isArray(raw) ? raw : raw?.prescriptions ?? [];
        const linked = list.filter((p) => {
          if (String(p.dependantId || '') !== String(admission.dependantId || '')) return false;
          if (p.wardRoundId || p.surgeryId || p.isBilled) return false;
          if (String(p.status || '').toLowerCase() === 'cancelled') return false;
          if (!Array.isArray(p.medications) || !p.medications.length) return false;
          return (
            (links.admissionId && relId(p.admissionId) === links.admissionId) ||
            (links.consultationId && relId(p.consultationId) === links.consultationId) ||
            (links.antenatalId && relId(p.antenatalId) === links.antenatalId)
          );
        });
        if (active) {
          setDepositMeds({
            count: linked.reduce((sum, p) => sum + p.medications.length, 0),
            unconfirmed: linked.filter((p) => !p.pharmacistId).length,
          });
        }
      })
      .catch(() => active && setDepositMeds({ count: 0, unconfirmed: 0 }));
    return () => {
      active = false;
    };
  }, [isOpen, editMode, isProc, item?.admission]);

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
            'Could not load the list of admission services.'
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
      setMode('form');
      setCancellationReasonCode('');
      setCancellationReason('');
      setEmergencyReason('');
    }
  }, [isOpen]);

  // Open the section the nurse has to act on; everything else starts folded.
  useEffect(() => {
    if (!isOpen) return;
    if (stage === 'setup') setOpenSection(isProc ? 'bed' : 'services');
    else if (stage === 'direct') setOpenSection('bed');
    else setOpenSection(null);
  }, [isOpen, admissionId, stage, isProc]);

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

  // Prefill the saved placement or the cashier's ward suggestion; the nurse can change it.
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
      setWardId(getWardKey(matchedWard));
    } else if (wards.length === 1) {
      setWardId(getWardKey(wards[0]));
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
    return wards.find((w) => getWardKey(w) === String(wardId)) || null;
  }, [wards, wardId]);

  const currentAdmissionId = String(admissionId || '');
  const wardBedInfo = useMemo(() => {
    const info = new Map();
    wards.forEach((ward) => {
      info.set(getWardKey(ward), getWardBedInfo(ward, allAdmissions, currentAdmissionId));
    });
    return info;
  }, [wards, allAdmissions, currentAdmissionId]);

  const { capacity, beds, occupiedList, isFull } = wardBedInfo.get(String(wardId)) || EMPTY_BED_INFO;

  const depositTotal = selectedAdmissionCharges.reduce((total, charge) => total + chargeLineTotal(charge), 0);

  // Has the nurse changed the ward, bed or services since they were last sent to the cashier?
  const savedSnapshot = useMemo(() => {
    const adm = item?.admission || {};
    return JSON.stringify({
      ward: String(adm.placementWardId || ''),
      bed: normalizeBed(adm.placementBedNumber),
      charges: isProc
        ? []
        : (adm.admissions || []).map((c) => [String(c.serviceChargeId || c.name || ''), Math.max(1, Number(c.billingDays) || 1)]),
    });
  }, [item?.admission, isProc]);
  const currentSnapshot = JSON.stringify({
    ward: String(wardId || ''),
    bed: normalizeBed(isCustomBed ? customBedInput : selectedBed),
    charges: isProc
      ? []
      : selectedAdmissionCharges.map((c) => [String(c.serviceChargeId || c.name || ''), Number(c.billingDays)]),
  });
  const hasChanges = hasPlacement && savedSnapshot !== currentSnapshot;

  // When ward changes, reset bed choice
  const handleWardChange = (newWardId) => {
    setWardId(newWardId);
    setSelectedBed('');
    setIsCustomBed(false);
    setCustomBedInput('');
  };

  const handleAdmissionChargeChange = (index, serviceChargeId) => {
    const charge = serviceCharges.find(
      (service) => String(service.id || service._id) === String(serviceChargeId)
    );
    if (!charge) return;

    const duplicate = selectedAdmissionCharges.some(
      (selected, selectedIndex) =>
        selectedIndex !== index &&
        String(selected.serviceChargeId || '') === String(serviceChargeId)
    );
    if (duplicate) {
      toast.error('This service is already on the list.');
      return;
    }

    setSelectedAdmissionCharges((current) => current.map((selected, selectedIndex) => (
      selectedIndex === index
        ? {
            ...selected,
            name: charge.service,
            amount: charge.isBillable === false
              ? 0
              : Number(charge.amount ?? charge.price ?? 0),
            serviceChargeId,
            billingDays: Math.max(1, Number(selected.billingDays) || 1),
            clinicalInstructions: selected.serviceChargeId === serviceChargeId
              ? selected.clinicalInstructions
              : '',
          }
        : selected
    )));
  };

  const addAdmissionCharge = () => {
    setSelectedAdmissionCharges((current) => [
      ...current,
      { name: '', amount: 0, serviceChargeId: '', billingDays: 1 },
    ]);
  };

  const removeAdmissionCharge = (index) => {
    setSelectedAdmissionCharges((current) => current.filter((_, chargeIndex) => chargeIndex !== index));
  };

  const updateAdmissionChargeDays = (index, value) => {
    setSelectedAdmissionCharges((current) => current.map((charge, chargeIndex) => (
      chargeIndex === index
        ? { ...charge, billingDays: value === '' ? '' : Number(value) }
        : charge
    )));
  };

  const stepAdmissionChargeDays = (index, delta) => {
    setSelectedAdmissionCharges((current) => current.map((charge, chargeIndex) => (
      chargeIndex === index
        ? { ...charge, billingDays: Math.max(1, (Number(charge.billingDays) || 1) + delta) }
        : charge
    )));
  };

  if (!isOpen || !item) return null;

  const prescriptions = consultationOrders.prescriptions;
  const investigations = consultationOrders.investigations;
  const doctorLabel = loadingDoctorName
    ? 'Loading doctor...'
    : admissionDoctorName
      ? admissionDoctorName.startsWith('Dr.')
        ? admissionDoctorName
        : `Dr. ${admissionDoctorName}`
      : doctorNameError || 'Doctor not recorded';
  const requestedAt = item.admission?.admittedAt || item.admission?.createdAt;
  const chosenBed = (isCustomBed ? customBedInput : selectedBed).trim();

  // Checks the ward and bed the nurse picked. Returns the bed to send, or null after showing an error.
  const validatePlacement = () => {
    if (!admissionId) {
      toast.error('No admission record found for this patient');
      return null;
    }
    if (!wardId) {
      toast.error('Choose a ward');
      setOpenSection('bed');
      return null;
    }
    if (!chosenBed) {
      toast.error('Choose a bed');
      setOpenSection('bed');
      return null;
    }
    const isAlreadyOccupied = occupiedList.some((o) => normalizeBed(o.bed) === normalizeBed(chosenBed));
    if (isAlreadyOccupied) {
      toast.error(`${chosenBed} is already taken. Choose another bed.`);
      setOpenSection('bed');
      return null;
    }
    if (!isProc && !servicesLocked) {
      if (selectedAdmissionCharges.some((charge) => !charge.serviceChargeId && !String(charge.name || '').trim())) {
        toast.error('Pick a service for every row, or remove the empty row.');
        setOpenSection('services');
        return null;
      }
      if (selectedAdmissionCharges.some((charge) =>
        !Number.isInteger(Number(charge.billingDays)) || Number(charge.billingDays) < 1
      )) {
        toast.error('Each service needs a whole number of days (1 or more).');
        setOpenSection('services');
        return null;
      }
    }
    return chosenBed.replace(/^bed\s*/i, '') || chosenBed;
  };

  const sendPlacement = (bedNumber) =>
    confirmAdmissionPlacement(admissionId, {
      wardId,
      bedNumber,
      ...(!isProc && !servicesLocked && {
        admissions: selectedAdmissionCharges.map((charge) => ({
          name: String(charge.name || '').trim(),
          amount: Number(charge.amount) || 0,
          ...(charge.serviceChargeId && { serviceChargeId: String(charge.serviceChargeId) }),
          coverageDays: Math.max(1, Number(charge.coverageDays) || 1),
          billingDays: Number(charge.billingDays),
          ...(charge.clinicalInstructions && { clinicalInstructions: charge.clinicalInstructions }),
          ...(charge.coveredNotes && { coveredNotes: charge.coveredNotes }),
          ...(charge.includedItems && { includedItems: charge.includedItems }),
          ...(charge.additionalItems && { additionalItems: charge.additionalItems }),
        })),
      }),
    });

  const apiError = (error, fallback) =>
    error?.response?.data?.error || error?.response?.data?.message || fallback;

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
        toast.success('Admission updated');
        onAdmissionUpdated?.(updatedAdmission);
        onClose();
      } catch (error) {
        toast.error(apiError(error, 'Failed to update admission'));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Pressing Enter on the "ready" screen must never admit by accident.
    if (stage === 'ready' || (stage === 'waiting' && !hasChanges)) return;

    const bedNumber = validatePlacement();
    if (!bedNumber) return;
    const wardName = selectedWard?.name || 'the ward';

    setIsSubmitting(true);
    try {
      if (stage === 'direct') {
        await confirmAdmission(admissionId, { wardId, bedNumber });
        toast.success(`${item.name} admitted to ${wardName}, Bed ${bedNumber}.`);
        onConfirmed?.();
        onClose();
        return;
      }

      const saved = await sendPlacement(bedNumber);
      const sentToPharmacy = (saved?.data ?? saved)?.pharmacyCheckStatus === 'pending';
      toast.success(
        isProc
          ? `Bed saved for ${item.name}. Admit after the procedure is paid.`
          : sentToPharmacy
            ? `Sent to the pharmacy to confirm medicine prices: ${wardName}, Bed ${bedNumber}.`
            : `Sent to cashier: ${wardName}, Bed ${bedNumber}.`
      );
      onConfirmed?.();
      onClose();
    } catch (err) {
      toast.error(apiError(err, 'Could not send to cashier'));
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
      toast.error('Write the reason this patient cannot wait for payment');
      return;
    }
    let bedNumber = null;
    if (hasChanges) {
      bedNumber = validatePlacement();
      if (!bedNumber) {
        setMode('form');
        return;
      }
    }
    setIsSubmitting(true);
    try {
      // Save a changed ward/bed first so the patient is admitted to the bed shown on screen.
      if (bedNumber) await sendPlacement(bedNumber);
      await confirmAdmission(admissionId, {
        emergencyOverride,
        ...(emergencyOverride && { emergencyReason: emergencyReason.trim() }),
      });
      toast.success(`${item.name} has been admitted.`);
      onConfirmed?.();
      onClose();
    } catch (error) {
      toast.error(apiError(error, 'Could not admit the patient'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitCancelAdmission = async () => {
    if (!admissionId) {
      toast.error('No admission record found for this patient');
      return;
    }
    if (!cancellationReasonCode) {
      toast.error('Choose a reason');
      return;
    }
    const reason = cancellationReasonCode === 'patient_refusal'
      ? 'Patient refusal'
      : cancellationReason.trim();
    if (!reason) {
      toast.error('Write the reason');
      return;
    }
    if (!window.confirm(`Cancel ${item.name}'s admission? Reason: ${reason}`)) {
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
          ? 'Admission cancelled. Patient sent back to the doctor.'
          : 'Admission cancelled'
      );
      onConfirmed?.();
      onClose();
    } catch (err) {
      toast.error(apiError(err, 'Could not cancel the admission'));
    } finally {
      setIsCancelling(false);
    }
  };

  const busy = isSubmitting || isCancelling;

  const steps = isProc
    ? ['Choose bed', 'Procedure paid', 'Admit']
    : needsPharmacy
      ? ['Services & bed', 'Pharmacy check', 'Cashier payment', 'Admit']
      : ['Services & bed', 'Cashier payment', 'Admit'];
  const lastStep = steps.length - 1;
  const currentStep = {
    setup: 0,
    waiting: withPharmacy ? 1 : needsPharmacy ? 2 : 1,
    ready: lastStep,
    direct: lastStep,
  }[stage] ?? 0;

  const instruction = {
    edit: 'Change the admission reason.',
    setup: isProc
      ? 'Choose a bed for after the procedure.'
      : needsPharmacy
        ? 'Choose the services and days, pick a bed, then send to the pharmacy.'
        : 'Choose the services and days, pick a bed, then send to the cashier.',
    waiting: withPharmacy
      ? 'Waiting for the pharmacist to confirm the medicine prices.'
      : 'Waiting for the patient to pay at the cashier.',
    ready: isPaid ? 'Deposit paid. You can admit the patient now.' : 'Approved without payment. You can admit the patient now.',
    direct: 'Procedure is paid. Choose a bed and admit.',
  }[stage];

  const renderPaymentNote = () => {
    if (stage === 'edit') return null;
    if (isProc) {
      return (
        <StatusNote
          tone={isPaid ? 'success' : 'neutral'}
          title={`Procedure: ${item.admission?.procedureName || 'Surgical procedure'}`}
        >
          The ward stay is covered by the procedure package (blood is billed separately).
          {!isPaid && ' The patient is admitted after the procedure is paid.'}
        </StatusNote>
      );
    }
    if (stage === 'ready' && !isPaid && waiverApproved) {
      return (
        <StatusNote tone="success" title="Approved without payment">
          {`Approved by ${waiver.approvedByName || 'the approver'}${waiver.approvedByRole ? ` (${String(waiver.approvedByRole).replace(/-/g, ' ')})` : ''}.`}
          {waiver.reason ? ` ${waiver.reason}` : ''}
        </StatusNote>
      );
    }
    if (stage === 'ready') {
      return (
        <StatusNote tone="success" title="Deposit paid">
          {paymentInfo.totalAmount > 0 ? `${formatNaira(paymentInfo.totalAmount)} received.` : null}
        </StatusNote>
      );
    }
    if (stage === 'waiting' && withPharmacy) {
      return (
        <StatusNote tone="neutral" title="With the pharmacist">
          The pharmacist is confirming the medicine quantities and prices. The cashier bills after that.
        </StatusNote>
      );
    }
    if (stage === 'waiting') {
      let detail = 'The cashier has not billed it yet.';
      if (paymentInfo.status === 'partial') {
        detail = `Paid ${formatNaira(paymentInfo.paidAmount)} of ${formatNaira(paymentInfo.totalAmount)}.`;
      } else if (paymentInfo.status === 'unpaid') {
        detail = paymentInfo.totalAmount > 0
          ? `${formatNaira(paymentInfo.totalAmount)} to pay.`
          : 'Bill sent, not paid yet.';
      }
      return <StatusNote tone="warning" title="Waiting for payment">{detail}</StatusNote>;
    }
    return null;
  };

  const renderDoctorRequest = () => (
    <div className="space-y-4">
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-base-content/60">Hospital ID</dt>
          <dd className="font-medium">{item.displayId || item.admission?.patientId || '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-base-content/60">Doctor</dt>
          <dd className="font-medium">{doctorLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-base-content/60">Requested</dt>
          <dd className="font-medium">{requestedAt ? new Date(requestedAt).toLocaleString() : '—'}</dd>
        </div>
      </dl>
      {item.admission?.reason && (
        <div>
          <p className="text-xs text-base-content/60">Reason</p>
          <p className="whitespace-pre-wrap text-sm">{item.admission.reason}</p>
        </div>
      )}
      {item.admission?.consultationId && (
        <AdmissionClinicalSummaryTab admission={item.admission} showAdmissionServices={false} />
      )}
      {item.admission?.antenatalId && renderAntenatalDetails()}
    </div>
  );

  const renderAntenatalDetails = () => (
    <div className="space-y-3">
      <p className="text-sm font-semibold">Antenatal visit</p>
      {antenatalRecord ? (
        [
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
            <div key={title} className="rounded-lg bg-base-200/50 p-3">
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
        })
      ) : (
        <p className="text-sm text-base-content/60">
          {loadingOrders ? 'Loading the antenatal visit...' : ordersError || 'Antenatal visit details are unavailable.'}
        </p>
      )}

      <p className="pt-1 text-sm font-semibold">Orders from this visit</p>
      {loadingOrders && <p className="text-sm text-base-content/60">Loading orders...</p>}
      {ordersError && <p className="text-sm text-error">{ordersError}</p>}
      {prescriptions.map((prescription, index) => (
        <div key={prescription._id || prescription.id || index} className="rounded-lg bg-base-200/50 p-3">
          <p className="text-xs font-semibold text-base-content/60">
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
        </div>
      ))}
      {investigations.map((investigation, index) => {
        const testNames = (investigation.tests || [])
          .map((test) => typeof test === 'string' ? test : test?.name || test?.code)
          .filter(Boolean);
        return (
          <div key={investigation._id || investigation.id || index} className="rounded-lg bg-base-200/50 p-3">
            <p className="text-xs font-semibold text-base-content/60">
              {investigation.type || 'Investigation'}
              {investigation.status ? ` · ${investigation.status}` : ''}
            </p>
            <p className="mt-1 text-sm font-medium">
              {testNames.length ? testNames.join(', ') : investigation.name || 'No test details'}
            </p>
            {investigation.notes && <p className="mt-1 text-xs text-base-content/70">{investigation.notes}</p>}
          </div>
        );
      })}
      {!loadingOrders && !ordersError && prescriptions.length === 0 && investigations.length === 0 && (
        <p className="text-sm text-base-content/60">No prescriptions, lab tests or scans recorded.</p>
      )}
    </div>
  );

  const renderServices = () => {
    if (servicesLocked) {
      return (
        <div className="space-y-2">
          <p className="text-sm text-base-content/60">
            The cashier has already billed these, so they can&apos;t be changed now.
          </p>
          {selectedAdmissionCharges.length ? (
            <ul className="divide-y divide-base-200 rounded-lg border border-base-200">
              {selectedAdmissionCharges.map((charge, index) => (
                <li key={charge._id || charge.serviceChargeId || index} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{charge.name || 'Service'}</span>
                  <span className="shrink-0 text-base-content/70">
                    {charge.billingDays} day{Number(charge.billingDays) === 1 ? '' : 's'} · {formatNaira(chargeLineTotal(charge))}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-base-content/60">No services.</p>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {serviceChargesError && <p className="text-sm text-error">{serviceChargesError}</p>}
        {loadingServiceCharges && <p className="text-sm text-base-content/60">Loading services...</p>}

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
          const days = Number(charge.billingDays) || 0;

          return (
            <div key={charge._id || charge.serviceChargeId || `new-${index}`} className="rounded-lg border border-base-200 p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <select
                  className="select select-bordered select-sm w-full min-w-0 sm:flex-1"
                  value={chargeId || (charge.name ? '__existing_custom__' : '')}
                  onChange={(event) => handleAdmissionChargeChange(index, event.target.value)}
                  required
                  aria-label={`Service ${index + 1}`}
                >
                  <option value="" disabled>Choose a service</option>
                  {!chargeId && charge.name && (
                    <option value="__existing_custom__">{charge.name}</option>
                  )}
                  {unavailableExistingCharge && (
                    <option value={chargeId}>{charge.name || 'Existing service'}</option>
                  )}
                  {availableCharges.map((service) => {
                    const id = String(service.id || service._id);
                    return (
                      <option key={id} value={id}>
                        {service.service} — {formatNaira(service.amount ?? service.price ?? 0)}/day
                      </option>
                    );
                  })}
                </select>
                <div className="flex items-center gap-2">
                  <div className="join">
                    <button
                      type="button"
                      className="btn btn-sm join-item"
                      onClick={() => stepAdmissionChargeDays(index, -1)}
                      disabled={days <= 1}
                      aria-label="One day less"
                    >
                      <FaMinus className="h-2.5 w-2.5" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      className="input input-bordered input-sm join-item w-14 text-center"
                      value={charge.billingDays ?? ''}
                      onChange={(event) => updateAdmissionChargeDays(index, event.target.value)}
                      required
                      aria-label={`Days for ${charge.name || `service ${index + 1}`}`}
                    />
                    <button
                      type="button"
                      className="btn btn-sm join-item"
                      onClick={() => stepAdmissionChargeDays(index, 1)}
                      aria-label="One day more"
                    >
                      <FaPlus className="h-2.5 w-2.5" />
                    </button>
                  </div>
                  <span className="text-sm text-base-content/60">{days === 1 ? 'day' : 'days'}</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-square ml-auto text-base-content/50 hover:text-error"
                    onClick={() => removeAdmissionCharge(index)}
                    aria-label={`Remove ${charge.name || `service ${index + 1}`}`}
                  >
                    <FaTrash className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-2 text-sm text-base-content/60">
                {formatNaira(charge.amount)} × {days || '—'} = <span className="font-semibold text-base-content">{formatNaira(chargeLineTotal(charge))}</span>
              </p>
              {charge.clinicalInstructions && (
                <p className="mt-1 whitespace-pre-wrap text-sm text-base-content/70">
                  Doctor: {charge.clinicalInstructions}
                </p>
              )}
            </div>
          );
        })}

        {!selectedAdmissionCharges.length && !loadingServiceCharges && (
          <p className="text-sm text-base-content/60">No services yet.</p>
        )}

        <button
          type="button"
          className="btn btn-ghost btn-sm gap-2 text-primary"
          onClick={addAdmissionCharge}
          disabled={loadingServiceCharges}
        >
          <FaPlus className="h-3 w-3" /> Add service
        </button>
      </div>
    );
  };

  const renderWardAndBed = () => (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-xs text-base-content/60">Ward</p>
        {loadingData && wards.length === 0 ? (
          <p className="text-sm text-base-content/60">Loading wards...</p>
        ) : wards.length === 0 ? (
          <p className="text-sm text-error">No wards set up yet. Ask an admin to add one in Settings.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {wards.map((ward) => {
              const key = getWardKey(ward);
              const info = wardBedInfo.get(key) || EMPTY_BED_INFO;
              const selected = String(wardId) === key;
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => handleWardChange(key)}
                  aria-pressed={selected}
                  className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                    selected ? 'border-primary bg-primary/10' : 'border-base-200 hover:border-base-300'
                  }`}
                >
                  <span className="block font-medium text-base-content">{ward.name}</span>
                  <span className={`block text-xs ${info.isFull ? 'text-error' : 'text-base-content/60'}`}>
                    {info.capacity > 0 ? (info.isFull ? 'Full' : `${info.availableBeds.length} free`) : 'Any bed'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {item.admission?.suggestedWardName && !hasPlacement && (
          <p className="mt-2 text-xs text-base-content/60">Cashier suggested: {item.admission.suggestedWardName}</p>
        )}
      </div>

      {selectedWard && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs text-base-content/60">
              Bed{capacity > 0 && !isCustomBed ? ' — grey beds are taken' : ''}
            </p>
            {capacity > 0 && (
              <button
                type="button"
                onClick={() => {
                  setIsCustomBed(!isCustomBed);
                  setSelectedBed('');
                  setCustomBedInput('');
                }}
                className="text-xs font-medium text-primary hover:underline"
              >
                {isCustomBed ? 'Pick from the beds' : 'Type a bed name'}
              </button>
            )}
          </div>

          {capacity > 0 && !isCustomBed ? (
            <>
              {isFull && (
                <p className="mb-2 text-sm text-error">This ward is full. Choose another ward.</p>
              )}
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {beds.map((bed) => {
                  const occupied = Boolean(bed.occupiedBy);
                  const selected = !occupied && normalizeBed(bed.label) === normalizeBed(selectedBed);
                  return (
                    <button
                      type="button"
                      key={bed.label}
                      disabled={occupied}
                      title={occupied ? `Taken by ${bed.occupiedBy}` : bed.label}
                      onClick={() => setSelectedBed(bed.label)}
                      aria-pressed={selected}
                      className={`rounded-lg border px-2 py-2 text-sm font-medium transition-colors ${
                        selected
                          ? 'border-primary bg-primary text-primary-content'
                          : occupied
                            ? 'cursor-not-allowed border-base-200 bg-base-200 text-base-content/30'
                            : 'border-base-300 text-base-content hover:border-primary'
                      }`}
                    >
                      {bed.label}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <input
              type="text"
              placeholder="e.g. Bed 4, B12, ICU-02"
              className="input input-bordered w-full"
              value={isCustomBed ? customBedInput : selectedBed}
              onChange={(e) => {
                if (isCustomBed) setCustomBedInput(e.target.value);
                else setSelectedBed(e.target.value);
              }}
              aria-label="Bed name"
            />
          )}
          {capacity === 0 && occupiedList.length > 0 && (
            <p className="mt-2 text-xs text-base-content/60">
              Taken: {occupiedList.map((o) => o.bed).join(', ')}
            </p>
          )}
        </div>
      )}
    </div>
  );

  const wardSummary = selectedWard
    ? `${selectedWard.name}${chosenBed ? ` · ${/^bed/i.test(chosenBed) ? chosenBed : `Bed ${chosenBed}`}` : ' · no bed yet'}`
    : 'Not chosen yet';
  const servicesSummary = selectedAdmissionCharges.length
    ? `${selectedAdmissionCharges.length} service${selectedAdmissionCharges.length === 1 ? '' : 's'} · ${formatNaira(depositTotal)}`
    : 'None added';

  const renderBody = () => {
    if (mode === 'cancel') {
      return (
        <div className="space-y-3">
          <h3 className="text-base font-semibold">Cancel this admission</h3>
          <select
            aria-label="Reason for cancelling"
            value={cancellationReasonCode}
            onChange={(event) => {
              setCancellationReasonCode(event.target.value);
              setCancellationReason('');
            }}
            className="select select-bordered w-full"
            disabled={isCancelling}
          >
            <option value="">Choose a reason</option>
            <option value="patient_refusal">Patient refused</option>
            <option value="other">Other reason</option>
          </select>
          {cancellationReasonCode === 'patient_refusal' && (
            <p className="text-sm text-base-content/70">The patient will go back to the doctor&apos;s queue.</p>
          )}
          {cancellationReasonCode === 'other' && (
            <textarea
              aria-label="Other reason"
              value={cancellationReason}
              onChange={(event) => setCancellationReason(event.target.value)}
              placeholder="Write the reason"
              className="textarea textarea-bordered w-full"
              rows={3}
              maxLength={500}
              disabled={isCancelling}
            />
          )}
        </div>
      );
    }

    if (mode === 'emergency') {
      return (
        <div className="space-y-3">
          <h3 className="text-base font-semibold">Admit before payment</h3>
          <p className="text-sm text-base-content/70">
            Only for a patient who cannot wait. Write the clinical reason.
          </p>
          <textarea
            aria-label="Emergency reason"
            value={emergencyReason}
            onChange={(event) => setEmergencyReason(event.target.value)}
            placeholder="Why can't this patient wait for payment?"
            className="textarea textarea-bordered w-full"
            rows={4}
            maxLength={500}
            disabled={isSubmitting}
          />
        </div>
      );
    }

    if (stage === 'edit') {
      return (
        <div className="space-y-2">
          <label htmlFor="admission-edit-reason" className="text-sm font-semibold">Reason for admission</label>
          <textarea
            id="admission-edit-reason"
            value={editReason}
            onChange={(event) => setEditReason(event.target.value)}
            className="textarea textarea-bordered w-full"
            rows={4}
            maxLength={500}
            required
          />
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {renderPaymentNote()}
        {stage === 'setup' && depositMeds.unconfirmed > 0 && (
          <StatusNote tone="neutral" title={`${depositMeds.count} medicine${depositMeds.count === 1 ? '' : 's'} in the deposit`}>
            The pharmacist confirms the prices before the cashier.
          </StatusNote>
        )}

        <Section
          id="request"
          title="Doctor's request"
          summary={[doctorLabel, item.admission?.reason].filter(Boolean).join(' · ')}
          openSection={openSection}
          onToggle={setOpenSection}
        >
          {renderDoctorRequest()}
        </Section>

        {!isProc && (
          <Section
            id="services"
            title="Services & days"
            summary={servicesSummary}
            openSection={openSection}
            onToggle={setOpenSection}
          >
            {renderServices()}
          </Section>
        )}

        <Section
          id="bed"
          title="Ward & bed"
          summary={wardSummary}
          openSection={openSection}
          onToggle={setOpenSection}
        >
          {renderWardAndBed()}
        </Section>

        <div className="pt-1 text-center">
          <button
            type="button"
            className="btn btn-link btn-sm text-error no-underline hover:underline"
            onClick={() => setMode('cancel')}
            disabled={busy}
          >
            Cancel this admission
          </button>
        </div>
      </div>
    );
  };

  const spinner = <span className="loading loading-spinner loading-xs" />;

  const renderActions = () => {
    const closeButton = (
      <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
        Close
      </button>
    );

    if (mode === 'cancel') {
      return (
        <>
          <button type="button" className="btn btn-ghost" onClick={() => setMode('form')} disabled={isCancelling}>
            Back
          </button>
          <button
            type="button"
            className="btn btn-error"
            onClick={submitCancelAdmission}
            disabled={
              isCancelling ||
              !cancellationReasonCode ||
              (cancellationReasonCode === 'other' && !cancellationReason.trim())
            }
          >
            {isCancelling && spinner} Cancel admission
          </button>
        </>
      );
    }

    if (mode === 'emergency') {
      return (
        <>
          <button type="button" className="btn btn-ghost" onClick={() => setMode('form')} disabled={isSubmitting}>
            Back
          </button>
          <button
            type="button"
            className="btn btn-warning"
            onClick={() => handleFinalizeAdmission(true)}
            disabled={isSubmitting || !emergencyReason.trim()}
          >
            {isSubmitting && spinner} Admit now
          </button>
        </>
      );
    }

    if (stage === 'edit') {
      return (
        <>
          {closeButton}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {isSubmitting && spinner} Save
          </button>
        </>
      );
    }

    const placementBlocked = loadingData || (isFull && !isCustomBed && !customBedInput);

    if (stage === 'setup' || stage === 'direct') {
      return (
        <>
          {closeButton}
          <button type="submit" className="btn btn-primary" disabled={busy || placementBlocked}>
            {isSubmitting && spinner}
            {stage === 'direct' ? 'Admit patient' : isProc ? 'Save bed' : needsPharmacy ? 'Send to pharmacy' : 'Send to cashier'}
          </button>
        </>
      );
    }

    if (stage === 'waiting') {
      return (
        <>
          {closeButton}
          {hasChanges && (
            <button type="submit" className="btn btn-outline btn-primary" disabled={busy || placementBlocked}>
              {isSubmitting && spinner} Save changes
            </button>
          )}
          {!isProc && (
            <button type="button" className="btn btn-outline btn-warning" onClick={() => setMode('emergency')} disabled={busy}>
              Emergency admit
            </button>
          )}
        </>
      );
    }

    // ready
    return (
      <>
        {closeButton}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => handleFinalizeAdmission(false)}
          disabled={busy}
        >
          {isSubmitting && spinner} Admit patient
        </button>
      </>
    );
  };

  const showDepositTotal = !editMode && !isProc && mode === 'form';

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="mx-4 flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-base-200 bg-base-100 shadow-xl"
      >
        {/* HEADER */}
        <div className="space-y-3 border-b border-base-200 px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-base-content sm:text-xl">{item.name}</h2>
              <p className="text-sm text-base-content/60">{instruction}</p>
            </div>
            <button type="button" onClick={onClose} className="btn btn-ghost btn-circle btn-sm" aria-label="Close">
              <FaTimes />
            </button>
          </div>
          {stage !== 'edit' && <StepStrip steps={steps} current={currentStep} />}
        </div>

        {/* BODY */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-base-200/30 p-4 sm:p-6">
          {renderBody()}
        </div>

        {/* FOOTER */}
        <div className="flex flex-col gap-3 border-t border-base-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-h-[1px]">
            {showDepositTotal && (
              <>
                <p className="text-xs text-base-content/60">First deposit</p>
                <p className="text-lg font-semibold text-base-content">{formatNaira(depositTotal)}</p>
              </>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2">{renderActions()}</div>
        </div>
      </form>
    </div>
  );
};

export default ConfirmAdmissionModal;

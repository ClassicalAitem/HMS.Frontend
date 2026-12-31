import { pregnancyOf } from '@/utils/presentPregnancy';
import { activeCardOf } from '@/constants/cardTypes';
import { fullNameOf } from '@/utils/person';
import { formatPaymentDestinations } from '@/utils/paymentDestination';
import WhatChanged from '@/components/patient-details/WhatChanged';
import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { CashierLayout } from '@/layouts/cashier';
import { FaFileInvoice, FaTag } from 'react-icons/fa';
import { GiFirstAidKit } from 'react-icons/gi';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { fetchPatientById, clearPatientsError, clearCurrentPatient } from '../../../store/slices/patientsSlice';
import toast from 'react-hot-toast';
import { getErrorMessage } from '@/utils/errorHandler';
import { createReceipt, getAllBillings, getAllReceiptByPatientId } from '@/services/api/billingAPI';
import { createPatientCredit, getPatientCredits } from '@/services/api/patientCreditAPI';
import { getDependantById } from '@/services/api/dependantAPI';
import { getSurgeryByPatientId } from '@/services/api/surgeryAPI';
import { getPrescriptionByPatientId } from '@/services/api/prescriptionsAPI';
import { getConsultations } from '@/services/api/consultationAPI';
import { getAnteNatalRecordByPatientId, unwrapAnteNatalRecords } from '@/services/api/anteNatalAPI';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';
import { resolveServiceCharge } from '@/utils/serviceChargeHelper';
import { ReceiptModal, AdjustDiscountModal, ConsultationDetailModal, AntenatalDetailModal } from '@/components/modals';
import PendingUnbilledItemsCard from '@/components/cashier/PendingUnbilledItemsCard';
import MedicationAvailabilityBadge from '@/components/common/MedicationAvailabilityBadge';
import { getPrescriptionAvailabilityForBillingItem } from '@/utils/prescriptionAvailability';
import SendPatientModal from '@/components/modals/SendPatientModal';
import { formatNigeriaDate, formatNigeriaTime, formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import PatientDetailsCard from '@/components/common/PatientDetailsCard';
import KolakLoader from '@/components/common/KolakLoader';
import { useNotifications } from '@/contexts/NotificationContext';
import { useLivePrescriptions } from '@/hooks/useLivePrescriptions';


import { isMaleGender } from '@/utils/gender';
const CashierPatientDetails = () => {
  const { patientId, dependantId: routeDependantId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { currentPatient, isLoading, error } = useAppSelector((state) => state.patients);
  const { user } = useAppSelector((state) => state.auth);
  const userRole = String(user?.role || user?.accountType || '').toLowerCase().trim().replace(/[_ ]/g, '-');
  const isMedicalDirector = ['medical-director', 'super-admin', 'developer', 'superadmin'].includes(userRole);
  const discountApproverLabel = ['super-admin', 'superadmin'].includes(userRole)
    ? 'Super Admin'
    : userRole === 'developer'
    ? 'Developer'
    : 'Medical Director';
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [openRow, setOpenRow] = useState(null);
  const [billings, setBillings] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [showAllReceipts, setShowAllReceipts] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [selectedBillingId, setSelectedBillingId] = useState(null);
  const [selectedBilling, setSelectedBilling] = useState(null);
  const [patientCredits, setPatientCredits] = useState([]);
  const [totalCredit, setTotalCredit] = useState(0);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [savingCredit, setSavingCredit] = useState(false);
  const [creditForm, setCreditForm] = useState({ amount: '', reason: '', sourceReference: '' });
  const [surgeries, setSurgeries] = useState([]);
  const [surgeryPrescriptions, setSurgeryPrescriptions] = useState([]);
  const [surgeryServiceCharges, setSurgeryServiceCharges] = useState([]);
  const [surgeriesLoading, setSurgeriesLoading] = useState(false);
  const [openSurgeryRow, setOpenSurgeryRow] = useState(null);
  const [consultations, setConsultations] = useState([]);
  const [consultationsLoading, setConsultationsLoading] = useState(false);
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [antenatalRecords, setAntenatalRecords] = useState([]);
  const [antenatalLoading, setAntenatalLoading] = useState(false);
  const [selectedAntenatal, setSelectedAntenatal] = useState(null);
  const { refreshQueueCount } = useNotifications();

  const toggleRow = (id) => {
    setOpenRow(openRow === id ? null : id);
  };

  const dependantId = routeDependantId || location?.state?.dependantId || null;
  const dependantSnapshot = location?.state?.dependantSnapshot || null;
  const isViewingDependant = !!dependantId;

  // Prefer snapshot passed from Incoming; fallback to store
  const snapshot = location?.state?.patientSnapshot || null;
  const patient = currentPatient || snapshot || null;

   const filterSubjectRecords = (items) => {
    if (!Array.isArray(items)) return [];
    return items.filter((item) => (
      isViewingDependant && dependantId ? item?.dependantId === dependantId : !item?.dependantId
    ));
  };

  const [subject, setSubject] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const loadSubject = async () => {
      try {
        setSubjectLoading(true);
        if (isViewingDependant && dependantId) {
          try {
            const res = await getDependantById(dependantId);
            const dep = res?.data?.data?.dependant || res?.data?.dependant || dependantSnapshot;
            if (mounted) setSubject(dep || dependantSnapshot);
          } catch {
            if (mounted) setSubject(dependantSnapshot);
          }
        } else {
          if (mounted) setSubject(patient);
        }
      } finally {
        if (mounted) setSubjectLoading(false);
      }
    };
    loadSubject();
    return () => { mounted = false; };
  }, [isViewingDependant, dependantId, dependantSnapshot, patient]);

   const summarySubject = useMemo(() => {
    const guardian = patient || {};

    if (!isViewingDependant) {
      return {
        id: guardian.id,
        fullName: `${guardian.firstName || ''} ${guardian.lastName || ''}`.trim() || guardian.name || 'Unknown',
        gender: guardian.gender,
        phone: guardian.phone || guardian.phoneNumber,
        hospitalId: guardian.hospitalId,
        status: guardian.status,
        statusSenderName: guardian.statusSenderName,
        statusUser: guardian.statusUser,
        updatedAt: guardian.updatedAt,
        hmos: Array.isArray(guardian.hmos) ? guardian.hmos.filter((h) => !h.dependantId) : [],
        relationshipType: null,
      };
    }

    const dep = subject || dependantSnapshot || {};

    // Dependants don't carry their own hmos — pull them out of the guardian's list
    const ownHmos = Array.isArray(guardian.hmos)
      ? guardian.hmos.filter(h => h.dependantId === (dep.id || dependantId))
      : [];

    return {
      id: dep.id || dependantId,
      fullName: `${dep.firstName || ''} ${dep.lastName || ''}`.trim() || 'Dependant',
      gender: dep.gender || '—',
      dob: dep.dob || dep.dateOfBirth || dep.birthDate,
      // Dependants don't carry their own phone in this schema — fall back to guardian's
      phone: dep.phone || guardian.phone || guardian.phoneNumber,
      // Hospital ID always belongs to the parent/guardian patient record
      hospitalId: guardian.hospitalId,
      cardType: activeCardOf(dep, guardian),
      status: dep.status || dependantSnapshot?.status || 'Unknown',
      statusSenderName: dep.statusSenderName || dependantSnapshot?.statusSenderName,
      statusUser: dep.statusUser || dependantSnapshot?.statusUser,
      updatedAt: dep.updatedAt || dependantSnapshot?.updatedAt,
      hmos: ownHmos,
      relationshipType: dep.relationshipType || dependantSnapshot?.relationshipType,
    };
  }, [isViewingDependant, subject, dependantSnapshot, patient, dependantId]);

  const fullName = summarySubject.fullName;

  useEffect(() => {
    if (patientId && !location?.state?.patientSnapshot) {
      dispatch(fetchPatientById(patientId));
    }
    return () => {
      dispatch(clearCurrentPatient());
    };
  }, [dispatch, patientId, location?.state?.patientSnapshot]);

  useEffect(() => {
    if (error && !snapshot && !currentPatient) {
      toast.error(getErrorMessage(error));
      dispatch(clearPatientsError());
    }
  }, [error, dispatch, snapshot, currentPatient]);

  const fetchBillings = React.useCallback(async () => {
    try {
      setIsReceiptModalOpen(false);
      const res = await getAllBillings({ patientId });
      const billingsData = res?.data?.data || res?.data || [];
      const list = Array.isArray(billingsData) ? billingsData : [];
      setBillings(filterSubjectRecords(list));
    } catch (error) {
      console.error('Error fetching billings:', error);
      setBillings([]);
    }
  }, [patientId, isViewingDependant, dependantId]);

  useEffect(() => {
    fetchBillings();
  }, [fetchBillings])

  useEffect(() => {
    const fetchReceipts = async () => {
      try {
        const res = await getAllReceiptByPatientId(patientId);
        const receiptsData = res?.data?.data || res?.data || [];
        const list = Array.isArray(receiptsData) ? receiptsData : [];
        setReceipts(filterSubjectRecords(list));
      } catch (error) {
        console.error('Error fetching receipts:', error);
        setReceipts([]);
      }
    }
    fetchReceipts();
  }, [patientId, isViewingDependant, dependantId]);

  useEffect(() => {
    let active = true;
    const fetchCredits = async () => {
      try {
        setCreditsLoading(true);
        const data = await getPatientCredits(patientId, dependantId);
        if (!active) return;
        setPatientCredits(Array.isArray(data?.entries) ? data.entries : []);
        setTotalCredit(Number(data?.totalCredit) || 0);
      } catch (creditError) {
        console.error('Error fetching patient credits:', creditError);
        if (active) toast.error('Failed to load patient credits.');
      } finally {
        if (active) setCreditsLoading(false);
      }
    };
    if (patientId) fetchCredits();
    return () => { active = false; };
  }, [patientId, dependantId]);

  useEffect(() => {
    let active = true;
    const fetchSurgeryDetails = async () => {
      if (!patientId) return;
      try {
        setSurgeriesLoading(true);
        const [surgRes, presRes, chargesRes] = await Promise.allSettled([
          getSurgeryByPatientId(patientId),
          getPrescriptionByPatientId(patientId),
          getServiceCharges(),
        ]);

        if (!active) return;

        const rawSurgeries = surgRes.status === 'fulfilled'
          ? (surgRes.value?.data?.data ?? surgRes.value?.data ?? surgRes.value ?? [])
          : [];
        const rawPres = presRes.status === 'fulfilled'
          ? (presRes.value?.data?.data ?? presRes.value?.data ?? presRes.value ?? [])
          : [];
        const rawCharges = chargesRes.status === 'fulfilled'
          ? (chargesRes.value?.data?.data ?? chargesRes.value?.data ?? chargesRes.value ?? [])
          : [];
        if (chargesRes.status === 'rejected') {
          console.error('Failed to load service charges for cashier surgery totals:', chargesRes.reason);
        }

        const scopedSurgeries = filterSubjectRecords(Array.isArray(rawSurgeries) ? rawSurgeries : []);
        const scopedPres = filterSubjectRecords(Array.isArray(rawPres) ? rawPres : []);

        setSurgeries(scopedSurgeries);
        setSurgeryPrescriptions(scopedPres);
        setSurgeryServiceCharges(
          Array.isArray(rawCharges) ? rawCharges : Array.isArray(rawCharges?.data) ? rawCharges.data : []
        );

        if (scopedSurgeries.length > 0) {
          setOpenSurgeryRow(scopedSurgeries[0]._id || scopedSurgeries[0].id);
        }
      } catch (err) {
        console.error('Error fetching surgery items for cashier:', err);
      } finally {
        if (active) setSurgeriesLoading(false);
      }
    };

    fetchSurgeryDetails();
    return () => { active = false; };
  }, [patientId, isViewingDependant, dependantId]);

  useLivePrescriptions({ patientId, dependantId: isViewingDependant ? dependantId : null }, async () => {
    const res = await getPrescriptionByPatientId(patientId).catch(() => null);
    const list = res?.data?.data ?? res?.data ?? res;
    if (Array.isArray(list)) setSurgeryPrescriptions(filterSubjectRecords(list));
  });

  useEffect(() => {
    let active = true;
    const fetchConsultations = async () => {
      if (!patientId) return;
      try {
        setConsultationsLoading(true);
        const res = await getConsultations({ patientId });
        const raw = res?.data?.data ?? res?.data ?? res ?? [];
        const list = Array.isArray(raw) ? raw : (raw?.consultations ?? []);
        const scoped = filterSubjectRecords(list).sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        );
        if (active) setConsultations(scoped);
      } catch (err) {
        console.error('Error fetching consultations for cashier:', err);
        if (active) setConsultations([]);
      } finally {
        if (active) setConsultationsLoading(false);
      }
    };
    fetchConsultations();
    return () => { active = false; };
  }, [patientId, isViewingDependant, dependantId]);

  useEffect(() => {
    let active = true;
    const fetchAntenatal = async () => {
      if (!patientId) return;
      try {
        setAntenatalLoading(true);
        const res = await getAnteNatalRecordByPatientId(patientId);
        const scoped = unwrapAnteNatalRecords(res, { isViewingDependant, dependantId });
        if (active) setAntenatalRecords(scoped);
      } catch (err) {
        console.error('Error fetching antenatal records for cashier:', err);
        if (active) setAntenatalRecords([]);
      } finally {
        if (active) setAntenatalLoading(false);
      }
    };
    fetchAntenatal();
    return () => { active = false; };
  }, [patientId, isViewingDependant, dependantId]);

  const surgeryItemsMap = useMemo(() => {
    const map = {};

    surgeries.forEach((surg) => {
      const sId = String(surg._id || surg.id);
      const items = [];

      // 1. Primary procedure
      const resolvedProcedure = resolveServiceCharge(surgeryServiceCharges, {
        name: surg.procedureName,
        id: surg.serviceChargeId,
        category: 'surgical',
        price: surg.price || surg.procedurePrice,
      });
      const procPrice = Number(
        resolvedProcedure.price || surg.price || surg.procedurePrice || 0
      );
      items.push({
        id: `proc-${sId}`,
        code: surg.procedureCode || 'SURGERY',
        category: 'Surgical Procedure',
        description: `${surg.procedureName || 'Surgical Procedure'}${surg.operationRoom ? ` (Room: ${surg.operationRoom})` : ''}`,
        quantity: 1,
        unitPrice: procPrice,
        price: procPrice,
        total: procPrice,
      });

      map[sId] = {
        items,
      };
    });

    return map;
  }, [surgeries, surgeryServiceCharges]);

  const handlePatientCreditSubmit = async (event) => {
    event.preventDefault();
    const amount = Number(creditForm.amount);
    const reason = creditForm.reason.trim();
    const sourceReference = creditForm.sourceReference.trim();

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a credit amount greater than zero.');
      return;
    }
    if (!reason) {
      toast.error('A reason is required to record patient credit.');
      return;
    }

    setSavingCredit(true);
    try {
      await createPatientCredit(patientId, { amount, reason, sourceReference }, dependantId);
      const data = await getPatientCredits(patientId, dependantId);
      setPatientCredits(Array.isArray(data?.entries) ? data.entries : []);
      setTotalCredit(Number(data?.totalCredit) || 0);
      setCreditForm({ amount: '', reason: '', sourceReference: '' });
      toast.success('Patient credit recorded.');
    } catch (creditError) {
      toast.error(creditError?.response?.data?.message || creditError?.message || 'Failed to record patient credit.');
    } finally {
      setSavingCredit(false);
    }
  };

  const handleReceiptSubmit = async (receiptData) => {
    try {
      const receiptPayload = {
        ...receiptData,
        dependantId: isViewingDependant ? dependantId : null,
      };

      await toast.promise(
        createReceipt(selectedBillingId, receiptPayload),
        {
          loading: 'Submitting receipt...',
          success: 'Receipt submitted successfully!',
          error: (e) => e?.response?.data?.message || 'Error submitting receipt. Please try again.',
        }
      );

      setIsReceiptModalOpen(false);
      await refreshPaymentData();
    } catch (error) {
      console.error('Error submitting receipt:', error);
    }
  };

  const refreshPaymentData = async () => {
    try {
      const receiptsRes = await getAllReceiptByPatientId(patientId);
      const receiptsData = receiptsRes?.data?.data || receiptsRes?.data || [];
      setReceipts(filterSubjectRecords(Array.isArray(receiptsData) ? receiptsData : []));

      const billingsRes = await getAllBillings({ patientId });
      const billingsData = billingsRes?.data?.data || billingsRes?.data || [];
      setBillings(filterSubjectRecords(Array.isArray(billingsData) ? billingsData : []));

      const creditData = await getPatientCredits(patientId, dependantId);
      setPatientCredits(Array.isArray(creditData?.entries) ? creditData.entries : []);
      setTotalCredit(Number(creditData?.totalCredit) || 0);
    } catch (refreshError) {
      console.error('Error refreshing data:', refreshError);
    }
  };

  const totalOutstanding = billings.reduce((sum, bill) => {
    if (bill.isCleared) return sum;
    const outstanding = Number(bill.outstandingBill);
    if (Number.isFinite(outstanding) && outstanding >= 0) return sum + outstanding;
    return sum + Number(bill.totalAmount || 0);
  }, 0);

  if (isLoading && !snapshot) {
    return (
      <CashierLayout>
        <KolakLoader fullscreen />
      </CashierLayout>
    );
  }

  if (error && !snapshot && !currentPatient) {
    return (
      <CashierLayout>
        {isLoading && <KolakLoader fullscreen />}
        <div className="flex flex-col justify-center items-center h-64 text-center">
          <div className="text-error text-lg font-semibold mb-2">Error Loading Patient</div>
          <div className="text-base-content/70 mb-4">{error}</div>
          <div className="flex gap-2">
            <button onClick={() => dispatch(fetchPatientById(patientId))} className="btn btn-primary btn-sm">
              Try Again
            </button>
            <button onClick={() => navigate('/cashier/patients')} className="btn btn-outline btn-sm">
              Back to Patients
            </button>
          </div>
        </div>
    </CashierLayout>
    );
  }

  if (!patient) {
    return (
      <CashierLayout>
         {isLoading && <KolakLoader fullscreen />}
        <div className="flex flex-col justify-center items-center h-64 text-center">
          <div className="text-base-content text-lg font-semibold mb-2">Patient Not Found</div>
          <div className="text-base-content/70 mb-4">The patient you're looking for doesn't exist.</div>
          <button onClick={() => navigate('/cashier/incoming')} className="btn btn-primary btn-sm">
            Back to Incoming
          </button>
        </div>
      </CashierLayout>
    );
  }

  return (
    <CashierLayout>
      {isLoading && <KolakLoader fullscreen />}
      <div className="mb-8">


        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-regular text-base-content mb-6">
          
          </h2>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('/cashier/incoming')}>
            ← Back to Incoming
          </button>
        </div>

      <PatientDetailsCard
        patient={patient}
        summarySubject={summarySubject}
        isViewingDependant={isViewingDependant}
      />

        {/* Consultations */}
        <div className="bg-base-100 rounded-xl shadow-lg p-6 mb-6 min-w-0">
          <h3 className="text-xl font-bold text-primary mb-4">Consultations</h3>
          {consultationsLoading ? (
            <div className="flex items-center justify-center py-6 gap-2 text-base-content/60">
              <span className="loading loading-spinner loading-sm" />
              <span className="text-sm">Loading consultations...</span>
            </div>
          ) : consultations.length === 0 ? (
            <p className="text-sm text-base-content/50">No consultations recorded.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {consultations.map((c) => {
                const isDep = !!c.dependantId;
                const depName = isDep
                  ? `${c.dependant?.firstName || ''} ${c.dependant?.lastName || ''}`.trim()
                  : `${c.patient?.firstName || ''} ${c.patient?.lastName || ''}`.trim();
                return (
                  <button
                    key={c.id || c._id}
                    type="button"
                    onClick={() => setSelectedConsultation(c)}
                    className={`text-left p-4 rounded-lg border transition-colors hover:border-primary/50 hover:bg-base-200/60 ${
                      isDep ? 'border-secondary/30 bg-secondary/5' : 'border-base-300 bg-base-200/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`badge badge-sm shrink-0 ${isDep ? 'badge-secondary' : 'badge-primary'}`}>
                          {isDep ? c.dependant?.relationshipType || 'Dependant' : 'Patient'}
                        </span>
                        {isDep && (
                          <span className="text-xs text-base-content/60 truncate">{depName}</span>
                        )}
                      </div>
                      <span className="text-xs text-base-content/40 shrink-0">
                        {c.createdAt ? formatNigeriaDate(c.createdAt) : '—'}
                      </span>
                    </div>
                    <div className="mb-2">
                      <span className="text-sm font-medium text-base-content line-clamp-1">
                        {c.diagnosis || 'Pending diagnosis'}
                      </span>
                    </div>
                    {c.visitReason && (
                      <span className="badge badge-ghost badge-xs capitalize">{c.visitReason}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Antenatal records are for women only: hidden for male patients and dependants */}
        {/* Antenatal Records */}
        {!isMaleGender(summarySubject?.gender) && (
          <div className="bg-base-100 rounded-xl shadow-lg p-6 mb-6 min-w-0">
            <h3 className="text-xl font-bold text-primary mb-4">Antenatal</h3>
            {antenatalLoading ? (
              <div className="flex items-center justify-center py-6 gap-2 text-base-content/60">
                <span className="loading loading-spinner loading-sm" />
                <span className="text-sm">Loading antenatal records...</span>
              </div>
            ) : antenatalRecords.length === 0 ? (
              <p className="text-sm text-base-content/50">No antenatal records found.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {antenatalRecords.map((rec, idx) => {
                  const isDep = !!rec.dependantId;
                  const present = pregnancyOf(rec);
                  return (
                    <button
                      key={rec.id || rec._id || idx}
                      type="button"
                      onClick={() => setSelectedAntenatal(rec)}
                      className={`text-left p-4 rounded-lg border transition-colors hover:border-accent/50 hover:bg-base-200/60 ${
                        isDep ? 'border-secondary/30 bg-secondary/5' : 'border-base-300 bg-base-200/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className={`badge badge-sm shrink-0 ${isDep ? 'badge-secondary' : 'badge-accent'}`}>
                          {isDep ? rec.dependant?.relationshipType || 'Dependant' : 'Antenatal'}
                        </span>
                        <span className="text-xs text-base-content/40 shrink-0">
                          {rec.createdAt ? formatNigeriaDate(rec.createdAt) : '—'}
                        </span>
                      </div>
                      <div className="mb-1">
                        <span className="text-sm font-medium text-base-content line-clamp-1">
                          {present?.EDD ? `EDD: ${formatNigeriaDate(present.EDD)}` : `Antenatal Record #${antenatalRecords.length - idx}`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {present?.durationOfPregnancyInWeek != null && (
                          <span className="badge badge-ghost badge-xs">{present.durationOfPregnancyInWeek} wks</span>
                        )}
                        {(rec.createdByName || rec.doctorName || rec.nurseName) && (
                          <span className="badge badge-outline badge-xs">{rec.createdByName || rec.doctorName || rec.nurseName}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

<SendPatientModal
                patientId={patient?.id || patientId}
                patient={patient}
                defaultDependantId={dependantId}
                defaultDependantLabel={fullName}
                lockSubject
                onUpdated={() => {
                  refreshQueueCount();
                  navigate('/cashier/incoming');
                }}
                allowedRoles={['nurse', 'doctor', 'medical-director', 'pharmacist', 'medical-laboratory', 'labtechnician', 'hmo', 'sonographer']}
              />
            

        <PendingUnbilledItemsCard
          patientId={patientId}
          dependantId={dependantId}
          billings={billings}
          onBillGenerated={fetchBillings}
          excludeAdmissionItems
        />

        {/* Outstanding Bills */}
        <div className="bg-base-100 rounded-xl shadow-lg p-6 mb-6 min-w-0">
          <h3 className="text-xl font-bold text-primary mb-4">
            {isViewingDependant ? `${fullName}'s Billings` : 'Patient Billings'}
          </h3>
          <div className="overflow-x-auto w-full min-w-0">

            <table className="table w-full">
              <thead>
                <tr>
                  <th></th>
                  <th>Date & Time</th>
                  <th>Total amount</th>
                  <th>Outstanding Bills</th>
                  <th>Raised By</th>
                  <th>Role</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {billings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-base-content/50">
                      No billing records found{isViewingDependant ? ' for this dependant' : ''}.
                    </td>
                  </tr>
                ) : billings.map((bill) => (

                  <React.Fragment key={bill.id}>

                    <tr className="text-sm">
                      <td
                        onClick={() => toggleRow(bill.id)}
                        className="cursor-pointer select-none"
                        title={openRow === bill.id ? "Collapse" : "Expand"}
                      >
                        {openRow === bill.id ? "▼" : "▶"}
                      </td>


                      <td className="font-medium">{formatNigeriaDateTime(bill.createdAt)}</td>
                      <td>
                        <div className="font-medium">
                          ₦ {(Number(bill.subtotalAmount || bill.totalAmount) || 0).toLocaleString()}
                        </div>
                        {Number(bill.discountAmount) > 0 && (
                          <span className="badge badge-warning badge-xs font-semibold gap-1 mt-1 block w-fit">
                            Discount: ₦{Number(bill.discountAmount).toLocaleString()}
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="font-medium">
                          ₦ {(bill.isCleared ? 0 : Number(bill.outstandingBill !== undefined ? bill.outstandingBill : (bill.totalAmount || 0))).toLocaleString()}
                        </div>
                        {Number(bill.discountAmount) > 0 && (
                          <span className="text-[11px] text-warning font-medium block">
                            (Discount: ₦{Number(bill.discountAmount).toLocaleString()})
                          </span>
                        )}
                      </td>
                      <td className="text-success">{bill.raisedBy?.firstName || 'Staff'}{" "}{bill.raisedBy?.lastName || ''}</td>
                      <td className="text-success">{bill.raisedBy?.accountType || '—'}</td>
                      <td>
                        {(() => {
                          const isBillFullyPaid = bill.isCleared || (bill.outstandingBill !== undefined && Number(bill.outstandingBill) <= 0);
                          return (
                            <div className="flex items-center gap-1.5">
                              {isBillFullyPaid ? (
                                <button
                                  className="btn btn-sm btn-ghost text-success"
                                  disabled
                                >
                                  Completed
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    setSelectedBillingId(bill.id);
                                    setSelectedBilling(bill);
                                    setIsReceiptModalOpen(true);
                                  }}
                                  className="btn btn-sm btn-ghost"
                                >
                                  Pay now
                                </button>
                              )}

                              {isMedicalDirector && !isBillFullyPaid && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedBilling(bill);
                                    setIsDiscountModalOpen(true);
                                  }}
                                  className="btn btn-xs btn-outline btn-warning gap-1"
                                  title="Grant or adjust discount"
                                >
                                  <FaTag className="w-2.5 h-2.5" />
                                  <span>{Number(bill.discountAmount) > 0 ? 'Edit Discount' : 'Discount'}</span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>


                    </tr>

                    {openRow === bill.id && (

                      <tr>
                        <td colSpan={7} className="bg-base-200">
                          <div className="p-3">
                            <div className="mb-3 text-sm flex items-center justify-between">
                              <div className="flex flex-wrap items-center gap-3">
                                <p className="font-semibold">Whole Total: ₦{Number(bill.subtotalAmount || bill.totalAmount || 0).toLocaleString()}</p>
                                {Number(bill.discountAmount) > 0 && (() => {
                                  const rawReason = (bill.discountReason || '').trim();
                                  const cleanedReason = rawReason
                                    .replace(/^(super[-_\s]?admin|medical[-_\s]?director|admin)\s*/i, '')
                                    .replace(/\bapproved by\s+(super[-_\s]?admin|medical[-_\s]?director|admin)\b/i, '')
                                    .trim();
                                  const hasCustomReason = cleanedReason && !/^discount$/i.test(cleanedReason);
                                  return (
                                    <span className="badge badge-warning badge-sm font-semibold">
                                      🏷️ Discount: ₦{Number(bill.discountAmount).toLocaleString()}{hasCustomReason ? ` (${cleanedReason})` : ''}
                                    </span>
                                  );
                                })()}
                              </div>
                              {bill.itemDetails?.some(item => !!item.admissionId) && (
                                <span className="badge badge-primary font-semibold text-xs ml-4">
                                  🏥 Inpatient / Admission Bill
                                </span>
                              )}
                              {bill.itemDetails?.some(item => !!item.surgeryId || item.code === 'SURGERY') && (
                                <span className="badge badge-secondary font-semibold text-xs ml-2">
                                  🏥 Surgical Procedure Bill
                                </span>
                              )}
                            </div>
                            <h4 className="font-semibold mb-2">Item Details</h4>
                            <table className="table w-full">
                              <thead>
                                <tr>
                                  <th className="font-semibold px-4">Description</th>
                                  <th className="font-semibold px-4">Code</th>
                                  <th className="font-semibold px-4">Price</th>
                                  <th className="font-semibold px-4">Qty</th>
                                  <th className="font-semibold px-4">Total</th>
                                  <th className="font-semibold px-4">Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {bill.itemDetails?.map((item, index) => {
                                  let regimenText = item.regimenSummary || '';
                                  if (!regimenText && String(item.code || '').toUpperCase() === 'PRESCRIPTION') {
                                    const descLower = String(item.description || '').toLowerCase();
                                    const matchedRx = surgeryPrescriptions.find((rx) =>
                                      item.prescriptionId
                                        ? String(rx._id || rx.id) === String(item.prescriptionId)
                                        : (rx.medications || []).some((m) =>
                                            m.drugName && descLower.includes(String(m.drugName).toLowerCase())
                                          )
                                    );
                                    const matchedMed = (matchedRx?.medications || []).find((m) =>
                                      m.drugName && descLower.includes(String(m.drugName).toLowerCase())
                                    ) || matchedRx?.medications?.[0];
                                    if (matchedMed) {
                                      regimenText = [
                                        matchedMed.dosage || (matchedMed.dosageAmount ? `${matchedMed.dosageAmount}${matchedMed.dosageUnit ? ` ${matchedMed.dosageUnit}` : ''}` : ''),
                                        matchedMed.frequency,
                                        matchedMed.duration,
                                      ]
                                        .filter(Boolean)
                                        .join(' • ');
                                    }
                                  }
                                  const availability = item.prescriptionId
                                    ? getPrescriptionAvailabilityForBillingItem(item, surgeryPrescriptions)
                                    : null;
                                  return (
                                  <tr key={index} className="border-b border-base-300 hover:bg-base-100">
                                    <td className="px-4 py-3">
                                      <div>{item.description}</div>
                                      {availability && (
                                        <MedicationAvailabilityBadge
                                          availability={availability.availability}
                                          pharmacistVerified={availability.pharmacistVerified}
                                        />
                                      )}
                                      {regimenText && (
                                        <div className="text-xs text-base-content/60 mt-0.5">
                                          {regimenText}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-4 py-3 text-base-content/70">{item.code}</td>
                                    <td className="px-4 py-3">₦{(Number(item.price) || 0).toLocaleString()}</td>
                                    <td className="px-4 py-3">{item.quantity}</td>
                                    <td className="font-medium px-4 py-3">₦{(Number(item.total) || (Number(item.price || 0) * Number(item.quantity || 1))).toLocaleString()}</td>
                                    <td className="px-4 py-3">
                                      {item.paymentStatus === 'paid' || item.hmoStatus === 'approved' || item.isCleared || bill.isCleared ? (
                                        <span className="badge badge-success badge-sm text-white">Paid</span>
                                      ) : (
                                        <span className="badge badge-warning badge-sm">Unpaid</span>
                                      )}
                                    </td>
                                  </tr>
                                  );
                                })}
                              </tbody>
                            </table>

                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 pt-4 border-t border-base-300 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-error"></span>
              <span className="text-error font-semibold">Outstanding Balance: ₦{totalOutstanding.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Surgical Procedures */}
        {(surgeries.length > 0 || surgeriesLoading) && (
          <section className="bg-base-100 rounded-xl shadow-lg p-6 mb-6 min-w-0 border-l-4 border-primary">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-base-200 pb-4 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <GiFirstAidKit className="w-6 h-6 text-primary" />
                  <h3 className="text-xl font-bold text-primary">
                    {isViewingDependant ? `${fullName}'s Surgical Procedures` : 'Surgical Procedures'}
                  </h3>
                </div>
              </div>
            </div>

            {surgeriesLoading ? (
              <div className="py-8 text-center text-base-content/60 flex items-center justify-center gap-2">
                <span className="loading loading-spinner loading-sm text-primary"></span>
                <span>Loading surgery records & items...</span>
              </div>
            ) : surgeries.length === 0 ? (
              <p className="text-sm text-base-content/60 py-4 text-center">No surgery records found.</p>
            ) : (
              <div className="space-y-4">
                {surgeries.map((surg) => {
                  const sId = String(surg._id || surg.id);
                  const entry = surgeryItemsMap[sId] || { items: [] };
                  const procedureItems = entry.items.filter((item) => item.category === 'Surgical Procedure');
                  const isOpen = openSurgeryRow === sId;
                  const formattedDate = surg.scheduledDate ? formatNigeriaDate(surg.scheduledDate) : formatNigeriaDate(surg.createdAt);
                  const formattedTime = surg.scheduledDate ? formatNigeriaTime(surg.scheduledDate) : (surg.startTime || '');

                  return (
                    <div key={sId} className="border border-base-300 rounded-xl overflow-hidden bg-base-100 shadow-xs">
                      {/* Surgery Header Accordion */}
                      <div
                        onClick={() => setOpenSurgeryRow(isOpen ? null : sId)}
                        className="flex flex-wrap items-center justify-between p-4 bg-base-200/50 hover:bg-base-200 cursor-pointer transition select-none gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-base text-primary font-bold">
                            {isOpen ? '▼' : '▶'}
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-bold text-base text-base-content">
                                {surg.procedureName || 'Surgical Procedure'}
                              </h4>
                              {surg.procedureCode && (
                                <span className="badge badge-ghost badge-xs font-mono">{surg.procedureCode}</span>
                              )}
                              <span className={`badge badge-xs capitalize font-semibold ${
                                surg.status === 'completed' ? 'badge-success text-white' :
                                surg.status === 'in-progress' ? 'badge-warning' : 'badge-info text-white'
                              }`}>
                                {surg.status || 'scheduled'}
                              </span>
                            </div>
                            <p className="text-xs text-base-content/60 mt-0.5">
                              📅 {formattedDate} {formattedTime && `• ⏰ ${formattedTime}`}
                              {surg.operationRoom && ` • 🏥 ${surg.operationRoom}`}
                              {surg.surgeonTeam?.length > 0 && ` • 👨‍⚕️ ${surg.surgeonTeam.map(t => t.surgeonName).filter(Boolean).join(', ')}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs text-primary font-medium hover:underline">
                            {isOpen ? 'Collapse Details' : 'Expand Details'}
                          </span>
                        </div>
                      </div>

                      {/* Expanded Surgery Items & Details */}
                      {isOpen && (
                        <div className="p-4 sm:p-5 border-t border-base-300 bg-base-100">
                          <div className="overflow-x-auto w-full min-w-0">
                            <table className="table table-sm w-full">
                              <thead>
                                <tr className="bg-base-200/70 text-xs">
                                  <th className="font-semibold px-3 py-2">Item Description</th>
                                  <th className="font-semibold px-3 py-2">Category</th>
                                  <th className="font-semibold px-3 py-2 text-center">Qty</th>
                                  <th className="font-semibold px-3 py-2">Price / Rate</th>
                                  <th className="font-semibold px-3 py-2">Total Amount</th>
                                </tr>
                              </thead>
                              <tbody>
                                {procedureItems.map((item, itemIdx) => (
                                  <tr key={item.id || itemIdx} className="border-b border-base-200 hover:bg-base-200/30 text-xs sm:text-sm">
                                    <td className="px-3 py-2.5 font-medium">
                                      <div className="flex items-center gap-2">
                                        <GiFirstAidKit className="w-3.5 h-3.5 text-primary shrink-0" />
                                        <span>{item.description}</span>
                                      </div>
                                    </td>
                                    <td className="px-3 py-2.5 text-base-content/70">
                                      <span className="badge badge-ghost badge-xs">{item.category}</span>
                                    </td>
                                    <td className="px-3 py-2.5 text-center font-medium">{item.quantity}</td>
                                    <td className="px-3 py-2.5 font-medium">
                                      ₦{Number(item.price || 0).toLocaleString()}
                                    </td>
                                    <td className="px-3 py-2.5 font-bold">
                                      ₦{Number(item.total || 0).toLocaleString()}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <section className="bg-base-100 rounded-xl shadow-lg p-6 mb-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-base-200 pb-4">
            <div>
              <h3 className="text-xl font-bold text-primary">Patient Credit Ledger</h3>
              <p className="text-sm text-base-content/60">Money we owe this patient: they paid too much, or paid for a service they did not get</p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase text-base-content/60">Credit Owed</p>
              <p className="text-xl font-bold text-warning">₦{totalCredit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            </div>
          </div>

          <form onSubmit={handlePatientCreditSubmit} className="grid grid-cols-1 gap-3 py-4 md:grid-cols-4 md:items-end">
            <label className="form-control">
              <span className="label-text mb-1 text-xs">Amount (₦) *</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={creditForm.amount}
                onChange={(event) => setCreditForm((current) => ({ ...current, amount: event.target.value }))}
                className="input input-bordered input-sm"
                placeholder="0.00"
              />
            </label>
            <label className="form-control md:col-span-2">
              <span className="label-text mb-1 text-xs">Reason *</span>
              <input
                required
                maxLength={500}
                value={creditForm.reason}
                onChange={(event) => setCreditForm((current) => ({ ...current, reason: event.target.value }))}
                className="input input-bordered input-sm"
                placeholder="e.g. Paid for a scan but did not get it"
              />
            </label>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingCredit || creditsLoading}>
              {savingCredit ? 'Recording...' : 'Record Credit'}
            </button>
            <label className="form-control md:col-span-2">
              <span className="label-text mb-1 text-xs">Source / bill reference</span>
              <input
                maxLength={150}
                value={creditForm.sourceReference}
                onChange={(event) => setCreditForm((current) => ({ ...current, sourceReference: event.target.value }))}
                className="input input-bordered input-sm"
                placeholder="Optional reference"
              />
            </label>
          </form>

          <div className="overflow-x-auto w-full min-w-0">
            <table className="table w-full">
              <thead>
                <tr>
                  <th>Date recorded</th>
                  <th>Reason</th>
                  <th>Source reference</th>
                  <th>Recorded by</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {creditsLoading ? (
                  <tr><td colSpan={5} className="py-6 text-center text-base-content/60">Loading credits...</td></tr>
                ) : patientCredits.length === 0 ? (
                  <tr><td colSpan={5} className="py-6 text-center text-base-content/60">No patient credits recorded.</td></tr>
                ) : patientCredits.map((credit) => (
                  <tr key={credit.id}>
                    <td>{formatNigeriaDateTime(credit.createdAt)}</td>
                    <td>{credit.reason}</td>
                    <td>{credit.sourceReference?.replace(/^(change:|bill:|paidback:.*)/, '') || '—'}</td>
                    <td>{credit.createdByName || 'Staff'}</td>
                    <td className="text-right font-semibold">₦{Number(credit.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Payment History */}
        <div className="bg-base-100 rounded-xl shadow-lg p-6 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold text-primary">Payment Receipt History</h3>
            <button className="btn btn-ghost btn-circle btn-sm">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
            </button>
          </div>
          <div className="overflow-x-auto w-full min-w-0">
            <table className="table w-full">
              <thead className="bg-base-200">
                <tr className="text-xs text-base-content/60 uppercase tracking-wide">
                  <th>Receipt Reference</th>
                  <th>Date</th>
                  <th>Amount Paid</th>
                  <th>Method</th>
                  <th>Destination</th>
                  <th>Status</th>
                  <th>Paid By</th>
                  <th>Cashier</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {(showAllReceipts ? receipts : receipts.slice(0, 3)).map((payment, index) => {
                  const date = formatNigeriaDate(payment.createdAt);
                  const time = formatNigeriaTime(payment.createdAt);

                  return (
                    <tr key={index} className="text-sm">
                      <td className="font-medium">
                        <button
                          onClick={() => navigate(`/cashier/receipt-details/${payment.id}`, { state: { receiptData: payment } })}
                          className="text-primary hover:underline cursor-pointer"
                        >
                          {payment.reference}
                        </button>
                      </td>
                      <td>{date}</td>
                      <td>₦ {Number(payment.amountPaid).toLocaleString()}</td>
                      <td>{payment.paymentMethod}</td>
                      <td>{formatPaymentDestinations(payment)}</td>
                      <td>
                        <span className={`badge badge-sm ${
                          payment.status === "paid" ? "badge-success" :
                          payment.status === "pending" ? "badge-info" :
                          "badge-neutral"
                        }`}>
                          {payment.status}
                        </span>
                      </td>
                      <td>{payment.paidBy}</td>
                      <td>{payment.cashier?.firstName} {payment.cashier?.lastName}</td>
                      <td>{time}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {receipts.length > 2 && !showAllReceipts && (
            <div className="mt-4 flex justify-center">
              <button
                onClick={() => navigate(`/cashier/payment-receipt-history/${patientId}`, {
                  state: { dependantId, dependantSnapshot, patientSnapshot: patient },
                })}
                className="btn btn-outline btn-primary btn-sm"
              >
                View All ({receipts.length} receipts)
              </button>
            </div>
          )}

          {showAllReceipts && receipts.length > 3 && (
            <div className="mt-4 flex justify-center">
              <button
                onClick={() => setShowAllReceipts(false)}
                className="btn btn-outline btn-sm"
              >
                Show Less
              </button>
            </div>
          )}
        </div>

        <WhatChanged patientId={patientId} dependantId={dependantId} />

        {/* Receipt Modal */}
        <ReceiptModal
          isOpen={isReceiptModalOpen}
          onClose={() => setIsReceiptModalOpen(false)}
          billingId={selectedBillingId}
          billing={selectedBilling}
          patientId={patientId}
          onSubmit={handleReceiptSubmit}
          onCreditApplied={refreshPaymentData}
        />

        {/* Adjust Discount Modal */}
        <AdjustDiscountModal
          isOpen={isDiscountModalOpen}
          onClose={() => setIsDiscountModalOpen(false)}
          billing={selectedBilling}
          patientName={fullNameOf(isViewingDependant ? subject || dependantSnapshot : patient) || (isViewingDependant ? 'Dependant' : 'Patient')}
          approverRole={discountApproverLabel}
          onSuccess={async () => {
            try {
              const billingsRes = await getAllBillings({ patientId });
              const billingsData = billingsRes?.data?.data || billingsRes?.data || [];
              setBillings(filterSubjectRecords(Array.isArray(billingsData) ? billingsData : []));
            } catch (err) {
              console.error('Error refreshing billings after discount:', err);
            }
          }}
        />

        {selectedConsultation && (
          <ConsultationDetailModal
            consultation={selectedConsultation}
            onClose={() => setSelectedConsultation(null)}
          />
        )}

        {selectedAntenatal && (
          <AntenatalDetailModal
            antenatalRecord={selectedAntenatal}
            patientId={patientId}
            patient={patient}
            onClose={() => setSelectedAntenatal(null)}
          />
        )}
      </div>
    </CashierLayout>
  );
};

export default CashierPatientDetails;
import WhatChanged from '@/components/patient-details/WhatChanged';
import { activeCardOf } from '@/constants/cardTypes';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getDependantById } from "@/services/api/dependantAPI";
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { HmoLayout } from '@/layouts/hmo';
import { PatientCardTypeInfo } from '@/components/common';
import {
  getPatientById,
  updatePatientStatus,
} from '@/services/api/patientsAPI';
import {
  createReceipt,
  getAllBillings,
  getAllReceiptByPatientId,
} from '@/services/api/billingAPI';
import { saveHmoReview } from '@/services/hmoReview';

import { getStatusBadgeClass, getStatusDisplayText } from '@/utils/statusUtils';
import {
  formatNigeriaDate,
  formatNigeriaDateShort,
  formatNigeriaDateTime,
} from '@/utils/formatDateTimeUtils';
import toast from 'react-hot-toast';
import apiClient from '@/services/api/apiClient';
import SendPatientModal from '@/components/modals/SendPatientModal';
import { getConsultations } from '@/services/api/consultationAPI';
import PatientDetailsCard from '@/components/common/PatientDetailsCard';
import CurrentVitalsCard from '@/components/doctor/patient/CurrentVitalsCard';
import PatientHmoHistory from '@/pages/hmo/incoming/PatientHmoHistory';
import PendingUnbilledItemsCard from '@/components/cashier/PendingUnbilledItemsCard';
import KolakLoader from '@/components/common/KolakLoader';
import { useNotifications } from '@/contexts/NotificationContext';
import { getPrescriptionByPatientId } from '@/services/api/prescriptionsAPI';
import {
  getVitalsByPatient,
  getLatestVital,
  normalizeVitalsResponse,
} from '@/services/api/vitalsAPI';
import { getLabResults } from '@/services/api/labResultsAPI';
import { getAllAppointments } from '@/services/api/appointmentsAPI';
import { AppointmentDetailsModal, ConsultationDetailModal } from '@/components/modals';
import MedicationAvailabilityBadge from '@/components/common/MedicationAvailabilityBadge';
import { getPrescriptionAvailabilityForBillingItem, refreshBillingItemAvailability } from '@/utils/prescriptionAvailability';
import { useLivePrescriptions } from '@/hooks/useLivePrescriptions';


// Detect injection-route medications defensively across possible field names,
// since the medication schema shape wasn't confirmed — narrow this down once known.
const isInjectionMed = (med) => {
  const route = String(med?.route || med?.form || med?.type || '').toLowerCase();
  if (route.includes('injection') || route.includes('iv') || route.includes('im') || route.includes('sc')) {
    return true;
  }
  const name = String(med?.drugName || '').toLowerCase();
  return name.includes('inj');
};

const consultationHasInjection = (prescriptions = []) =>
  prescriptions.some((p) => (p.medications || []).some(isInjectionMed));


// Small reusable "empty" line so every section renders consistently
const EmptyNote = ({ children = 'None recorded' }) => (
  <p className="text-sm text-base-content/40">{children}</p>
);

const getId = (value) => {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return value?.id || value?._id || '';
};

const SectionHeading = ({ children }) => (
  <h4 className="text-xs font-semibold uppercase tracking-wide text-base-content/50 mb-2">
    {children}
  </h4>
);



const HmoAdmissionDetails = () => {
  const [hasSavedDecisions, setHasSavedDecisions] = useState(false);

  const { patientId, admissionId } = useParams();
  const [reloadKey, setReloadKey] = useState(0);
  const loadedForRef = useRef(null);
  const [treatmentPreview, setTreatmentPreview] = useState(null);
  const [billingTreatment, setBillingTreatment] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const fromIncoming = location?.state?.from === 'incoming';
  const snapshot = location.state?.patientSnapshot;
  const dependantId =
    new URLSearchParams(location.search).get('dependantId') ||
    getId(location.state?.dependantId) ||
    null;
  const dependantSnapshot = location.state?.dependantSnapshot || null;
  const isViewingDependant = !!dependantId;

  const [patient, setPatient] = useState(snapshot || null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const { refreshQueueCount } = useNotifications();
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [sendingStatuses, setSendingStatuses] = useState({
    Lab: false,
    Pharmacy: false,
  });
  const [billings, setBillings] = useState([]);
  const [rawBillings, setRawBillings] = useState([]);
  const [hmos, setHmos] = useState([]);
  const [itemDecisions, setItemDecisions] = useState({});
  const [consultations, setConsultations] = useState([]);
  const [consultationsLoading, setConsultationsLoading] = useState(true);
  const [latestVital, setLatestVital] = useState(null);
  const [vitalsLoading, setVitalsLoading] = useState(true);
  const [latestLab, setLatestLab] = useState(null);
  const [appointments, setAppointments] = useState([]);
const [appointmentsLoading, setAppointmentsLoading] = useState(true);
const [selectedAppointmentId, setSelectedAppointmentId] = useState(null);
const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [labLoading, setLabLoading] = useState(true);
  
    const [labResults, setLabResults] = useState([]);

  const [prescriptionsByConsultation, setPrescriptionsByConsultation] = useState({});
  const [subject, setSubject] = useState(null);
  const currentUser = useAppSelector((state) => state.auth.user);
  const hmoUserId = currentUser?.id || currentUser?._id;
  const hmoUserName =
    `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();

  // Ward items (doses given, IV fluids, consumables, blood) that are not on a bill yet.
  useEffect(() => {
    if (!admissionId) return undefined;
    let active = true;
    apiClient.get(`/dispense/treatment-bill/preview/${admissionId}`)
      .then((res) => { if (active) setTreatmentPreview(res.data?.data ?? res.data ?? null); })
      .catch(() => { if (active) setTreatmentPreview(null); });
    return () => { active = false; };
  }, [admissionId, reloadKey]);

  const handleBillTreatment = async () => {
    setBillingTreatment(true);
    try {
      await apiClient.post(`/dispense/treatment-bill/${admissionId}`, {});
      toast.success('Ward items billed. Review and approve them below.');
      setReloadKey((k) => k + 1);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not bill ward items');
    } finally {
      setBillingTreatment(false);
    }
  };

  // Only the availability changes, so decisions the HMO officer has started are kept.
  useLivePrescriptions({ patientId, dependantId: isViewingDependant ? dependantId : null }, async () => {
    const res = await getPrescriptionByPatientId(patientId).catch(() => null);
    const list = res?.data?.data ?? res?.data ?? res;
    if (!Array.isArray(list)) return;
    const withAvailability = (bills) => bills.map((bill) => ({
      ...bill,
      itemDetails: (bill.itemDetails || []).map((item) => refreshBillingItemAvailability(item, list)),
    }));
    setRawBillings(withAvailability);
    setBillings(withAvailability);
  });

  useEffect(() => {
    let mounted = true;
    const openedKey = `${patientId}:${admissionId}:${dependantId}`;
    const loadAll = async () => {
      // Only opening the page shows the loader. Reloads after saving happen behind it.
      if (loadedForRef.current !== openedKey) setLoading(true);
      try {
        const [patientRes, billingsRes, vitalsRes, labRes, hmosRes, prescriptionsRes] = await Promise.allSettled([
          snapshot
            ? Promise.resolve({ data: snapshot })
            : getPatientById(patientId),
          getAllBillings({ patientId }),
          getVitalsByPatient(
            patientId,
            dependantId ? { dependantId } : {}
          ),
          getLabResults({ patientId }),
          apiClient.get(`/hmo`, { params: { patientId } }),
          getPrescriptionByPatientId(patientId),
        ]);

        const hmoRaw = hmosRes.status === 'fulfilled' ? (hmosRes.value?.data?.data ?? hmosRes.value?.data ?? []) : [];
        const hmoList = Array.isArray(hmoRaw) ? hmoRaw : [];
        const scopedHmos = isViewingDependant
          ? hmoList.filter((h) => getId(h.dependantId || h.dependant) === String(dependantId))
          : hmoList.filter((h) => !getId(h.dependantId || h.dependant));
        if (mounted) setHmos(scopedHmos);

        if (isViewingDependant && dependantId) {
          try {
            const depRes = await getDependantById(dependantId);
            const dep = depRes?.data?.data?.dependant || depRes?.data?.dependant || dependantSnapshot;
            if (mounted && dep) setSubject(dep);
          } catch {
            if (mounted && dependantSnapshot) setSubject(dependantSnapshot);
          }
        }

        if (!mounted) return;

        if (patientRes.status === 'fulfilled') {
          setPatient(patientRes.value?.data ?? patientRes.value);
        }

        if (billingsRes.status === 'fulfilled') {
          const raw =
            billingsRes.value?.data?.data ?? billingsRes.value?.data ?? [];
          const list = Array.isArray(raw) ? raw : [];
          const rawPrescriptions = prescriptionsRes.status === 'fulfilled'
            ? prescriptionsRes.value?.data?.data ?? prescriptionsRes.value?.data ?? prescriptionsRes.value ?? []
            : [];
          const prescriptions = Array.isArray(rawPrescriptions) ? rawPrescriptions : [];
          if (prescriptionsRes.status === 'rejected') {
            console.error('HmoAdmissionDetails: failed to load prescription availability', prescriptionsRes.reason);
          }

          const relevantBills = list.filter((bill) => {
            const matchesSubject = isViewingDependant
              ? getId(bill.dependantId || bill.dependant) === String(dependantId)
              : !getId(bill.dependantId || bill.dependant);
            return matchesSubject;
          }).map((bill) => ({
            ...bill,
            itemDetails: (bill.itemDetails || []).map((item) => ({
              ...item,
              ...getPrescriptionAvailabilityForBillingItem(item, prescriptions),
            })),
          }));
          setRawBillings(relevantBills);

          const pendingBillings = relevantBills
            .map((bill) => {
              const admissionItems = (bill.itemDetails || [])
                .map((item, idx) => ({ ...item, originalIdx: idx }))
                .filter((item) =>
                  !admissionId || String(item.admissionId) === String(admissionId),
                );
              const pendingItems = admissionItems.filter(
                (item) => !item.hmoStatus || item.hmoStatus === 'pending',
              );
              const admissionTotal = admissionItems.reduce(
                (total, item) => total + Number(item.total || 0),
                0,
              );
              return {
                ...bill,
                totalAmount: admissionTotal,
                itemDetails: pendingItems,
              };
            })
            .filter((bill) => bill.itemDetails.length > 0);

          const initial = {};
          pendingBillings.forEach((bill) => {
            initial[bill.id] = {};
            (bill.itemDetails || []).forEach((item) => {
              initial[bill.id][item.originalIdx] = {
                status: item.hmoStatus || 'pending',
                hmoCovered: Number(item.hmoCovered || 0),
                isClaimed: !!item.isClaimed,
              };
            });
          });
          setItemDecisions(initial);
          setBillings(pendingBillings);
        }

        if (vitalsRes.status === 'fulfilled') {
          const vitals = normalizeVitalsResponse(vitalsRes.value).filter(
            (vital) => {
              const vitalDependantId = getId(vital?.dependantId || vital?.dependant);
              return isViewingDependant
                ? vitalDependantId === String(dependantId)
                : !vitalDependantId;
            },
          );
          setLatestVital(getLatestVital(vitals));
        } else {
          setLatestVital(null);
        }
        setVitalsLoading(false);

        if (labRes.status === 'fulfilled') {
          const rawLabResults =
            labRes.value?.data ?? labRes.value ?? [];
          const filteredLabResults = (Array.isArray(rawLabResults) ? rawLabResults : []).filter(
            (result) =>
              isViewingDependant
                ? getId(result?.dependantId || result?.dependant) === String(dependantId)
                : !getId(result?.dependantId || result?.dependant),
          );
          if (mounted) setLabResults(filteredLabResults);
          setLatestLab(
            [...filteredLabResults].sort(
              (a, b) =>
                new Date(b?.createdAt || 0).getTime() -
                new Date(a?.createdAt || 0).getTime(),
            )[0] || null,
          );
        } else {
          if (mounted) setLabResults([]);
          setLatestLab(null);
        }
        setLabLoading(false);
      } catch (err) {
        console.error('IncomingHmoDetails: load error', err);
        setLatestVital(null);
        setLatestLab(null);
        setVitalsLoading(false);
        setLabLoading(false);
      } finally {
        if (mounted) {
          loadedForRef.current = openedKey;
          setLoading(false);
        }
      }
    };
    loadAll();
    return () => {
      mounted = false;
    };
  }, [patientId, admissionId, isViewingDependant, dependantId, dependantSnapshot, snapshot, reloadKey]);

  const summarySubject = useMemo(() => {
    const guardian = patient || {};

    if (!isViewingDependant) {
      return {
        id: guardian.id,
        fullName:
          `${guardian.firstName || ''} ${guardian.lastName || ''}`.trim() ||
          guardian.name ||
          'Unknown',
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
      ? guardian.hmos.filter((h) => h.dependantId === (dep.id || dependantId))
      : [];

    return {
      id: dep.id || dependantId,
      fullName:
        `${dep.firstName || ''} ${dep.lastName || ''}`.trim() || 'Dependant',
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
      relationshipType:
        dep.relationshipType || dependantSnapshot?.relationshipType,
    };
  }, [isViewingDependant, subject, dependantSnapshot, patient, dependantId]);




  const setDecision = (billingId, itemIdx, status, hmoCovered = 0, isClaimed = false) => {
    setItemDecisions((prev) => ({
      ...prev,
      [billingId]: {
        ...prev[billingId],
        [itemIdx]: { ...prev[billingId][itemIdx], status, hmoCovered: Number(hmoCovered) || 0, isClaimed },
      },
    }));
    setHasSavedDecisions(false);
  };

  const toggleClaimed = (billingId, itemIdx) => {
    setItemDecisions((prev) => ({
      ...prev,
      [billingId]: {
        ...prev[billingId],
        [itemIdx]: {
          ...prev[billingId][itemIdx],
          isClaimed: !prev[billingId][itemIdx]?.isClaimed,
        },
      },
    }));
    setHasSavedDecisions(false);
  };

  const setAllDecisions = (status) => {
    setHasSavedDecisions(false);

    setItemDecisions((prev) => {
      const next = {};
      billings.forEach((bill) => {
        next[bill.id] = {};
        (bill.itemDetails || []).forEach((item) => {
          const itemIdx = item.originalIdx;
          next[bill.id][itemIdx] = {
            status,
            hmoCovered: status === 'approved' ? Number(item.total || 0) : 0,
            isClaimed:
              prev[bill.id]?.[itemIdx]?.isClaimed ?? !!item.isClaimed,
          };
        });
      });
      return next;
    });
  };

  const allClaimed = useMemo(() => {
    if (billings.length === 0) return false;
    return billings.every((bill) =>
      (bill.itemDetails || []).every(
        (item) => itemDecisions[bill.id]?.[item.originalIdx]?.isClaimed,
      ),
    );
  }, [billings, itemDecisions]);

  const setAllClaimed = (targetClaimed = true) => {
    setHasSavedDecisions(false);
    setItemDecisions((prev) => {
      const next = { ...prev };
      billings.forEach((bill) => {
        if (!next[bill.id]) next[bill.id] = {};
        (bill.itemDetails || []).forEach((item) => {
          const itemIdx = item.originalIdx;
          next[bill.id][itemIdx] = {
            ...(prev[bill.id]?.[itemIdx] || {}),
            isClaimed: targetClaimed,
          };
        });
      });
      return next;
    });
  };

  const approvedTotal = useMemo(() => {
    let total = 0;
    billings.forEach((bill) => {
      (bill.itemDetails || []).forEach((item) => {
        const decision = itemDecisions[bill.id]?.[item.originalIdx];
        if (decision?.status === 'approved') {
          total += Number(item.total || 0);
        } else if (decision?.status === 'partial') {
          total += Number(decision.hmoCovered || 0);
        }
      });
    });
    return total;
  }, [billings, itemDecisions]);

  // ✅ Patient Pays total, computed the same way as approvedTotal (was broken/inline before)
  const patientPaysTotal = useMemo(() => {
    let total = 0;
    billings.forEach((bill) => {
      (bill.itemDetails || []).forEach((item) => {
        const decision = itemDecisions[bill.id]?.[item.originalIdx];
        const itemTotal = Number(item.total || 0);
        if (decision?.status === 'rejected') {
          total += itemTotal;
        } else if (decision?.status === 'partial') {
          total += itemTotal - Number(decision.hmoCovered || 0);
        }
      });
    });
    return total;
  }, [billings, itemDecisions]);

  const saveDecisions = async () => {
    await Promise.all(
      billings.map(async (pendingBill) => {
        const rawBill = rawBillings.find((b) => b.id === pendingBill.id);
        if (!rawBill) return;

        const updatedItems = (rawBill.itemDetails || []).map((item, idx) => {
          const decision = itemDecisions[pendingBill.id]?.[idx];
          if (!decision) {
            return item;
          }

          const itemTotal = Number(item.total || 0);

          let hmoCovered = 0;
          if (decision.status === 'approved') hmoCovered = itemTotal;
          else if (decision.status === 'partial')
            hmoCovered = Number(decision.hmoCovered || 0);
          else hmoCovered = 0;

          const patientPays = itemTotal - hmoCovered;

          return {
            ...item,
            hmoStatus: decision.status,
            hmoCovered,
            patientOwes: patientPays,
            isClaimed: decision.isClaimed || false,
            hmoApprovedBy: hmoUserName,
            hmoApprovedById: hmoUserId,
            hmoApprovedAt: new Date().toISOString(),
          };
        });

        const outstandingBill = updatedItems.reduce((sum, item) => {
          const itemTotal = Number(item.total || 0);
          const hmoCovered = Number(item.hmoCovered || 0);
          const patientOwes =
            item.patientOwes ??
            (item.hmoStatus === 'approved'
              ? 0
              : item.hmoStatus === 'partial'
                ? itemTotal - hmoCovered
                : itemTotal);
          return sum + Number(patientOwes);
        }, 0);

        await saveHmoReview(pendingBill.id, {
          itemDetails: updatedItems,
          outstandingBill,
          hmoReviewedBy: hmoUserName,
          hmoReviewedById: hmoUserId,
          hmoReviewedAt: new Date().toISOString(),
        });
      }),
    );
  };

  const handleSave = async () => {
    setSubmitting(true);
    try {
      await saveDecisions();
      setHasSavedDecisions(true);
      toast.success('HMO items saved');
      setReloadKey((k) => k + 1);
    } catch (err) {
      console.error('Save items error', err);
      toast.error(err?.response?.data?.message || 'Failed to save items');
    } finally {
      setSubmitting(false);
    }
  };

  const fullName = isViewingDependant
    ? dependantSnapshot?.fullName ||
      `${dependantSnapshot?.firstName || ''} ${dependantSnapshot?.lastName || ''}`.trim() ||
      'Dependant'
    : `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() ||
      'Unknown';

  const displayStatus = getStatusDisplayText(
    isViewingDependant ? dependantSnapshot?.status : patient?.status,
  );
  const badgeClass = getStatusBadgeClass(
    isViewingDependant ? dependantSnapshot?.status : patient?.status,
  );

  return (
    <HmoLayout>
      {loading && <KolakLoader fullscreen />}

      <div className="space-y-6 min-w-0">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Admission HMO Review</h1>
          </div>
          <button
            className="btn btn-sm btn-outline"
            onClick={() => navigate('/dashboard/hmo/admissions')}
          >
            ← Back To Admissions
          </button>
        </div>

            {/* Patient Info */}
            <PatientDetailsCard
              patient={patient}
              summarySubject={summarySubject}
              isViewingDependant={isViewingDependant}
            />

            <CurrentVitalsCard
              patient={summarySubject}
              latest={latestVital}
              loading={vitalsLoading}
              buttonHidden
            />

             <div className="shadow-xl card bg-base-100 mb-4">
            <div className="p-4 card-body">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-medium text-base-content">Latest Lab Result</h3>
                  {labLoading ? (
                    <div className="skeleton h-4 w-48 mt-2" />
                  ) : latestLab ? (
                    <div className="text-sm text-base-content/70 space-y-2">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="badge badge-sm badge-outline">
                          {latestLab?.forType}
                        </span>
                        <span className="font-semibold text-base-content">{latestLab?.forName}</span>
                      </div>
                      <div>
                        {latestLab?.result?.[0]?.code || latestLab?.result?.[0]?.value || '—'} • {latestLab?.createdAt ? formatNigeriaDateTime(latestLab.createdAt) : '—'}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-base-content/70">No lab results</div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    className="btn btn-outline btn-sm"
                    disabled={!latestLab}
                    onClick={() => latestLab && navigate(`/dashboard/hmo/labResults/${latestLab?._id || latestLab?.id}`)}
                  >
                    View Lab Result
                  </button>
                       <button
                  className="btn btn-outline btn-sm"
                  disabled={!labResults || labResults.length === 0}
                  onClick={() => navigate(`/dashboard/hmo/view-lab-results/${patientId}`, {
                    state: {
                      from: fromIncoming ? "incoming" : "patients",
                      patientSnapshot: patient,
                      dependantId,
                      dependantSnapshot: isViewingDependant ? (subject || dependantSnapshot) : null,
                    },
                  })}
                >
                  View All
                </button>
                </div>
              </div>
            </div>
          </div>
            <div className="flex gap-10 items-center mt-4">
              <SendPatientModal
                patientId={patient?.id || patientId}
                patient={patient}
                defaultDependantId={dependantId}
                defaultDependantLabel={fullName}
                lockSubject
                onUpdated={() => {
                refreshQueueCount();
                  navigate('/dashboard/hmo');
                }}
                allowedRoles={[
                  'nurse',
                  'doctor',
                  'medical-director',
                  'pharmacist',
                  'cashier',
                  'medical-laboratory', 'labtechnician',
                  'sonographer',
                  'nurse',
                ]}
              />
         </div>
           

            {admissionId && (
              <PendingUnbilledItemsCard
                mode="hmo"
                patientId={patientId}
                dependantId={dependantId}
                billings={rawBillings}
                admissionIdFilter={admissionId}
                onBillGenerated={() => setReloadKey((k) => k + 1)}
              />
            )}

            {Number(treatmentPreview?.totalAmount) > 0 && (
              <div className="mb-4 rounded-xl border border-warning/40 bg-warning/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  <p className="font-semibold">Ward items not billed yet</p>
                  <p className="text-base-content/70">
                    {treatmentPreview.itemDetails?.length || 0} item(s) given on the ward — ₦{Number(treatmentPreview.totalAmount).toLocaleString()}
                  </p>
                </div>
                <button className="btn btn-warning btn-sm" disabled={billingTreatment} onClick={handleBillTreatment}>
                  {billingTreatment ? 'Billing…' : 'Bill ward items'}
                </button>
              </div>
            )}

            {/* Bulk actions */}
            {!loading && billings.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                <button
                  className="btn btn-success btn-sm"
                  onClick={() => setAllDecisions('approved')}
                  disabled={submitting}
                >
                  Approve All
                </button>
                <button
                  className={`btn btn-sm ${allClaimed ? 'btn-outline btn-primary' : 'btn-primary'}`}
                  onClick={() => setAllClaimed(!allClaimed)}
                  disabled={submitting}
                >
                  {allClaimed ? '↺ Unclaim All' : '✓ Claim All'}
                </button>
                <button
                  className="btn btn-error btn-sm"
                  onClick={() => setAllDecisions('rejected')}
                  disabled={submitting}
                >
                  Reject All
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAllDecisions('pending')}
                  disabled={submitting}
                >
                  ↺ Reset All
                </button>
              </div>
            )}

            {/* Billing Items */}
            {loading ? (
              <div className="flex justify-center py-16">
                <div className="loading loading-spinner loading-lg" />
              </div>
            ) : billings.length === 0 ? (
              <div className="card bg-base-100 border border-base-200">
                <div className="card-body py-12 text-center text-base-content/50">
                  No billing items found for this patient.
                </div>
              </div>
            ) : (
              billings.map((bill) => (
                <div
                  key={bill.id}
                  className="card bg-base-100 border border-base-200 mb-4"
                >
                  <div className="card-body p-0">
                    {/* Bill Header */}
                    <div className="px-5 py-3 bg-base-200/40 border-b border-base-200 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold flex items-center">
                          Bill #{bill.id?.slice(-8)}
                          {bill.itemDetails?.some(item => !!item.admissionId) && (
                            <span className="badge badge-primary font-semibold text-xs ml-4">
                              🏥 Inpatient / Admission Bill
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-base-content/50 mt-1">
                          By {bill.raisedBy?.firstName}{' '}
                          {bill.raisedBy?.lastName} ·{' '}
                          {bill.raisedBy?.accountType}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold">
                          ₦{Number(bill.totalAmount || 0).toLocaleString()}
                        </p>
                        <p className="text-xs text-base-content/50">Total</p>
                        <p className="text-xs text-base-content/40 mt-1">
                          {bill.createdAt
                            ? formatNigeriaDate(bill.createdAt)
                            : '—'}
                        </p>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="table table-sm w-full">
                        <thead>
                          <tr className="border-b border-base-200">
                            <th>Description</th>
                            <th>Code</th>
                            <th className="text-right">Price</th>
                            <th className="text-right">Qty</th>
                            <th className="text-right">Total</th>
                            <th className="text-center w-28">
                              <div className="flex items-center justify-center gap-1.5">
                                <input
                                  type="checkbox"
                                  className="checkbox checkbox-xs checkbox-primary"
                                  checked={allClaimed}
                                  onChange={() => setAllClaimed(!allClaimed)}
                                  disabled={submitting}
                                  title={allClaimed ? "Unclaim all" : "Claim all"}
                                />
                                <span>Claimed</span>
                              </div>
                            </th>
                            <th className="text-center w-48">HMO Decision</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(bill.itemDetails || []).map((item) => {
                            const idx = item.originalIdx;
                            const decisionStatus =
                              itemDecisions[bill.id]?.[idx]?.status ||
                              'pending';
                            return (
                              <tr
                                key={idx}
                                className={`border-b border-base-200 last:border-0 transition-colors ${
                                  decisionStatus === 'approved'
                                    ? 'bg-success/5'
                                    : decisionStatus === 'rejected'
                                      ? 'bg-error/5'
                                      : 'hover:bg-base-200/30'
                                }`}
                              >
                                <td>
                                  <p className="font-medium">
                                    {item.description}
                                  </p>
                                  {item.prescriptionId && (
                                    <MedicationAvailabilityBadge
                                      availability={item.availability}
                                      pharmacistVerified={item.pharmacistVerified}
                                    />
                                  )}
                                  {(() => {
                                    const d = itemDecisions[bill.id]?.[idx];
                                    if (d?.status === 'approved')
                                      return (
                                        <span className="text-xs text-success">
                                          HMO Covers Full ₦
                                          {Number(item.total).toLocaleString()}
                                        </span>
                                      );
                                    if (d?.status === 'rejected')
                                      return (
                                        <span className="text-xs text-error">
                                          Patient Self-Pay ₦
                                          {Number(item.total).toLocaleString()}
                                        </span>
                                      );
                                    if (d?.status === 'partial')
                                      return (
                                        <span className="text-xs text-warning">
                                          Partial — HMO: ₦
                                          {Number(
                                            d.hmoCovered || 0,
                                          ).toLocaleString()}{' '}
                                          · Patient: ₦
                                          {(
                                            Number(item.total) -
                                            Number(d.hmoCovered || 0)
                                          ).toLocaleString()}
                                        </span>
                                      );
                                    return null;
                                  })()}
                                </td>
                                <td className="text-xs text-base-content/60">
                                  {item.code}
                                </td>
                                <td className="text-right">
                                  ₦{Number(item.price || 0).toLocaleString()}
                                </td>
                                <td className="text-right">{item.quantity}</td>
                                <td className="text-right font-medium">
                                  ₦{Number(item.total || 0).toLocaleString()}
                                </td>
                                <td className="text-center">
                                  <input
                                    type="checkbox"
                                    className="checkbox checkbox-sm checkbox-primary"
                                    checked={!!itemDecisions[bill.id]?.[idx]?.isClaimed}
                                    onChange={() => toggleClaimed(bill.id, idx)}
                                    disabled={submitting}
                                    title="Toggle Claimed status"
                                  />
                                </td>
                                <td className="text-center">
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="flex items-center gap-1">
                                      <button
                                        className={`btn btn-xs ${
                                          itemDecisions[bill.id]?.[idx]
                                            ?.status === 'approved'
                                            ? 'btn-success'
                                            : 'btn-outline btn-success'
                                        }`}
                                        onClick={() =>
                                          setDecision(
                                            bill.id,
                                            idx,
                                            itemDecisions[bill.id]?.[idx]
                                              ?.status === 'approved'
                                              ? 'pending'
                                              : 'approved',
                                            item.total,
                                          )
                                        }
                                        disabled={submitting}
                                      >
                                        ✓ Full
                                      </button>
                                      <button
                                        className={`btn btn-xs ${
                                          itemDecisions[bill.id]?.[idx]
                                            ?.status === 'partial'
                                            ? 'btn-warning'
                                            : 'btn-outline btn-warning'
                                        }`}
                                        onClick={() =>
                                          setDecision(
                                            bill.id,
                                            idx,
                                            itemDecisions[bill.id]?.[idx]
                                              ?.status === 'partial'
                                              ? 'pending'
                                              : 'partial',
                                            0,
                                          )
                                        }
                                        disabled={submitting}
                                      >
                                        ½ Partial
                                      </button>
                                      <button
                                        className={`btn btn-xs ${
                                          itemDecisions[bill.id]?.[idx]
                                            ?.status === 'rejected'
                                            ? 'btn-error'
                                            : 'btn-outline btn-error'
                                        }`}
                                        onClick={() =>
                                          setDecision(
                                            bill.id,
                                            idx,
                                            itemDecisions[bill.id]?.[idx]
                                              ?.status === 'rejected'
                                              ? 'pending'
                                              : 'rejected',
                                            0,
                                          )
                                        }
                                        disabled={submitting}
                                      >
                                        ✕ None
                                      </button>
                                    </div>

                                    {itemDecisions[bill.id]?.[idx]?.status ===
                                      'partial' && (
                                      <div className="flex items-center gap-1 mt-1">
                                        <span className="text-xs text-base-content/60">
                                          ₦
                                        </span>
                                        <input
                                          type="number"
                                          className="input input-bordered input-xs w-24 text-right"
                                          placeholder="HMO amount"
                                          min={0}
                                          max={Number(item.total || 0)}
                                          value={
                                            itemDecisions[bill.id]?.[idx]
                                              ?.hmoCovered || ''
                                          }
                                          onChange={(e) => {
                                            const val = Math.min(
                                              Number(e.target.value) || 0,
                                              Number(item.total || 0),
                                            );
                                            setDecision(
                                              bill.id,
                                              idx,
                                              'partial',
                                              val,
                                            );
                                          }}
                                          disabled={submitting}
                                        />
                                        <span className="text-xs text-base-content/40">
                                          / ₦
                                          {Number(
                                            item.total || 0,
                                          ).toLocaleString()}
                                        </span>
                                      </div>
                                    )}

                                    {itemDecisions[bill.id]?.[idx]?.status ===
                                      'partial' && (
                                      <div className="text-xs mt-0.5">
                                        <span className="text-success">
                                          HMO: ₦
                                          {Number(
                                            itemDecisions[bill.id]?.[idx]
                                              ?.hmoCovered || 0,
                                          ).toLocaleString()}
                                        </span>
                                        <span className="text-base-content/40 mx-1">
                                          ·
                                        </span>
                                        <span className="text-error">
                                          Patient: ₦
                                          {(
                                            Number(item.total || 0) -
                                            Number(
                                              itemDecisions[bill.id]?.[idx]
                                                ?.hmoCovered || 0,
                                            )
                                          ).toLocaleString()}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ))
            )}

            {/* Submit Footer */}
            {!loading && billings.length > 0 && (
              <div className="card bg-base-100 border border-base-200 mt-6">
                <div className="card-body p-5">
                  <div className="flex items-center justify-between flex-wrap gap-4">
                    <div className="space-y-1">
                      <p className="text-sm text-base-content/60">
                        Total Pending Bill:{' '}
                        <span className="font-medium text-base-content">
                          ₦
                          {billings
                            .reduce((sum, b) => {
                              const bTotal = (b.itemDetails || []).reduce(
                                (itemSum, i) =>
                                  itemSum + Number(i.total || 0),
                                0
                              );
                              return sum + bTotal;
                            }, 0)
                            .toLocaleString()}
                        </span>
                      </p>

                      {approvedTotal > 0 && (
                        <p className="text-sm text-success font-medium">
                          ✓ HMO Covers: ₦{approvedTotal.toLocaleString()}
                        </p>
                      )}

                      {/* ✅ fixed: uses patientPaysTotal (rejected + partial patient share), was comparing object to string before */}
                      {patientPaysTotal > 0 && (
                        <p className="text-sm text-error font-medium">
                          ✕ Patient Pays: ₦{patientPaysTotal.toLocaleString()}
                        </p>
                      )}

                      {(() => {
                        const hasPending = billings.some((bill) =>
                          (bill.itemDetails || []).some(
                            (item) =>
                              !itemDecisions[bill.id]?.[item.originalIdx] ||
                              itemDecisions[bill.id]?.[item.originalIdx]?.status ===
                                'pending',
                          ),
                        );
                        return hasPending ? (
                          <p className="text-xs text-warning">
                            ⚠ Some items still need a decision
                          </p>
                        ) : null;
                      })()}
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={handleSave}
                        disabled={submitting || billings.length === 0}
                      >
                        {submitting ? (
                          <span className="loading loading-spinner loading-sm" />
                        ) : (
                          'Save items'
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <PatientHmoHistory
              patientId={patient?.id || patientId}
              dependantId={dependantId}
            />
            <WhatChanged patientId={patientId} dependantId={dependantId} />
          </div>
    </HmoLayout>
  );
};

export default HmoAdmissionDetails;

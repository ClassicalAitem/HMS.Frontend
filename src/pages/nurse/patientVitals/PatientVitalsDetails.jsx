import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { EmptyState } from "@/components/common";
import { NurseLayout } from "@/layouts/nurse";
import { DoctorLayout } from "@/layouts/doctor";
import { useAppSelector } from "@/store/hooks";
import { getVitalsByPatient, createVital, updateVital, normalizeVitalsResponse, getLatestVital, sortVitalsByTime } from "@/services/api/vitalsAPI";
import { getPatientById } from "@/services/api/patientsAPI";
import { updatePatientStatus } from "@/services/api/patientsAPI";
import { getConsultations } from "@/services/api/consultationAPI";
import { getLabResults } from "@/services/api/labResultsAPI";
import { getPrescriptionsForConsultation } from "@/services/api/prescriptionsAPI";
import { getAllAppointments } from "@/services/api/appointmentsAPI";
import { getPrescriptionByPatientId } from "@/services/api/prescriptionsAPI";
import { getAnteNatalRecordByPatientId } from "@/services/api/anteNatalAPI";
import { usersAPI } from "@/services/api/usersAPI";
import SendPatientModal from "@/components/modals/SendPatientModal";
import { toast } from "react-hot-toast";
import { hasStatus, mergePatientStatus } from "@/utils/statusUtils";
import { formatNigeriaDate, formatNigeriaDateTime, formatNigeriaTime } from "@/utils/formatDateTimeUtils";
import { PATIENT_STATUS } from "@/constants/patientStatus";
// Use DaisyUI/Tailwind skeletons to match nurse dashboard styling
import { FiHeart, FiClock } from "react-icons/fi";
import { TbHeartbeat } from "react-icons/tb";
import { LuActivity, LuDroplet, LuThermometer } from "react-icons/lu";
import { GiBodyHeight, GiWeightLiftingUp } from "react-icons/gi";
import InjectionModals from "../incoming/modals/InjectionModals";
import SamplingModals from '@/pages/nurse/incoming/modals/SamplingModals';
import { getAllDependantsForPatient, updateDependantStatus, getDependantById } from "@/services/api/dependantAPI";
import CreateBillModal from "@/components/modals/CreateBillModal";
import DoctorBillModal from "@/components/modals/DoctorBillModal";
import { fetchPatientById } from "@/store/slices/patientsSlice";
import { useDispatch } from "react-redux";
import PatientOrdersPanel from "@/components/common/PatientOrderPanel";
import PatientCardTypeInfo from "@/components/common/PatientCardTypeInfo";
import CurrentVitalsCard from "@/components/doctor/patient/CurrentVitalsCard";
import VitalsHistoryTable from "@/components/doctor/patient/VitalsHistoryTable";
import ViewAllVitals from "./ViewAllPatientVitals";
import { getInvestigationByPatientId } from "@/services/api/investigationAPI";
import { getAdmissionByPatientId } from "@/services/api/admissionApi";
import { getServiceCharges } from "@/services/api/serviceChargesAPI";
import AdmissionHistoryTable from "@/components/doctor/patient/AdmissionHistoryTable";
import KolakLoader from "@/components/common/KolakLoader";
import PatientDetailsCard from "@/components/common/PatientDetailsCard";
import AppointmentDetailsModal from "@/components/modals/AppointmentDetailsModal";
import ConsultationDetailModal from "@/components/modals/ConsultationDetailModal";
import AntenatalDetailModal from "@/components/modals/AntenatalDetailModal";


const PatientVitalsDetails = () => {
  const { patientId: routePatientId, dependantId: routeDependantId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const dependantId = routeDependantId || location?.state?.dependantId || null;
  const dependantSnapshot = location?.state?.dependantSnapshot || null;
  const isViewingDependant = !!dependantId;
  const [resolvedPatientId, setResolvedPatientId] = useState(
    routePatientId || location?.state?.patientId || location?.state?.parentPatientId || dependantSnapshot?.patientId || null
  );
  const patientId = resolvedPatientId || routePatientId;
  const [subject, setSubject] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);
  const fromIncoming = location?.state?.from === 'incoming';
  const { user } = useAppSelector((state) => state.auth);
  const role = String(user?.role || '').toLowerCase();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [vitals, setVitals] = useState([]);
  const [patient, setPatient] = useState(null);
  // Record vitals modal state
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [isRecordInjection, setIsRecordInjection] = useState(false);
  const [isRecordSampling, setIsRecordSampling] = useState(false);
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordError, setRecordError] = useState("");
  const [editingVitalId, setEditingVitalId] = useState(null);
  const [recordForm, setRecordForm] = useState({ bp: "", pulse: "", temperature: "", weight: "", spo2: "", height: "", respiratoryRate: "", notes: "" });
  const [selectedDependantId, setSelectedDependantId] = useState(null);
  const [isSendDoctorOpen, setIsSendDoctorOpen] = useState(false);
  const [dependants, setDependants] = useState([]);
  const [dependantsLoading, setDependantsLoading] = useState(true);
  const [isCreateBillOpen, setIsCreateBillOpen] = useState(false);
  const [isReviewBillOpen, setIsReviewBillOpen] = useState(false);
  const [antenatalRecords, setAntenatalRecords] = useState([]);
  const [antenatalLoading, setAntenatalLoading] = useState(true);
  const [selectedAntenatalRecord, setSelectedAntenatalRecord] = useState(null);
  const [selectedAntenatalModal, setSelectedAntenatalModal] = useState(null);
  const [prescriptionsLoading, setPrescriptionsLoading] = useState(false);
  // Doctor's consultation data
  const [consultations, setConsultations] = useState([]);
  const [consultation, setConsultation] = useState(null);
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [prescriptionsByConsultation, setPrescriptionsByConsultation] = useState({});
  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(false);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState(null);
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [prescriptions, setPrescriptions] = useState([]);
  const [investigations, setInvestigations] = useState([]);
  const [consultationLoading, setConsultationLoading] = useState(false);
  const [admissions, setAdmissions] = useState([]);
  const [admissionsLoading, setAdmissionsLoading] = useState(false);
  // Track if prescription/investigation failed to load
  const [prescriptionError, setPrescriptionError] = useState(false);
  const [investigationError, setInvestigationError] = useState(false);
  const [labResults, setLabResults] = useState([]);
  const [labLoading, setLabLoading] = useState(false);



  // Vitals pagination
  const [vitalsPage, setVitalsPage] = useState(1);
  const vitalsPerPage = 8;
  // Nurse name cache
  const [nurseNameById, setNurseNameById] = useState({});

  // Use patient snapshot from navigation if available to render immediately
  useEffect(() => {
    const snap = location?.state?.patientSnapshot;
    if (snap) {
      setPatient((prev) => prev || snap);
    }
  }, [location?.state, patientId]);

  // Sync route params or state into resolvedPatientId
  useEffect(() => {
    if (routePatientId) {
      setResolvedPatientId(routePatientId);
    } else if (location?.state?.patientId) {
      setResolvedPatientId(location.state.patientId);
    } else if (location?.state?.parentPatientId) {
      setResolvedPatientId(location.state.parentPatientId);
    } else if (dependantSnapshot?.patientId) {
      setResolvedPatientId(dependantSnapshot.patientId);
    }
  }, [routePatientId, location?.state, dependantSnapshot]);

  // Load subject (dependant or patient) and resolve parent patient if missing
  useEffect(() => {
    let mounted = true;
    const loadSubjectData = async () => {
      setSubjectLoading(true);
      if (isViewingDependant) {
        if (dependantSnapshot) {
          if (mounted) setSubject(dependantSnapshot);
          if (mounted && !resolvedPatientId && dependantSnapshot.patientId) {
            setResolvedPatientId(dependantSnapshot.patientId);
          }
          if (mounted) setSubjectLoading(false);
        } else if (dependantId) {
          try {
            const dr = await getDependantById(dependantId);
            const dep = dr?.data?.data?.dependant ?? dr?.data?.dependant ?? dr?.data ?? dr;
            if (mounted && dep) {
              setSubject(dep);
              if (!resolvedPatientId && dep.patientId) {
                setResolvedPatientId(dep.patientId);
              }
            }
          } catch (depErr) {
            console.error("Error loading dependant details:", depErr);
          } finally {
            if (mounted) setSubjectLoading(false);
          }
        } else {
          if (mounted) setSubjectLoading(false);
        }
      } else {
        if (mounted) setSubject(patient);
        if (mounted) setSubjectLoading(false);
      }
    };
    loadSubjectData();
    return () => { mounted = false; };
  }, [isViewingDependant, dependantSnapshot, dependantId, patient, resolvedPatientId]);

  // Open injection modal automatically if routed with openInjectionModal or action
  useEffect(() => {
    if (location?.state?.openInjectionModal || location?.state?.action === 'injection') {
      setIsRecordInjection(true);
    }
  }, [location?.state]);

  useEffect(() => {
    if (!patientId) return;
    let mounted = true;
    const load = async () => {
      try {
        setLoading(true);

        // Fetch vitals for this patient
        const res = await getVitalsByPatient(patientId);
        const list = normalizeVitalsResponse(res);
        const scoped = isViewingDependant
          ? list.filter(v => String(v.dependantId) === String(dependantId))
          : list.filter(v => !v.dependantId);
        if (mounted) setVitals(scoped);

        // Try to infer patient info from vitals; fallback to patient API
        let primaryPatient = list?.[0]?.patient;
        if (!primaryPatient) {
          try {
            const pRes = await getPatientById(patientId);
            primaryPatient = pRes?.data ?? pRes;
          } catch (e) {
            console.warn("PatientVitalsDetails: fallback patient fetch failed", e);
          }
        }
        if (mounted && primaryPatient) setPatient(primaryPatient);
      } catch (e) {
        console.error("PatientVitalsDetails: fetch error", e);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [patientId, isViewingDependant, dependantId]);

  // Get All Dependant
useEffect(() => {
  if (!patientId) return;
  let mounted = true;

  const fetchDependant = async () => {
    try {
      setDependantsLoading(true);

      const res = await getAllDependantsForPatient(patientId);

      const raw =
        res?.data?.data?.dependants ??
        res?.data?.dependants ??
        res?.data ??
        [];

      if (mounted) {
        setDependants(Array.isArray(raw) ? raw : []);
      }
    } catch (error) {
      console.error('Error fetching dependant data:', error);
    } finally {
      if (mounted) setDependantsLoading(false);
    }
  };

  fetchDependant();
  return () => { mounted = false; };
}, [patientId]);

const summarySubject = useMemo(() => {
  const guardian = patient || {};

  if (!isViewingDependant) {
    return {
      ...guardian,
      fullName: guardian.fullName || `${guardian.firstName || ''} ${guardian.lastName || ''}`.trim() || 'Unknown',
    };
  }

  const dep = subject || dependantSnapshot || {};
  const ownHmos = Array.isArray(guardian.hmos)
    ? guardian.hmos.filter(h => String(h.dependantId) === String(dep.id || dep._id || dependantId))
    : [];
  return {
    phone: guardian.phone,
    phoneNumber: guardian.phoneNumber,
    hospitalId: guardian.hospitalId,
    cardType: guardian.cardType,
    familyName: guardian.familyName,
    companyName: guardian.companyName,
    id: dep.id || dep._id || dependantId,
    firstName: dep.firstName,
    middleName: dep.middleName,
    lastName: dep.lastName,
    fullName: dep.fullName || `${dep.firstName || ''} ${dep.lastName || ''}`.trim(),
    gender: dep.gender,
    dob: dep.dob || dep.dateOfBirth || dep.birthDate,
    status: dep.status || dependantSnapshot?.status || 'Unknown',
    statusSenderName: dep.statusSenderName || dependantSnapshot?.statusSenderName,
    statusUser: dep.statusUser || dependantSnapshot?.statusUser,
    updatedAt: dep.updatedAt || dependantSnapshot?.updatedAt,
    relationshipType: dep.relationshipType,
    hmos: ownHmos,
  };
}, [isViewingDependant, subject, dependantSnapshot, patient, dependantId]);
// Fetch antenatal records (nurse view)
useEffect(() => {
  if (!patientId) return;
  let mounted = true;
  const fetchAntenatal = async () => {
    setAntenatalLoading(true);
    try {
      const records = await getAnteNatalRecordByPatientId(patientId);
      const unwrapped = Array.isArray(records)
        ? (records.some(r => r?.presentPregnancy || r?.presentPregnancyHistories || r?.medicalHistories)
            ? records.map((r, i) => ({ ...r, __originalIndex: r.__originalIndex ?? i }))
            : records.flatMap(w => (w.anteNatalRecords || []).map((r, i) => ({ ...r, __wrapperId: w._id, __originalIndex: i }))))
        : (Array.isArray(records?.anteNatalRecords)
            ? records.anteNatalRecords.map((r, i) => ({ ...r, __originalIndex: i }))
            : []);
      const scoped = isViewingDependant
        ? unwrapped.filter(r => String(r?.dependantId) === String(dependantId))
        : unwrapped.filter(r => !r?.dependantId);
      if (mounted) setAntenatalRecords(scoped);
    } catch (error) {
      console.error('Error fetching antenatal records:', error);
      if (mounted) setAntenatalRecords([]);
    } finally {
      if (mounted) setAntenatalLoading(false);
    }
  };

  fetchAntenatal();

  return () => { mounted = false; };
}, [patientId, isViewingDependant, dependantId]);

// Fetch admissions (nurse read-only view)
useEffect(() => {
  if (!patientId) return;
  let mounted = true;
  const fetchAdmissions = async () => {
    setAdmissionsLoading(true);
    try {
      const [admRes, chargesRes] = await Promise.allSettled([
        getAdmissionByPatientId(patientId),
        getServiceCharges(),
      ]);

      // Build serviceChargeId -> admissionCovered[] lookup
      let coveredById = {};
      if (chargesRes.status === 'fulfilled') {
        const rawCharges = chargesRes.value?.data ?? chargesRes.value ?? [];
        const chargesList = Array.isArray(rawCharges) ? rawCharges : (rawCharges?.data ?? []);
        chargesList.forEach((c) => {
          const id = c?._id || c?.id;
          if (id) coveredById[id] = Array.isArray(c?.admissionCovered) ? c.admissionCovered : [];
        });
      }

      if (admRes.status !== 'fulfilled') throw admRes.reason;
      const rawData = admRes.value?.data ?? admRes.value;
      let list = [];
      if (Array.isArray(rawData)) {
        list = rawData;
      } else if (rawData && typeof rawData === 'object' && Object.keys(rawData).length > 0) {
        list = [rawData];
      }
      // Attach admissionCovered onto each admission item via its serviceChargeId
      const withCovered = list.map((a) => ({
        ...a,
        admissions: (a?.admissions || []).map((item) => ({
          ...item,
          admissionCovered: coveredById[item?.serviceChargeId] || [],
        })),
      }));
      const scoped = isViewingDependant
        ? withCovered.filter(a => String(a?.dependantId) === String(dependantId))
        : withCovered.filter(a => !a?.dependantId);
      if (mounted) setAdmissions(scoped);
    } catch (error) {
      console.error('Error fetching admissions:', error);
      if (mounted) setAdmissions([]);
    } finally {
      if (mounted) setAdmissionsLoading(false);
    }
  };

  fetchAdmissions();

  return () => { mounted = false; };
}, [patientId, isViewingDependant, dependantId]);

// Fetch doctor's consultation data
useEffect(() => {
  if (!patientId) return;
  let mounted = true;

  const fetchConsultationData = async () => {
    try {
      setConsultationLoading(true);
      setAppointmentsLoading(true);

      const [consultationRes, appointmentRes] = await Promise.all([
        getConsultations({ patientId }),
        getAllAppointments({ patientId }),
      ]);

      const consultationRaw = consultationRes?.data?.data ?? consultationRes?.data ?? consultationRes ?? [];
      const allConsults = Array.isArray(consultationRaw) ? consultationRaw : consultationRaw?.consultations ?? [];
      const scopedConsults = allConsults
        .filter(c =>
          String(c.patientId) === String(patientId) &&
          (isViewingDependant ? String(c.dependantId) === String(dependantId) : !c.dependantId)
        )
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      if (mounted) {
        setConsultations(scopedConsults);
        setConsultation(scopedConsults[0] || null);
      }

      const appointmentRaw = appointmentRes?.data?.data ?? appointmentRes?.data ?? appointmentRes ?? [];
      const allAppointments = Array.isArray(appointmentRaw) ? appointmentRaw : appointmentRaw?.appointments ?? [];
      const scopedAppointments = allAppointments
        .filter(a =>
          String(a.patientId) === String(patientId) &&
          (isViewingDependant ? String(a.dependantId) === String(dependantId) : !a.dependantId)
        )
        .sort((a, b) => new Date(`${b.appointmentDate || ''} ${b.appointmentTime || ''}`) - new Date(`${a.appointmentDate || ''} ${a.appointmentTime || ''}`));
      if (mounted) setAppointments(scopedAppointments);

      const [presRes, invRes] = await Promise.allSettled([
        getPrescriptionByPatientId(patientId),
        getInvestigationByPatientId(patientId)
      ]);

      // ================= PRESCRIPTIONS =================
      let presList = [];

      if (presRes.status === "fulfilled") {
        const raw = presRes.value;

        const data =
          raw?.data?.data ??
          raw?.data ??
          raw;

        presList = Array.isArray(data)
          ? data
          : data
          ? [data]
          : [];
      }

      presList = isViewingDependant ? presList.filter(p => String(p.dependantId) === String(dependantId)) : presList.filter(p => !p.dependantId);
      if (mounted) {
        setPrescriptions(presList);
        setPrescriptionError(presList.length === 0);
      }

      // ================= INVESTIGATIONS =================
      let invList = [];

      if (invRes.status === "fulfilled") {
        const raw = invRes.value;

        const data =
          raw?.data?.data ??
          raw?.data ??
          raw;

        invList = Array.isArray(data)
          ? data
          : data
          ? [data]
          : [];
      }

      if (mounted) {
        setInvestigations(invList);
        setInvestigationError(invList.length === 0);
      }
    } catch (error) {
      console.error("consultation fetch error", error);
      if (mounted) {
        setConsultations([]);
        setConsultation(null);
        setPrescriptionsByConsultation({});
        setAppointments([]);
      }
    } finally {
      if (mounted) {
        setConsultationLoading(false);
        setAppointmentsLoading(false);
      }
    }
  };


  fetchConsultationData();

  return () => {
    mounted = false;
  };
}, [patientId, isViewingDependant, dependantId]);

  // Load lab results for nurse view
  useEffect(() => {
    let mounted = true;
    const loadLabs = async () => {
      const pid = resolvedPatientId || patientId;
      if (!pid) return;
      try {
        setLabLoading(true);
        const res = await getLabResults({ patientId: pid });
        const raw = res?.data ?? res ?? [];
        let list = Array.isArray(raw) ? raw : (raw?.data ?? []);
        if (mounted) setLabResults(list);
      } catch (err) {
        console.warn("Failed to load lab results for nurse view", err);
      } finally {
        if (mounted) setLabLoading(false);
      }
    };
    loadLabs();
    return () => { mounted = false; };
  }, [resolvedPatientId, patientId]);

  const latestLab = useMemo(() => {
    if (!Array.isArray(labResults) || labResults.length === 0) return null;
    const sorted = labResults
      .slice()
      .sort((a, b) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime());
    const latest = sorted[0];
    if (!latest) return null;

    const isDep = isViewingDependant;
    const forName = isDep
      ? `${subject?.firstName || ''} ${subject?.lastName || ''}`.trim() || 'Dependant'
      : `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || 'Patient';

    return {
      ...latest,
      forType: isDep ? 'Dependant' : 'Patient',
      forName,
    };
  }, [labResults, isViewingDependant, subject, patient]);


  // Helper: Normalize API response structure
  const normalizeUserResponse = (response) => {
    if (response?.data?.data) return response.data.data;
    if (response?.data) return response.data;
    return response;
  };

  // Helper: Get nurse display name from nurse object
  const getNurseDisplayName = (nurse) => {
    if (!nurse) return '';
    if (typeof nurse === 'string') return nurse;
    if (nurse.fullName) return nurse.fullName;
    if (nurse.firstName || nurse.lastName) {
      return `${nurse.firstName || ''} ${nurse.lastName || ''}`.trim();
    }
    return '';
  };

  // Helper: Get nurse ID from various vital record structures
  const getNurseId = (vital) => {
    if (!vital) return null;
    if (typeof vital.nurseId === 'string' || typeof vital.nurseId === 'object') return vital.nurseId;
    if (vital.nurse?.id) return vital.nurse.id;
    if (vital.nurse?._id) return vital.nurse._id;
    return null;
  };

  // Helper: Get nurse display name for a vital record
  const getNurseName = (vital) => {
    if (!vital) return 'Unknown Nurse';
    if (vital.nurseName) return vital.nurseName;
    if (vital.nurse && typeof vital.nurse === 'object') {
      return getNurseDisplayName(vital.nurse) || 'Unknown Nurse';
    }
    const nurseId = getNurseId(vital);
    if (nurseId && nurseNameById[nurseId]) {
      return nurseNameById[nurseId];
    }
    return 'Unknown Nurse';
  };

  // Helper: Load nurse names for all vitals
  const loadNurseNames = useCallback(async () => {
    if (!Array.isArray(vitals) || vitals.length === 0) return;

    const nurseIds = new Set();
    vitals.forEach((vital) => {
      const nurseId = getNurseId(vital);
      if (nurseId && !nurseNameById[nurseId]) {
        nurseIds.add(nurseId);
      }
    });

    if (nurseIds.size === 0) return;

    try {
      const responses = await Promise.allSettled(
        Array.from(nurseIds).map((id) => usersAPI.getUserById(id))
      );

      const newNurseNames = {};
      responses.forEach((result, index) => {
        const nurseId = Array.from(nurseIds)[index];
        if (result.status === 'fulfilled') {
          const userData = normalizeUserResponse(result.value);
          newNurseNames[nurseId] = getNurseDisplayName(userData) || 'Unknown Nurse';
        } else {
          newNurseNames[nurseId] = 'Unknown Nurse';
        }
      });

      setNurseNameById((prev) => ({ ...prev, ...newNurseNames }));
    } catch (e) {
      console.error('Error loading nurse names:', e);
    }
  }, [vitals, nurseNameById]);

  const latest = useMemo(() => getLatestVital(vitals), [vitals]);

  // Sort vitals history by time descending so latest appears first
  const sortedVitals = useMemo(() => sortVitalsByTime(vitals), [vitals]);

  const currentSubject = useMemo(() => {
    if (!latest) return patient;
    if (latest.dependant && typeof latest.dependant === 'object') return latest.dependant;
    if (latest.dependantId) {
      const found = dependants.find((d) => (d?.id || '') === latest.dependantId);
      if (found) return found;
    }
    return patient;
  }, [latest, patient, dependants]);

  const sortedDependants = useMemo(() => {
    if (!Array.isArray(dependants)) return [];
    return [...dependants].sort((a, b) => {
      const at = new Date(a?.createdAt || 0).getTime();
      const bt = new Date(b?.createdAt || 0).getTime();
      return bt - at;
    });
  }, [dependants]);

  const patientUUID = patient?.id || location?.state?.patientSnapshot?.id || "";
  const subjectUUID = currentSubject?.id || patientUUID;
  const subjectHospitalId = currentSubject?.hospitalId || patient?.hospitalId || location?.state?.patientSnapshot?.hospitalId || patientId || "";
  const subjectName = currentSubject?.fullName || `${currentSubject?.firstName || ''} ${currentSubject?.lastName || ''}`.trim() || 'Unknown';

  // Load nurse names when vitals change
  useEffect(() => {
    loadNurseNames();
  }, [loadNurseNames]);

    const enrichedVitals = useMemo(() =>
      Array.isArray(sortedVitals)
        ? sortedVitals.map(vital => {
            const isDependant = !!vital.dependantId;
  
            const dependant = isDependant
              ? dependants.find(
                  d => d.id === vital.dependantId || d._id === vital.dependantId
                )
              : null;
  
            const forName = isDependant
              ? dependant
                ? `${dependant.firstName || ''} ${dependant.lastName || ''}`.trim()
                : 'Dependant'
              : `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim();
  
            return {
              ...vital,
              isForDependant: isDependant,
              forName,
              nurseName: getNurseName(vital)
            };
          })
        : [],
      [sortedVitals, dependants, patient, nurseNameById]
    );
  
   
    const enrichedLatest = useMemo(() => enrichedVitals[0] || latest, [enrichedVitals, latest]);
  

  const LayoutComponent = (role === 'doctor' || role === 'medical-director') ? DoctorLayout : NurseLayout;

  return (
    <LayoutComponent>
      {loading && <KolakLoader fullscreen />}

      <div className="flex flex-col min-w-0">
        {/* Header actions */}
        <div className="flex justify-between items-center mb-4">
            <div>
              <h1 className="text-2xl font-bold text-base-content">Patient Details</h1>
              <p className="text-sm text-base-content/70">Vitals overview and history</p>
            </div>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (location?.state?.from === 'appointment') {
                  navigate('/dashboard/nurse/appointments');
                  return;
                }
                const base = role === 'doctor' || role === 'medical-director' ? '/dashboard/doctor' : '/dashboard/nurse';
                const backPath = fromIncoming ? `${base}/incoming` : role === 'doctor' || role === 'medical-director' ? `${base}/patientVitals` : `${base}/patient`;
                navigate(backPath);
              }}
            >
              {location?.state?.from === 'appointment' ? 'Back to Appointments' : fromIncoming ? 'Back to Incoming' : 'Back to Patients'}
            </button>
          </div>

          {/* Patient card */}
            <PatientDetailsCard
              patient={patient}
              summarySubject={summarySubject}
              isViewingDependant={isViewingDependant}
            />
              

          {isViewingDependant && summarySubject?.fullName && (
              <div className="mb-4 text-sm text-base-content/70">
                Viewing records for <strong>{summarySubject.fullName}</strong>
                {summarySubject.relationshipType ? ` (${summarySubject.relationshipType})` : ""}
                {' '}— Dependant of <strong>{patient?.fullName || `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim()}</strong>
              </div>
            )}
            <SendPatientModal
              patientId={patientUUID || patientId}
              patient={patient}
              defaultDependantId={dependantId}
              defaultDependantLabel={summarySubject?.fullName}
              lockSubject
              onUpdated={() => navigate('/dashboard/nurse')}
              allowedRoles={['doctor', 'medical-director', 'pharmacist', 'medical-laboratory', 'labtechnician', 'cashier', 'hmo']}
              containerClass="flex flex-wrap gap-2"
            />

          {/* Current vitals */}
          <div className="shadow-xl card bg-base-100 mb-4">
            <div className="p-4 card-body">
              {/* Header matching design */}
              <div className="flex justify-between items-center mb-3">
                
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Record Vitals - Primary if AWAITING_VITALS */}
                    <button
                      className={`btn btn-sm ${
                        hasStatus(summarySubject?.status, PATIENT_STATUS.AWAITING_VITALS)
                          ? "btn-success"
                          : "btn-outline"
                      }`}
                      onClick={() => { setIsRecordOpen(true); setEditingVitalId(null); }}
                    >
                      + Record Vitals
                      {hasStatus(summarySubject?.status, PATIENT_STATUS.AWAITING_VITALS) && (
                        <span className="badge badge-xs badge-warning ml-1">Primary</span>
                      )}
                    </button>

                    {/* Edit Vitals */}
                    {latest && (
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setEditingVitalId(latest?.id || latest?._id || null);
                          setRecordForm({
                            bp: latest?.bp || latest?.bloodPressure || "",
                            pulse: latest?.pulse || latest?.heartRate || "",
                            temperature: latest?.temperature || "",
                            weight: latest?.weight || "",
                            spo2: latest?.spo2 || latest?.oxygenSaturation || latest?.oxygen || "",
                            height: latest?.height || "",
                            respiratoryRate: latest?.respiratoryRate || "",
                            notes: latest?.notes || "",
                          });
                          setIsRecordOpen(true);
                        }}
                      >
                        Edit Vitals
                      </button>
                    )}

                    {/* Record Injection - Primary if AWAITING_INJECTION */}
                    <button
                      className={`btn btn-sm ${
                        hasStatus(summarySubject?.status, PATIENT_STATUS.AWAITING_INJECTION)
                          ? "btn-success"
                          : "btn-outline"
                      }`}
                      disabled={prescriptionError}
                      title={prescriptionError ? "No prescriptions found for this patient" : ""}
                      onClick={() => setIsRecordInjection(true)}
                    >
                      + Record Injection
                      {hasStatus(summarySubject?.status, PATIENT_STATUS.AWAITING_INJECTION) && (
                        <span className="badge badge-xs badge-warning ml-1">Primary</span>
                      )}
                    </button>

                    {/* Collect Sampling - Primary if AWAITING_SAMPLING */}
                    <button
                      className={`btn btn-sm ${
                        hasStatus(summarySubject?.status, PATIENT_STATUS.AWAITING_SAMPLING)
                          ? "btn-success"
                          : "btn-outline"
                      }`}
                      disabled={investigationError}
                      title={investigationError ? "No investigation requests found for this patient" : ""}
                      onClick={() => setIsRecordSampling(true)}
                    >
                      + Collect Sampling
                      {hasStatus(summarySubject?.status, PATIENT_STATUS.AWAITING_SAMPLING) && (
                        <span className="badge badge-xs badge-warning ml-1">Primary</span>
                      )}
                    </button>
                  </div>
              </div>

             
                             <CurrentVitalsCard patient={summarySubject} latest={enrichedLatest} loading={loading} onRecordOpen={() => setIsRecordOpen(true)} buttonHidden={true} />
            </div>
          </div>

          {/* Latest Lab Result Card for Nurses (matching Doctor's view) */}
          <div className="shadow-xl card bg-base-100 mb-4 border border-base-200">
            <div className="p-4 card-body">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-medium text-base-content">Latest Lab Result</h3>
                  {labLoading ? (
                    <div className="skeleton h-4 w-48 mt-2" />
                  ) : latestLab ? (
                    <div className="text-sm text-base-content/70 space-y-1.5 mt-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="badge badge-sm badge-outline">
                          {latestLab?.forType}
                        </span>
                        <span className="font-semibold text-base-content">{latestLab?.forName}</span>
                      </div>
                      <div className="text-xs">
                        {latestLab?.result?.[0]?.code || latestLab?.result?.[0]?.value || '—'} • {latestLab?.createdAt ? formatNigeriaDateTime(latestLab.createdAt) : '—'}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-base-content/70 mt-1">No lab results found for this patient</div>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    className="btn btn-outline btn-sm"
                    disabled={!latestLab}
                    onClick={() => latestLab && navigate(`/dashboard/nurse/labResults/${latestLab?._id || latestLab?.id}`, {
                      state: { from: 'patient', patientSnapshot: patient, dependantId }
                    })}
                  >
                    View Lab Result
                  </button>
                  <button
                    className="btn btn-outline btn-sm"
                    disabled={!labResults || labResults.length === 0}
                    onClick={() => navigate(`/dashboard/nurse/view-lab-results/${patientId}`, {
                      state: {
                        from: "patients",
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

          

          <div className="space-y-3 mb-4">
            <details className="group rounded-lg border border-base-300 bg-base-100" open>
              <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-semibold text-base-content">
                <span>Consultations ({consultations.length})</span>
                <span className="text-xs text-base-content/50 group-open:rotate-180">⌄</span>
              </summary>
              <div className="border-t border-base-200 p-4">
                {consultationLoading ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, index) => <div key={index} className="skeleton h-28 w-full rounded-lg" />)}
                  </div>
                ) : consultations.length === 0 ? (
                  <div className="py-6 text-center text-sm text-base-content/50">No consultations found.</div>
                ) : (
                  <div className="space-y-3">
                    {consultations.map((item) => {
                      const docName = item.doctor
                        ? `${item.doctor.firstName || ''} ${item.doctor.lastName || ''}`.trim()
                        : item.doctorName || '';
                      return (
                        <article
                          key={item.id || item._id}
                          className="rounded-xl border border-base-300 bg-base-100 p-4 transition-all hover:border-primary/50 hover:bg-base-200/40 cursor-pointer shadow-sm"
                          onClick={() => setSelectedConsultation(item)}
                        >
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="badge badge-primary badge-sm font-medium">Consultation</span>
                              {docName && (
                                <span className="text-xs font-medium text-base-content/80">
                                  Dr. {docName}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-base-content/50">
                                {item.createdAt ? formatNigeriaDateTime(item.createdAt) : '—'}
                              </span>
                              <button
                                type="button"
                                className="btn btn-xs btn-primary btn-outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedConsultation(item);
                                }}
                              >
                                View Details
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
                            <div>
                              <span className="text-xs font-semibold uppercase tracking-wider text-base-content/50">Visit Reason</span>
                              <p className="font-medium capitalize text-base-content mt-0.5">{item.visitReason || '—'}</p>
                            </div>
                            <div>
                              <span className="text-xs font-semibold uppercase tracking-wider text-base-content/50">Diagnosis</span>
                              <p className="font-semibold text-primary mt-0.5">{item.diagnosis || 'Pending diagnosis'}</p>
                            </div>
                            {item.notes && (
                              <div className="md:col-span-2">
                                <span className="text-xs font-semibold uppercase tracking-wider text-base-content/50">Doctor's Observations</span>
                                <p className="line-clamp-2 text-xs text-base-content/80 whitespace-pre-wrap mt-0.5">{item.notes}</p>
                              </div>
                            )}
                            {item.additionalNotes && (
                              <div className="md:col-span-2 bg-warning/10 border border-warning/30 p-2.5 rounded-lg">
                                <span className="text-xs text-warning-content font-bold uppercase tracking-wider">Doctor's Instructions for Nurse</span>
                                <p className="line-clamp-2 text-xs text-base-content whitespace-pre-wrap font-medium mt-0.5">{item.additionalNotes}</p>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </details>

            <details className="group rounded-lg border border-base-300 bg-base-100">
              <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-semibold text-base-content">
                <span>Antenatal ({antenatalRecords.length})</span>
                <span className="text-xs text-base-content/50 group-open:rotate-180">⌄</span>
              </summary>
              <div className="border-t border-base-200 p-4">
                {antenatalLoading ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, index) => <div key={index} className="skeleton h-28 w-full rounded-lg" />)}
                  </div>
                ) : antenatalRecords.length === 0 ? (
                  <div className="py-6 text-center text-sm text-base-content/50">No antenatal records found.</div>
                ) : (
                  <div className="space-y-3">
                    {antenatalRecords.map((rec, idx) => {
                      const present = rec.presentPregnancyHistories?.[0] || rec.presentPregnancy;
                      const staffName = rec.createdByName || rec.doctorName || rec.nurseName || '';
                      return (
                        <article
                          key={rec.id || rec._id || idx}
                          className="rounded-xl border border-base-300 bg-base-100 p-4 transition-all hover:border-accent/50 hover:bg-base-200/40 cursor-pointer shadow-sm"
                          onClick={() => setSelectedAntenatalModal(rec)}
                        >
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="badge badge-accent badge-sm font-medium">Antenatal</span>
                              {staffName && (
                                <span className="text-xs font-medium text-base-content/80">
                                  {staffName}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-base-content/50">
                                {rec.createdAt ? formatNigeriaDateTime(rec.createdAt) : '—'}
                              </span>
                              <button
                                type="button"
                                className="btn btn-xs btn-accent btn-outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedAntenatalModal(rec);
                                }}
                              >
                                View Details
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
                            <div>
                              <span className="text-xs font-semibold uppercase tracking-wider text-base-content/50">EDD</span>
                              <p className="font-medium text-base-content mt-0.5">{present?.EDD ? formatNigeriaDate(present.EDD) : '—'}</p>
                            </div>
                            <div>
                              <span className="text-xs font-semibold uppercase tracking-wider text-base-content/50">Gestational Age</span>
                              <p className="font-semibold text-accent mt-0.5">{present?.durationOfPregnancyInWeek != null ? `${present.durationOfPregnancyInWeek} weeks` : '—'}</p>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </details>

            <details className="group rounded-lg border border-base-300 bg-base-100">
              <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-semibold text-base-content">
                <span>Appointments ({appointments.length})</span>
                <span className="text-xs text-base-content/50 group-open:rotate-180">⌄</span>
              </summary>
              <div className="border-t border-base-200 p-4">
                {appointmentsLoading ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, index) => <div key={index} className="skeleton h-28 w-full rounded-lg" />)}
                  </div>
                ) : appointments.length === 0 ? (
                  <div className="py-6 text-center text-sm text-base-content/50">No appointments found.</div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {appointments.map((appointment) => {
                      const appointmentId = appointment.id || appointment._id || appointment.appointmentId;
                      const status = String(appointment.status || '').toLowerCase();
                      const statusClass = status === 'completed' ? 'badge-primary' : status === 'scheduled' ? 'badge-info' : status === 'cancelled' ? 'badge-error' : 'badge-neutral';
                      return (
                        <button key={appointmentId} type="button" onClick={() => { if (appointmentId) { setSelectedAppointmentId(appointmentId); setIsAppointmentModalOpen(true); } }} className="rounded-lg border border-base-300 p-4 text-left transition-colors hover:border-primary/50 hover:bg-base-200/60">
                          <div className="mb-2 flex items-center justify-between gap-2"><span className={`badge badge-sm ${statusClass}`}>{appointment.status || 'Unknown'}</span><span className="text-xs text-base-content/40">{appointment.appointmentDate ? formatNigeriaDate(appointment.appointmentDate) : '—'}{appointment.appointmentTime ? ` · ${appointment.appointmentTime}` : ''}</span></div>
                          <p className="line-clamp-1 text-sm font-medium">{appointment.procedureName || appointment.appointmentType || 'General appointment'}</p>
                          {appointment.department && <p className="mt-1 text-xs capitalize text-base-content/60">{appointment.department}</p>}
                          {appointment.notes && <p className="mt-1 line-clamp-2 text-xs text-base-content/50">{appointment.notes}</p>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </details>
          </div>

         
{/* <PatientOrdersPanel
  role="nurse"
  prescriptions={prescriptions}
  investigations={investigations}
  loading={consultationLoading}
  patientName={summarySubject?.fullName || `${summarySubject?.firstName || ''} ${summarySubject?.lastName || ''}`.trim() || 'Patient'}
  dependantId={dependantId}
/> */}

          {/* <AdmissionHistoryTable
            loading={admissionsLoading}
            rows={useMemo(() => (
              Array.isArray(admissions) ? admissions.map((a) => {
                const forName = summarySubject?.fullName
                  || `${summarySubject?.firstName || ''} ${summarySubject?.lastName || ''}`.trim()
                  || 'Patient';

                const totalPrice = (a?.admissions || []).reduce(
                  (sum, item) => sum + (Number(item?.amount) || 0), 0
                );

                return {
                  id: a?._id || a?.id,
                  status: a?.status || 'active',
                  ward: a?.ward || '—',
                  date: a?.createdAt ? formatNigeriaDate(a.createdAt) : "—",
                  itemsCount: a?.admissions?.length || 0,
                  items: a?.admissions || [],
                  totalPrice: totalPrice > 0 ? totalPrice : null,
                  isForDependant: isViewingDependant,
                  forName,
                };
              }) : []
              // eslint-disable-next-line react-hooks/exhaustive-deps
            ), [admissions, summarySubject, isViewingDependant])}
            onViewAll={() => navigate(`/dashboard/nurse/view-admissions/${patientId}`, {
              state: { dependantId, dependantSnapshot }
            })}
            hidePrice
          /> */}

          {/* Antenatal Records (Nurse view) */}
          {summarySubject?.gender?.toLowerCase() === 'female' && (
          <div className="shadow-xl card bg-base-100 mb-4">
            <div className="p-4 card-body">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-lg font-semibold text-base-content">Antenatal Records</h2>
                  <p className="text-xs text-base-content/60">Prenatal care and examination history</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className="btn btn-sm btn-outline"
                    onClick={() => navigate(`/dashboard/nurse/patient/${patientId}/antenatal-records`, {
                      state: { dependantId, dependantSnapshot }
                    })}
                    disabled={antenatalLoading || antenatalRecords.length === 0}
                  >
                    View All ({antenatalRecords.length})
                  </button>
                  <button
                    className="btn btn-sm btn-primary gap-1"
                    onClick={() => navigate(`/dashboard/nurse/patient/${patientId}/antenatal-records/new`, {
                      state: {
                        dependantId: dependantId || null,
                        dependantSnapshot: dependantSnapshot || null,
                        patientSnapshot: patient,
                        returnTo: 'patient',
                      }
                    })}
                  >
                    <span>+</span> Add New Record
                  </button>
                </div>
              </div>
              {antenatalLoading ? (
                <div className="flex justify-center py-8">
                  <div className="loading loading-spinner loading-md" />
                </div>
              ) : antenatalRecords.length === 0 ? (
                <div className="py-6 text-center space-y-3">
                  <p className="text-sm text-base-content/70">No antenatal records available for this patient.</p>
                  <button
                    className="btn btn-sm btn-primary gap-1"
                    onClick={() => navigate(`/dashboard/nurse/patient/${patientId}/antenatal-records/new`, {
                      state: {
                        dependantId: dependantId || null,
                        dependantSnapshot: dependantSnapshot || null,
                        patientSnapshot: patient,
                        returnTo: 'patient',
                      }
                    })}
                  >
                    <span>+</span> Create First Antenatal Record
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table table-zebra w-full">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Booking date</th>
                        <th>LMP</th>
                        <th>EDD</th>
                        <th>Gestation</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {antenatalRecords.slice(0, 4).map((record, idx) => {
                        const presentPregnancy = record?.presentPregnancy || record?.presentPregnancyHistories?.[0] || {};
                        const recordIndex = record.__originalIndex ?? idx;
                        return (
                          <tr key={record._id || record.id || idx}>
                            <td>{idx + 1}</td>
                            <td>{presentPregnancy?.dateOfBooking ? formatNigeriaDate(presentPregnancy.dateOfBooking) : '—'}</td>
                            <td>{presentPregnancy?.LMP || presentPregnancy?.lmp ? formatNigeriaDate(presentPregnancy.LMP || presentPregnancy.lmp) : '—'}</td>
                            <td>{presentPregnancy?.EDD || presentPregnancy?.edd ? formatNigeriaDate(presentPregnancy.EDD || presentPregnancy.edd) : '—'}</td>
                            <td>{presentPregnancy?.durationOfPregnancyInWeek || presentPregnancy?.durationInWeeks ? `${presentPregnancy.durationOfPregnancyInWeek || presentPregnancy.durationInWeeks} w` : '—'}</td>
                            <td className="text-right">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  className="btn btn-xs btn-outline btn-primary"
                                  onClick={() => setSelectedAntenatalRecord(selectedAntenatalRecord === record ? null : record)}
                                >
                                  {selectedAntenatalRecord === record ? 'Hide' : 'Details'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-xs btn-primary"
                                  onClick={() => navigate(`/dashboard/nurse/patient/${patientId}/antenatal-records/edit/${recordIndex}`, {
                                    state: {
                                      dependantId: record.dependantId || dependantId || null,
                                      dependantSnapshot: record.dependantId === dependantId ? dependantSnapshot : null,
                                      patientSnapshot: patient,
                                      returnTo: 'patient',
                                    }
                                  })}
                                >
                                  Edit
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedAntenatalRecord && (() => {
                const pregnancyData = selectedAntenatalRecord?.presentPregnancy || selectedAntenatalRecord?.presentPregnancyHistories?.[0] || {};
                const selectedRecordIndex = selectedAntenatalRecord.__originalIndex ?? 0;
                return (
                <div className="mt-4 p-3 border rounded-lg bg-base-200">
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="text-base font-semibold">Antenatal details</h3>
                    <div className="flex items-center gap-2">
                      <button
                        className="btn btn-xs btn-primary"
                        onClick={() => navigate(`/dashboard/nurse/patient/${patientId}/antenatal-records/edit/${selectedRecordIndex}`, {
                          state: {
                            dependantId: selectedAntenatalRecord.dependantId || dependantId || null,
                            dependantSnapshot: selectedAntenatalRecord.dependantId === dependantId ? dependantSnapshot : null,
                            patientSnapshot: patient,
                            returnTo: 'patient',
                          }
                        })}
                      >
                        Edit Record
                      </button>
                      <button className="btn btn-xs btn-ghost" onClick={() => setSelectedAntenatalRecord(null)}>Close</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="font-medium">Booking date</p>
                      <p>{pregnancyData?.dateOfBooking ? formatNigeriaDate(pregnancyData.dateOfBooking) : '—'}</p>
                    </div>
                    <div>
                      <p className="font-medium">LMP</p>
                      <p>{pregnancyData?.LMP || pregnancyData?.lmp ? formatNigeriaDate(pregnancyData.LMP || pregnancyData.lmp) : '—'}</p>
                    </div>
                    <div>
                      <p className="font-medium">EDD</p>
                      <p>{pregnancyData?.EDD || pregnancyData?.edd ? formatNigeriaDate(pregnancyData.EDD || pregnancyData.edd) : '—'}</p>
                    </div>
                    <div>
                      <p className="font-medium">Gestational age</p>
                      <p>{pregnancyData?.durationOfPregnancyInWeek || pregnancyData?.durationInWeeks ? `${pregnancyData.durationOfPregnancyInWeek || pregnancyData.durationInWeeks} w` : '—'}</p>
                    </div>
                  </div>

                  {((selectedAntenatalRecord?.antenatalExaminations || selectedAntenatalRecord?.anteNatalExamination || []))?.length > 0 ? (
                    <div className="mt-3">
                      <h4 className="font-medium">Antenatal Examinations</h4>
                      <ul className="list-disc list-inside text-sm">
                        {(selectedAntenatalRecord?.antenatalExaminations || selectedAntenatalRecord?.anteNatalExamination || []).map((exam, idx) => (
                          <li key={idx}>
                            {exam?.Date ? `${formatNigeriaDate(exam.Date)} — ` : ''}{exam?.remark || exam?.fetalHeart || exam?.foetalHeart || exam?.bloodPressure || 'No details'}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-sm mt-3 text-base-content/70">No examination entries for this record.</p>
                  )}
                </div>
                );
              })()}
            </div>
          </div>
          )}


<VitalsHistoryTable 
  sortedVitals={enrichedVitals} 
  loading={loading}
  patientName={summarySubject?.fullName || `${summarySubject?.firstName || ''} ${summarySubject?.lastName || ''}`.trim() || 'Patient'}
  scopedToSingleSubject={true}
  onViewAll={() => navigate(`/dashboard/nurse/view-vitals/${patientId}`, {
    state: { dependantId, dependantSnapshot }
  })}
/>
       
          {/* Record Vitals Modal */}
          {isRecordOpen && (
            <div className="modal modal-open">
              <div className="modal-box">
               <h3 className="font-bold text-lg">Record New Vitals - {summarySubject?.fullName || patient?.fullName || `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || 'Patient'}</h3>
               <p className="py-1 text-sm">Enter the latest vital signs for this patient.</p>

                <div className="mb-4 text-sm text-base-content/70">
                  Recording vitals for <span className="font-medium text-base-content">{summarySubject?.fullName || 'Patient'}</span>
                  {isViewingDependant && summarySubject?.relationshipType ? ` (${summarySubject.relationshipType})` : ''}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Blood Pressure</label>
                    <input type="text" placeholder="120/80" className="input input-bordered w-full"
                      value={recordForm.bp}
                      onChange={(e) => setRecordForm((f) => ({ ...f, bp: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Pulse</label>
                    <input type="number" placeholder="78" className="input input-bordered w-full"
                      value={recordForm.pulse}
                      onChange={(e) => setRecordForm((f) => ({ ...f, pulse: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Weight</label>
                    <input type="number" step="any" placeholder="62" className="input input-bordered w-full"
                      value={recordForm.weight}
                      onChange={(e) => setRecordForm((f) => ({ ...f, weight: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Temperature (°C)</label>
                    <input type="number" placeholder="98.6" className="input input-bordered w-full"
                      value={recordForm.temperature}
                      onChange={(e) => setRecordForm((f) => ({ ...f, temperature: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">SpO2</label>
                    <input type="number" placeholder="98" className="input input-bordered w-full"
                      value={recordForm.spo2}
                      onChange={(e) => setRecordForm((f) => ({ ...f, spo2: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Height (cm)</label>
                    <input type="number" placeholder="170" className="input input-bordered w-full"
                      value={recordForm.height}
                      onChange={(e) => setRecordForm((f) => ({ ...f, height: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Respiratory Rate (bpm)</label>
                    <input type="number" placeholder="16" className="input input-bordered w-full"
                      value={recordForm.respiratoryRate}
                      onChange={(e) => setRecordForm((f) => ({ ...f, respiratoryRate: e.target.value }))}
                    />
                  </div>
                </div>

                {recordError && <p className="mt-2 text-sm text-error">{recordError}</p>}

                <div className="modal-action">
                  <button className="btn btn-ghost" onClick={() => { setIsRecordOpen(false); setRecordError(""); setSelectedDependantId(null); }}>Cancel</button>
                  <button className={`btn btn-primary ${recordLoading ? 'loading' : ''}`} onClick={async () => {
                    try {
                      setRecordLoading(true);
                      setRecordError("");
                     const payload = {
                      patientId: patientUUID || patientId,
                      dependantId: dependantId || undefined,
                      nurseId: user?.id,
                      bp: recordForm.bp,
                      temperature: recordForm.temperature ? Number(recordForm.temperature) : undefined,
                      weight: recordForm.weight ? Number(recordForm.weight) : undefined,
                      pulse: recordForm.pulse ? Number(recordForm.pulse) : undefined,
                      spo2: recordForm.spo2 ? Number(recordForm.spo2) : undefined,
                      height: recordForm.height ? Number(recordForm.height) : undefined,
                      respiratoryRate: recordForm.respiratoryRate ? Number(recordForm.respiratoryRate) : undefined,
                      notes: recordForm.notes || undefined,
                    };

                      if (editingVitalId) {
                        // Edit existing vital
                        const res = await updateVital(editingVitalId, payload);
                        const updated = res?.data ?? res;
                        setVitals((prev) => (Array.isArray(prev) ? prev.map((v) => ((v?.id === editingVitalId || v?._id === editingVitalId) ? updated : v)) : [updated]));
                      } else {
                        // Create new vital
                        const res = await createVital(payload);
                        const created = res?.data ?? res;
                        setVitals((prev) => [created, ...(Array.isArray(prev) ? prev : [])]);
                      }

                      setIsRecordOpen(false);
                      setRecordForm({ bp: "", pulse: "", temperature: "", weight: "", spo2: "", height: "", respiratoryRate: "", notes: "" });
                     
                      setEditingVitalId(null);
                    } catch (e) {
                      const msg = e?.response?.data?.message || 'Failed to record vitals';
                      setRecordError(msg);
                    } finally {
                      setRecordLoading(false);
                    }
                  }}>Record Vitals</button>
                </div>
              </div>
            </div>
          )}

          {/* Send to Doctor Modal */}
          {isSendDoctorOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
              <div className="fixed inset-0 bg-opacity-50" onClick={() => setIsSendDoctorOpen(false)} />
              <div className="relative z-10 w-full max-w-lg shadow-xl card bg-base-100">
                <div className="p-6 card-body">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="text-xl font-bold text-base-content">Confirm Send to Doctor</h2>
                    <button className="btn btn-ghost btn-sm" onClick={() => setIsSendDoctorOpen(false)}>Close</button>
                  </div>
                  <p className="mb-4 text-sm text-base-content/70">
                    Are you sure you want to send this patient to the doctor for consultation? This will update the status to <span className="font-medium">awaiting_consultation</span> for {subjectName} ({subjectHospitalId || '—'}).
                  </p>
                  <div className="flex justify-end gap-3 mt-6">
                    <button className="btn" onClick={() => setIsSendDoctorOpen(false)}>Cancel</button>
                    <button
                      className="btn btn-success"
                      onClick={async () => {
                        try {
                          const newStatus = PATIENT_STATUS.AWAITING_CONSULTATION;
                          const promise = isViewingDependant && dependantId
                            ? updateDependantStatus(dependantId, { status: newStatus })
                            : updatePatientStatus(patientUUID || patientId, newStatus);

                          toast.promise(promise, {
                            loading: 'Sending to doctor...',
                            success: isViewingDependant ? 'Dependant sent to doctor successfully' : 'Patient sent to doctor successfully',
                            error: (err) => err?.response?.data?.message || 'Failed to send to doctor',
                          });
                          await promise;
                          setIsSendDoctorOpen(false);
                        } catch (e) {
                          // handled by toast
                        }
                      }}
                    >
                      Confirm & Send
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}




          <CreateBillModal
            isOpen={isCreateBillOpen}
            onClose={() => setIsCreateBillOpen(false)}
            patientId={patientId}
            prescriptions={prescriptions}
            investigations={investigations}
            onSuccess={() => {}}
          />

          <DoctorBillModal
            isOpen={isReviewBillOpen}
            onClose={() => setIsReviewBillOpen(false)}
            patientId={patientId}
              currentStatus={patient?.status || ''}
/>

          <AppointmentDetailsModal
            isOpen={isAppointmentModalOpen}
            onClose={() => setIsAppointmentModalOpen(false)}
            appointmentId={selectedAppointmentId}
            onUpdated={(updated) => {
              const updatedId = updated?.id || updated?._id || updated?.appointmentId;
              setAppointments((previous) => previous.map((appointment) => (
                (appointment.id || appointment._id || appointment.appointmentId) === updatedId
                  ? { ...appointment, status: updated?.status }
                  : appointment
              )));
            }}
          />

          {selectedConsultation && (
            <ConsultationDetailModal
              consultation={selectedConsultation}
              onClose={() => setSelectedConsultation(null)}
            />
          )}

          {selectedAntenatalModal && (
            <AntenatalDetailModal
              antenatalRecord={selectedAntenatalModal}
              patientId={patientId}
              patient={patient}
              onClose={() => setSelectedAntenatalModal(null)}
            />
          )}


          {/* Injection Modal */}
        {isRecordInjection && (
            <InjectionModals
              isOpen={isRecordInjection}
              setIsRecordInjection={setIsRecordInjection}
              patientId={patientId}
              dependantId={dependantId}
              patientData={summarySubject}
            />
          )}

          {isRecordSampling && (
            <SamplingModals
              setIsRecordSampling={setIsRecordSampling}
              patientId={patientId}
              dependantId={dependantId}
              patientData={summarySubject}
            />
          )}
        </div>
    </LayoutComponent>
  );
};

export default PatientVitalsDetails;

// Helper: compute initials from first/last name with fallback
const getInitials = (firstName, lastName) => {
  const f = (firstName || '').trim();
  const l = (lastName || '').trim();
  if (!f && !l) return 'U';
  const firstInitial = f ? f.charAt(0).toUpperCase() : '';
  const lastInitial = l ? l.charAt(0).toUpperCase() : '';
  return `${firstInitial}${lastInitial}` || 'U';
};

// Helper: relative time like "10 mins ago"
const formatRelativeTime = (dateInput) => {
  if (!dateInput) return '';
  const now = new Date();
  const then = new Date(dateInput);
  const diffMs = now.getTime() - then.getTime();
  if (Number.isNaN(diffMs)) return '';
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin} mins ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr > 1 ? 's' : ''} ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`;
};
import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { activeCardOf } from '@/constants/cardTypes';
import { useAutosave } from '@/hooks/useAutosave';
import DraftNotice from '@/components/common/DraftNotice';
import { markOf } from '@/utils/draftKeeper';
import WhatChanged from '@/components/patient-details/WhatChanged';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Header } from '@/components/common';
import Sidebar from '@/components/doctor/dashboard/Sidebar';
import {
  getConsultationById,
  getConsultationFile,
  updateConsultation,
} from '@/services/api/consultationAPI';
import { getPatientById } from '@/services/api/patientsAPI';
import { usersAPI } from '@/services/api/usersAPI';
import { IoIosCloseCircleOutline } from 'react-icons/io';
import {
  FaUserMd,
  FaNotesMedical,
  FaSyringe,
  FaAllergies,
  FaHistory,
  FaUsers,
  FaCalendarAlt,
  FaFileMedical,
  FaPlus,
  FaPrescriptionBottleAlt,
  FaFlask,
  FaFileImage,
  FaStickyNote,
  FaTimes,
  FaHospital,
  FaStethoscope,
  FaLock,
} from 'react-icons/fa';
import AddDiagnosisModal from './modals/AddDiagnosisModal';
import OrderInvestigationModal from './modals/OrderInvestigationModal';
import SendToNurseModal from './modals/SendToNurseModal';
import AttachmentViewerModal from '@/components/modals/AttachmentViewerModal';
import { getPrescriptionsForConsultation } from '@/services/api/prescriptionsAPI';
import { getInvestigationByConsultationId } from '@/services/api/investigationAPI';
import {
  updateInvestigation,
  deleteInvestigation,
} from '@/services/api/investigationAPI';
import {
  updatePrescription,
  deletePrescription,
} from '@/services/api/prescriptionsAPI';
import AddComplaintModal from './modals/AddComplaintModal';
import AddFamilyHistoryModal from './modals/AddFamilyHistoryModal';
import AddHistoryModal from './modals/AddHistoryModal';
import { getAllComplaint } from '@/services/api/medicalRecordAPI';
import { getInventories } from '@/services/api/inventoryAPI';
import { getAllSurgeries } from '@/services/api/surgeryAPI';
import { IoCloseCircleOutline } from 'react-icons/io5';
import { FaTrash, FaEdit } from 'react-icons/fa';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import toast from 'react-hot-toast';
import AdmissionDetailsModal from '@/components/modals/AdmissionDetailsModal';
import AdmissionConfirmationModal from '@/components/modals/AdmissionConfirmationModal';
import ConfirmAdmissionModal from '@/pages/nurse/admitted/modal/ConfirmAdmissionModal';

import {
  deleteAdmission,
  getAdmissionsForConsultation,
} from '@/services/api/admissionApi';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';
import AddProcedureModal from './modals/AddProcedureModal';
import { getAllAppointments } from '@/services/api/appointmentsAPI';
import AppointmentDetailsModal from '@/components/modals/AppointmentDetailsModal';
import SendPatientModal from '@/components/modals/SendPatientModal';
import ConfirmOrdersModal from '@/components/modals/ConfirmOrdersModal';
import CreateBillModal from '@/components/modals/CreateBillModal';
import { SendToHmoModal } from '@/components/modals';
import KolakLoader from '@/components/common/KolakLoader';
import { useNotifications } from '@/contexts/NotificationContext';
import { DoctorLayout } from '@/components/doctor/doctor';
import { calculateDispenseQuantity, calculatePrescriptionLine, getSavedQuantity } from '@/utils/prescriptionsCalculator';
import { resolveServiceCharge } from '@/utils/serviceChargeHelper';
import { getErrorMessage } from '@/utils/errorHandler';
import { getExaminationByConsultationId } from '@/services/api/examinationAPI';
import { getReviewOfSystemsByConsultationId } from '@/services/api/reviewOfSystemAPI';
import AddExaminationModal from './modals/AddExaminationModal';
import AddReviewOfSystemsModal from './modals/AddReviewOfSystemsModal';
import useHmoBackground from '@/hooks/useHmoBackground';
import { hmosForSubject, isHmoRecorded } from '@/utils/hmo';

const ViewConsultation = () => {
  const { patientId, consultationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const fromIncoming = location?.state?.from === 'incoming';

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [consultation, setConsultation] = useState(null);
  const [consultationDoctorName, setConsultationDoctorName] = useState('');
  const [patient, setPatient] = useState(null);
  // Once loaded, the consultation itself says who it is for. The page we came from may not have said.
  const dependantId = (consultation ? consultation.dependantId : location?.state?.dependantId) || null;
  const dependantSnapshot = (consultation ? consultation.dependant : null) || location?.state?.dependantSnapshot || null;
  const isViewingDependant = !!dependantId;
  useHmoBackground(isHmoRecorded(patient, dependantId || consultation?.dependantId));
  const [subject, setSubject] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);
  const [prescriptions, setPrescriptions] = useState(() => {
    const saved = localStorage.getItem('currentPrescriptions');
    return saved ? JSON.parse(saved) : [];
  });
  const [labRequests, setLabRequests] = useState([]);
  const [examination, setExamination] = useState(null);
  const [reviewOfSystems, setReviewOfSystems] = useState([]);
  const [clinicalAssessmentVersion, setClinicalAssessmentVersion] = useState(0);
  const [editingExamination, setEditingExamination] = useState(false);
  const [editingReview, setEditingReview] = useState(null);
  const [isDiagnosisModalOpen, setIsDiagnosisModalOpen] = useState(false);
  const [isInvestigationModalOpen, setIsInvestigationModalOpen] = useState(false);
  const [isSendToNurseModalOpen, setIsSendToNurseModalOpen] = useState(false);
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [isAttachmentViewerOpen, setIsAttachmentViewerOpen] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [editingLab, setEditingLab] = useState(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [procedures, setProcedures] = useState([]);
  const [selectedProcedure, setSelectedProcedure] = useState(null);
  const [isAddProcedureModalOpen, setIsAddProcedureModalOpen] = useState(false);
  const [selectedProcedureId, setSelectedProcedureId] = useState(null);
  const [isProcedureDetailsOpen, setIsProcedureDetailsOpen] = useState(false);
  const [doctorNamesById, setDoctorNamesById] = useState({});
  const [editForm, setEditForm] = useState({
    visitReason: '',
    notes: '',
    complaints: [],
     complaintHistory: '',
    medicalHistory: [],
    surgicalHistory: [],
    familyHistory: [],
    socialHistory: [],
    allergyHistory: [],
    gynaecologicalHistory: [],
    obstetricsHistory: [],
  });
  const [activeModal, setActiveModal] = useState(null);
  const [medicalRecords, setMedicalRecords] = useState({
    symptoms: [],
    surgical: [],
    family: [],
    social: [],
    allergic: [],
    gynaecological: [],
    obstetrics: [],
  });

  const [activeAdmissions, setActiveAdmissions] = useState([]);
  const [isAdmissionConfirmationOpen, setIsAdmissionConfirmationOpen] = useState(false);
  const [admissionForEdit, setAdmissionForEdit] = useState(null);
  const [selectedAdmission, setSelectedAdmission] = useState(null);
  const [inventoryData, setInventoryData] = useState([]);
  const [serviceCharges, setServiceCharges] = useState([]);
  const [billDefaults, setBillDefaults] = useState([]);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [isSendToHmoModalOpen, setIsSendToHmoModalOpen] = useState(false);

  // Picker for choosing which investigation the surgical note attaches to,
  // shown only when the consultation has more than one lab request
  const [isProcedurePickerOpen, setIsProcedurePickerOpen] = useState(false);

  useEffect(() => {
    if (!consultationId) return undefined;
    let mounted = true;

    const loadClinicalAssessment = async () => {
      const [examinationResult, reviewResult] = await Promise.allSettled([
        getExaminationByConsultationId(consultationId),
        getReviewOfSystemsByConsultationId(consultationId),
      ]);

      if (!mounted) return;

      if (examinationResult.status === 'fulfilled') {
        const response = examinationResult.value;
        const data = response?.data?.examination ?? response?.data;
        setExamination(data && !Array.isArray(data) ? data : null);
      } else {
        setExamination(null);
      }

      if (reviewResult.status === 'fulfilled') {
        const response = reviewResult.value;
        const data = response?.data?.data ?? response?.data ?? response;
        setReviewOfSystems(Array.isArray(data) ? data : []);
      } else {
        setReviewOfSystems([]);
      }
    };

    loadClinicalAssessment();
    return () => {
      mounted = false;
    };
  }, [consultationId, clinicalAssessmentVersion]);

  
  const { refreshQueueCount } = useNotifications();

  const summarySubject = useMemo(() => {
    if (!isViewingDependant) return patient && { ...patient, hmos: hmosForSubject(patient) };

    const dep = subject || dependantSnapshot || {};
    const guardian = dep.patient || patient || {};

    const ownHmos = Array.isArray(guardian.hmos)
      ? guardian.hmos.filter((h) => h.dependantId === dep.id)
      : [];

    return {
      phone: guardian.phone,
      phoneNumber: guardian.phoneNumber,
      hospitalId: guardian.hospitalId,
      cardType: activeCardOf(dep, guardian),
      familyName: guardian.familyName,
      companyName: guardian.companyName,

      id: dep.id || dependantId,
      firstName: dep.firstName,
      middleName: dep.middleName,
      lastName: dep.lastName,
      fullName: dep.fullName,
      gender: dep.gender,
      dob: dep.dob,
      relationshipType: dep.relationshipType,
      hmos: ownHmos,
    };
  }, [isViewingDependant, subject, dependantSnapshot, patient, dependantId]);

  const isFemale = useMemo(() => {
    const depGender = consultation?.dependant?.gender || summarySubject?.gender;
    const patGender = consultation?.patient?.gender || patient?.gender || patient?.sex || summarySubject?.sex;
    return String(depGender || patGender || '').toLowerCase() === 'female';
  }, [consultation, summarySubject, patient]);

  const isConsultationExpired = useMemo(() => {
    if (!consultation?.createdAt) return false;
    return (
      Date.now() - new Date(consultation.createdAt).getTime() >=
      24 * 60 * 60 * 1000
    );
  }, [consultation?.createdAt]);

  const canEdit = !isConsultationExpired;

  // Only opening a consultation shows the loader. Reloads after saving happen behind the page.
  const loadedForRef = useRef(null);
  const loadData = async () => {
    const openedKey = `${patientId}:${consultationId}`;
    try {
      if (loadedForRef.current !== openedKey) setLoading(true);
      const res = await getConsultationById(consultationId);
      const data = res?.data ?? res;
      setConsultation(data);
      if (data?.doctorId && !data?.doctorName && !data?.doctor) {
        try {
          const userRes = await usersAPI.getUserById(data.doctorId);
          const user = userRes?.data ?? userRes;
          const resolvedName =
            user?.name ||
            `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
          if (resolvedName) {
            setConsultationDoctorName(resolvedName);
          }
        } catch (err) {
          console.warn('Failed to resolve consultation doctor name:', err);
        }
      } else {
        setConsultationDoctorName('');
      }

      const pid = patientId || data?.patientId;
      if (pid) {
        const promises = [
          getPatientById(pid),
          getPrescriptionsForConsultation(consultationId),
          getInvestigationByConsultationId(consultationId),
          getAdmissionsForConsultation(consultationId),
          getServiceCharges(),
          getInventories(),
        ];

        const results = await Promise.allSettled(promises);

        if (results[4].status === 'fulfilled') {
          const rawCharges = results[4].value?.data ?? results[4].value ?? [];
          setServiceCharges(Array.isArray(rawCharges) ? rawCharges : rawCharges?.data ?? []);
        }
        if (results[5].status === 'fulfilled') {
          const rawInventory = results[5].value?.data ?? results[5].value ?? [];
          setInventoryData(Array.isArray(rawInventory) ? rawInventory : rawInventory?.data ?? []);
        }

        // 1. Patient Details
        if (results[0].status === 'fulfilled') {
          const pRes = results[0].value;
          setPatient(pRes?.data ?? pRes);
        } else {
          console.error('Error loading patient:', results[0].reason);
        }

        // 2. Prescriptions
        if (results[1].status === 'fulfilled') {
          const presRes = results[1].value;
          const rawData = presRes?.data ?? presRes;
          let list = [];
          if (Array.isArray(rawData)) {
            list = rawData;
          } else if (rawData && typeof rawData === 'object') {
            if (Object.keys(rawData).length > 0) list = [rawData];
          }
          setPrescriptions(list);
          const doctorIdsToResolve = [
            ...(typeof list !== 'undefined' ? list.map((p) => p.doctorId) : []),
          ];
          resolveDoctorNames(doctorIdsToResolve);
        } else {
          console.error('Error loading prescriptions:', results[1].reason);
        }

        // 3. Lab Investigations
        if (results[2].status === 'fulfilled') {
          const labRes = results[2].value;
          const rawLabData = labRes?.data ?? labRes ?? [];
          const labList = Array.isArray(rawLabData) ? rawLabData : [];
          setLabRequests(labList);
          const doctorIdsToResolve = [
            ...(typeof labList !== 'undefined'
              ? labList.map((l) => l.doctorId)
              : []),
          ];
          resolveDoctorNames(doctorIdsToResolve);
        } else {
          console.error('Error loading lab investigations:', results[2].reason);
        }

        // 4. Admissions
        if (results[3].status === 'fulfilled') {
          const admRes = results[3].value;
          const rawAdmData = admRes?.data ?? admRes ?? [];
          const admList = Array.isArray(rawAdmData) ? rawAdmData : [];

          // Build serviceChargeId -> admissionCovered[] lookup
          let coveredById = {};
          if (results[4]?.status === 'fulfilled') {
            const chargesRes = results[4].value;
            const rawCharges = chargesRes?.data ?? chargesRes ?? [];
            const chargesList = Array.isArray(rawCharges)
              ? rawCharges
              : (rawCharges?.data ?? []);
            setServiceCharges(chargesList);
            chargesList.forEach((c) => {
              const id = c?._id || c?.id;
              if (id)
                coveredById[id] = Array.isArray(c?.admissionCovered)
                  ? c.admissionCovered
                  : [];
            });
          }

          const admListWithCovered = admList.map((a) => ({
            ...a,
            admissions: (a?.admissions || []).map((item) => ({
              ...item,
              admissionCovered: coveredById[item?.serviceChargeId] || [],
            })),
          }));

          setActiveAdmissions(admListWithCovered);

          const doctorIdsToResolve = [
            ...(typeof admListWithCovered !== 'undefined'
              ? admListWithCovered.map((a) => a.doctorId)
              : []),
          ];
          resolveDoctorNames(doctorIdsToResolve);
        } else {
          console.error('Error loading admissions:', results[3].reason);
        }
        // Resolve doctor names for lab requests, prescriptions, admissions
        // (may differ from the consultation's own doctor)
        const labDoctorIds =
          results[2].status === 'fulfilled'
            ? (Array.isArray(results[2].value?.data ?? results[2].value)
                ? (results[2].value?.data ?? results[2].value)
                : []
              ).map((l) => l.doctorId)
            : [];
        const presDoctorIds =
          results[1].status === 'fulfilled'
            ? prescriptions.map((p) => p.doctorId)
            : [];
        const admDoctorIds =
          results[3].status === 'fulfilled'
            ? activeAdmissions.map((a) => a.doctorId)
            : [];

        resolveDoctorNames([
          ...labDoctorIds,
          ...presDoctorIds,
          ...admDoctorIds,
        ]);
      } else if (data?.patient) {
        setPatient(data.patient);
      }
      loadProcedures();
    } catch (error) {
      console.error('Error loading consultation details:', error);
    } finally {
      loadedForRef.current = openedKey;
      setLoading(false);
    }
  };

  const loadProcedures = useCallback(async () => {
    if (!consultationId && !patientId) return;
    try {
      const [surgRes, apptRes] = await Promise.allSettled([
        getAllSurgeries(),
        getAllAppointments(),
      ]);

      const rawSurgs = surgRes.status === 'fulfilled' ? (surgRes.value?.data?.data ?? surgRes.value?.data ?? surgRes.value ?? []) : [];
      const surgList = Array.isArray(rawSurgs) ? rawSurgs : [];

      const rawAppts = apptRes.status === 'fulfilled' ? (apptRes.value?.data?.data ?? apptRes.value?.data ?? []) : [];
      const apptList = Array.isArray(rawAppts) ? rawAppts : (rawAppts.appointments ?? []);

      const targetPatientId = patientId || consultation?.patientId || consultation?.patient?._id || consultation?.patient?.id;

      const matchesTarget = (rec) => {
        if (consultationId) {
          return String(rec.consultationId || '') === String(consultationId);
        }
        if (targetPatientId && String(rec.patientId || '') === String(targetPatientId)) {
          if (dependantId) {
            return String(rec.dependantId || '') === String(dependantId);
          }
          return !rec.dependantId;
        }
        return false;
      };

      const matchedSurgeries = surgList.filter(matchesTarget).map((s) => ({
        ...s,
        appointmentDate: s.scheduledDate || s.createdAt,
        appointmentTime: s.startTime || '',
      }));

      const linkedApptIds = new Set(matchedSurgeries.map((s) => String(s.appointmentId || '')).filter(Boolean));
      const legacySurgicalAppts = apptList.filter((a) => {
        const isSurgery = (a.appointmentType || '').toLowerCase() === 'surgery';
        if (!isSurgery) return false;
        const aId = String(a._id || a.id || '');
        if (aId && linkedApptIds.has(aId)) return false;
        return matchesTarget(a);
      });

      setProcedures([...matchedSurgeries, ...legacySurgicalAppts]);
    } catch (err) {
      console.error('Failed to load procedures', err);
    }
  }, [consultationId, patientId, consultation?.patientId, dependantId]);

  useEffect(() => {
    loadProcedures();
  }, [loadProcedures]);

  const getProcedureSubjectName = (proc) => {
    if (proc.dependantId) {
      return (
        `${proc.dependant?.firstName || ''} ${proc.dependant?.lastName || ''}`.trim() ||
        'Dependant'
      );
    }
    return (
      `${proc.patient?.firstName || ''} ${proc.patient?.lastName || ''}`.trim() ||
      'Unknown'
    );
  };

  const resolveDoctorNames = async (ids) => {
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    const idsToFetch = uniqueIds.filter((id) => !doctorNamesById[id]);
    if (idsToFetch.length === 0) return;

    const results = await Promise.allSettled(
      idsToFetch.map((id) => usersAPI.getUserById(id)),
    );

    setDoctorNamesById((prev) => {
      const updated = { ...prev };
      idsToFetch.forEach((id, idx) => {
        const res = results[idx];
        if (res.status === 'fulfilled') {
          const user = res.value?.data?.data || res.value?.data || res.value;
          const name =
            user?.name ||
            `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
          if (name) updated[id] = name;
        }
      });
      return updated;
    });
  };

  const getDoctorName = (id) =>
    id ? doctorNamesById[id] || 'Unknown Doctor' : null;

  const handleEditProcedure = (surgery) => {
    navigate(
      `/dashboard/doctor/medical-history/${patientId}/consultation/${consultationId}/surgical-note/${surgery.investigationRequestId}`,
      {
        state: {
          dependantId: consultation?.dependantId || null,
          dependantSnapshot: consultation?.dependant || null,
          patientSnapshot: patient,
          investigationRequestId: surgery.investigationRequestId,
          editSurgery: surgery,
        },
      },
    );
  };

  // const handleDeleteProcedure = async (id) => {
  //   if (!window.confirm('Delete this surgical note?')) return;
  //   try {
  //     await deleteAppointment(id);
  //     setProcedures((prev) => prev.filter((p) => p._id !== id));
  //   } catch (error) {
  //     console.error('Error deleting surgery:', error);
  //     toast.error(error?.response?.data?.message || 'Failed to delete procedure');
  //   }
  // };

  useEffect(() => {
    if (!consultation) return;
    setEditForm({
      visitReason: consultation.visitReason || '',
      notes: consultation.notes || '',
      complaintHistory: consultation.complaintHistory || '',
      complaints: Array.isArray(consultation.complaint) ? consultation.complaint.map((c) => ({
        name: c.symptom || c.name,
        duration: (c.durationInDays || c.duration || 0).toString(),
        unit: c.unit || 'Day(s)',
      })) : [],
      medicalHistory: Array.isArray(consultation.medicalHistory) ? consultation.medicalHistory.map((m) =>
        typeof m === 'object' ? m.title || m.name || '' : m,
      ) : [],
      gynaecologicalHistory: Array.isArray(consultation.gynaecologicalHistory) ? consultation.gynaecologicalHistory.map((g) =>
        typeof g === 'object' ? g.title || g.name || '' : g,
      ) : [],
      obstetricsHistory: Array.isArray(consultation.obstetricHistory || consultation.obstetricsHistory) ? (consultation.obstetricHistory || consultation.obstetricsHistory).map((o) =>
        typeof o === 'object' ? o.title || o.name || '' : o,
      ) : [],
      surgicalHistory: Array.isArray(consultation.surgicalHistory) ? consultation.surgicalHistory.map((s) =>
        typeof s === 'object' ? s.procedureName || s.procedure || '' : s,
      ) : [],
      familyHistory: Array.isArray(consultation.familyHistory) ? consultation.familyHistory.map((f) => ({
        title: f.relation || f.title || '',
        value: f.condition || f.value || '',
      })) : [],
      socialHistory: Array.isArray(consultation.socialHistory) ? consultation.socialHistory.map((s) =>
        typeof s === 'object' ? s.title || s.habit || '' : s,
      ) : [],
      allergyHistory: Array.isArray(consultation.allergicHistory) ? consultation.allergicHistory.map((a) =>
        typeof a === 'object' ? a.allergen || a.title || '' : a,
      ) : [],
    });
  }, [consultation]);

  useEffect(() => {
    if (!isEditMode) return;
    const loadRecords = async () => {
      try {
        const [recordsRes, inventoryRes] = await Promise.allSettled([
          getAllComplaint(),
          getInventories(),
        ]);
        if (
          recordsRes.status === 'fulfilled' &&
          Array.isArray(recordsRes.value)
        ) {
          const r = recordsRes.value;
          setMedicalRecords({
            symptoms: r.filter((x) => x.category === 'symptoms'),
            surgical: r.filter((x) => x.category === 'surgical'),
            family: r.filter((x) => x.category === 'family'),
            social: r.filter((x) => x.category === 'social'),
            allergic: r.filter((x) => x.category === 'allergic'),
            gynaecological: r.filter((x) => x.category === 'gynaecological'),
            obstetrics: r.filter((x) => x.category === 'obstetric' || x.category === 'obstetrics'),
          });
        }
      } catch (err) {
        console.error('Failed to load medical records', err);
      }
    };
    loadRecords();
  }, [isEditMode]);

  const draft = useAutosave({
    draftKey: `consultation:view:${consultationId}`,
    ready: !loading && Boolean(consultation),
    version: markOf(JSON.stringify([
      consultation?.visitReason, consultation?.notes, consultation?.complaintHistory, consultation?.complaint,
      consultation?.medicalHistory, consultation?.gynaecologicalHistory, consultation?.obstetricHistory,
      consultation?.obstetricsHistory, consultation?.surgicalHistory, consultation?.familyHistory,
      consultation?.socialHistory, consultation?.allergicHistory,
    ])),
    value: { editForm: isEditMode ? editForm : null, additionalNotes },
    restore: (saved) => {
      setAdditionalNotes(saved.additionalNotes);
      if (saved.editForm && canEdit) setEditForm(saved.editForm);
      setIsEditMode(Boolean(saved.editForm && canEdit));
    },
  });

  const handleSaveEdit = async () => {
    setIsSavingEdit(true);
    try {
      const payload = {
        visitReason: editForm.visitReason,
        notes: editForm.notes,
        complaintHistory: editForm.complaintHistory,
        
        complaint: editForm.complaints.map((c) => {
          let days = parseInt(c.duration) || 1;
          if (c.unit === 'Week(s)') days *= 7;
          else if (c.unit === 'Month(s)') days *= 30;
          else if (c.unit === 'Year(s)') days *= 365;
          return { symptom: c.name, durationInDays: days };
        }),
        surgicalHistory: editForm.surgicalHistory.map((s) => ({
          procedureName: s,
          dateOfSurgery: new Date().toISOString().split('T')[0],
        })),
        familyHistory: editForm.familyHistory.map((f) => ({
          relation: f.title,
          condition: f.value,
          value: '1',
        })),
        medicalHistory: editForm.medicalHistory.map((m) => ({
          title: m,
          value: '1',
        })),
        gynaecologicalHistory: isFemale ? (editForm.gynaecologicalHistory || []).map((g) => ({
          title: g,
          value: '1',
        })) : [],
        obstetricHistory: isFemale ? (editForm.obstetricsHistory || []).map((o) => ({
          title: o,
          value: '1',
        })) : [],
        obstetricsHistory: isFemale ? (editForm.obstetricsHistory || []).map((o) => ({
          title: o,
          value: '1',
        })) : [],
        allergicHistory: editForm.allergyHistory.map((a) => ({ allergen: a })),
        socialHistory: editForm.socialHistory.map((s) => ({
          title: s,
          value: '1',
        })),
      };
      await toast.promise(updateConsultation(consultationId, payload), {
        loading: 'Saving changes...',
        success: 'Consultation updated!',
        error: (err) => err?.response?.data?.message || 'Failed to update',
      });
      draft.clear();
      setIsEditMode(false);
      await loadData();
    } finally {
      setIsSavingEdit(false);
    }
  };

  // ================= LAB INVESTIGATION =================

  const handleDeleteLab = async (id) => {
    if (
      !window.confirm('Are you sure you want to delete this lab investigation?')
    )
      return;

    try {
      await deleteInvestigation(id);
      await loadData();
    } catch (error) {
      console.error('Error deleting investigation', error);
    }
  };


  // ================= PRESCRIPTION =================

  const handleDeletePrescription = async (id) => {
    if (!window.confirm('Delete this prescription?')) return;

    try {
      
      await deletePrescription(id);
      await loadData();
    } catch (error) {
      console.error('Error deleting prescription', error);
    }
  };

  const handleEditPrescription = async (pres, e) => {
    e?.preventDefault();
    try {
      const updatedData = {
        status: pres.status === 'pending' ? 'active' : 'pending',
      };

      await updatePrescription(pres._id, updatedData);
      await loadData();
    } catch (error) {
      console.error('Error updating prescription', error);
    }
  };

  const handleOpenAttachmentViewer = async (fileIndex = 0) => {
    if (
      !consultation?.attachedFileIds ||
      consultation.attachedFileIds.length === 0
    ) {
      setAttachedFiles([]);
      setCurrentFileIndex(0);
      setIsAttachmentViewerOpen(true);
      return;
    }

    setIsLoadingFiles(true);
    try {
      const files = await Promise.all(
        consultation.attachedFileIds.map(async (fileId) => {
          try {
            const response = await getConsultationFile(fileId);
            const mimeType =
              response.headers['content-type'] || 'application/octet-stream';
            const filename =
              response.headers['content-disposition']?.match(
                /filename="(.+?)"/,
              )?.[1] || `file-${fileId}`;

            return {
              _id: fileId,
              id: fileId,
              name: filename,
              filename: filename,
              mimetype: mimeType,
              data: new Uint8Array(response.data),
            };
          } catch (error) {
            console.error(`Error loading file ${fileId}:`, error);
            return null;
          }
        }),
      );

      const validFiles = files.filter((f) => f !== null);
      setAttachedFiles(validFiles);
      setCurrentFileIndex(Math.min(fileIndex, validFiles.length - 1));
      setIsAttachmentViewerOpen(true);
    } catch (error) {
      console.error('Error loading attachments:', error);
    } finally {
      setIsLoadingFiles(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [patientId, consultationId]);

  const patientName = useMemo(
    () =>
      patient?.fullName ||
      `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim(),
    [patient],
  );

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleSaveAdditionalNotes = async () => {
    try {
      await updateConsultation(consultationId, { additionalNotes });
      draft.clear();
      await loadData();
      setIsSendToNurseModalOpen(false);
    } catch (error) {
      console.error('Error saving additional notes:', error);
    }
  };

const getInventoryMatch = (medication) => {
  if (!medication) return null;

  // 1. Match by inventory ID
  if (medication.inventoryId) {
    const medicationInventoryId =
      String(medication.inventoryId);

    const match = inventoryData.find(
      (item) =>
        String(item?._id || item?.id) ===
        medicationInventoryId
    );

    if (match) {
      return match;
    }
  }

  // 2. Exact drug-name match
  const medicationName =
    String(medication.drugName || '')
      .trim()
      .toLowerCase();

  if (!medicationName) {
    return null;
  }

  const exactMatch = inventoryData.find(
    (item) =>
      String(item?.name || '')
        .trim()
        .toLowerCase() === medicationName
  );

  if (exactMatch) {
    return exactMatch;
  }

  // 3. Partial name fallback
  return inventoryData.find(
    (item) =>
      String(item?.name || '')
        .trim()
        .toLowerCase()
        .includes(medicationName)
  );
};

 const getBillItems = () => {
  const labItems = labRequests
    .filter((lab) => !lab.isBilled && !lab.billId && String(lab.status || '').toLowerCase() !== 'cancelled')
    .flatMap((lab) =>
      (Array.isArray(lab.tests) ? lab.tests : []).map((test) => {
        const testName =
          typeof test === 'string'
            ? test
            : test?.name || test?.code || '';

        const isRadiology = String(lab.type || '').toLowerCase() === 'radiology';

        const resolved = resolveServiceCharge(serviceCharges, {
          name: testName,
          id: test?.serviceChargeId || lab.serviceChargeId,
          category: lab.type,
          price: test?.price,
          isCustom: Boolean(test?.isCustom),
        });

        return {
          serviceChargeId:
            test?.serviceChargeId ||
            lab.serviceChargeId ||
            resolved.serviceChargeId ||
            '',

          code: isRadiology ? 'RAD' : 'LAB',
          description: testName || (isRadiology ? 'Radiology Scan' : 'Lab Test'),

          quantity: 1,

          price: resolved.price,

          investigationId: lab._id || lab.id,
          isCustom: Boolean(test?.isCustom),
        };
      })
    );

  // ─────────────────────────────────────────────
  // PRESCRIPTIONS
  // ─────────────────────────────────────────────

  const prescriptionItems = prescriptions
    .filter(
      (prescription) =>
        !prescription.isBilled &&
        !prescription.billId
    )
    .flatMap((prescription) =>
      (Array.isArray(prescription.medications)
        ? prescription.medications
        : []
      ).map((medication) => {

        const inventory = getInventoryMatch(medication);

        const unavailable =
          medication.availability === 'unavailable';

        /*
         * Calculate the prescription using the
         * actual inventory item.
         */
        const line =
          !unavailable && inventory
            ? calculatePrescriptionLine({
                medicationType:
                  medication.medicationType,

                dosageAmount:
                  medication.dosageAmount,

                dosageUnit:
                  medication.dosageUnit,

                frequency:
                  medication.frequency,

                duration:
                  medication.duration,

                inventory,
              })
            : null;

        /*
         * Prefer the calculated values.
         * Fall back to values already saved
         * on the prescription.
         */
        const billedQuantity =
          line?.billedQuantity ??
          getSavedQuantity(medication, inventory);

        const unitPrice =
          line?.unitPrice ??
          medication.unitPrice ??
          0;

        const lineTotal =
          line?.lineTotal ??
          medication.lineTotal ??
          (Number(billedQuantity) * Number(unitPrice));

        return {
          serviceChargeId:
            medication.serviceChargeId || '',

          code: 'PRESCRIPTION',

          description:
            `${medication.drugName || 'Medication'} (${medication.dosage || ''})`,

          /*
           * This is what CreateBillModal will display
           * in the Qty column.
           */
          quantity: unavailable
            ? 1
            : Number(billedQuantity) || 1,

          /*
           * This is what CreateBillModal will display
           * in the Price column.
           */
          price: unavailable
            ? 0
            : Number(unitPrice) || 0,

          /*
           * Keep the calculated total available.
           */
          lineTotal: unavailable
            ? 0
            : Number(lineTotal) || 0,

          prescriptionId:
            prescription._id ||
            prescription.id,

          inventoryId: medication.inventoryId || null,

          availability:
            unavailable
              ? 'unavailable'
              : 'available',

          stock:
            Number(inventory?.stock) || 0,
        };
      })
    );

  // ─────────────────────────────────────────────
  // ADMISSIONS
  // ─────────────────────────────────────────────

  const admissionItems = activeAdmissions
    .filter(
      (admission) =>
        !admission.isBilled &&
        !admission.billId &&
        String(admission.status || '').toLowerCase() !== 'cancelled'
    )
    .flatMap((admission) =>
      (
        Array.isArray(admission.admissions)
          ? admission.admissions
          : []
      ).map((item) => ({
        serviceChargeId:
          item.serviceChargeId || '',

        code: 'ADMISSION',

        description:
          item.name ||
          admission.ward ||
          'Admission',

        quantity: Math.max(
          1,
          Number(item.coverageDays ?? admission.initialCoverageDays) || 1,
        ),

        price:
          Number(item.amount) || 0,

        admissionId:
          admission._id ||
          admission.id,
      }))
    );

  const procedureItems = procedures
    .filter((proc) => !proc.isBilled && !proc.billId && String(proc.status || '').toLowerCase() !== 'cancelled')
    .map((proc) => {
      const resolved = resolveServiceCharge(serviceCharges, {
        name: proc.procedureName,
        id: proc.serviceChargeId,
        category: 'surgical',
        price: proc.price,
      });
      return {
        serviceChargeId: proc.serviceChargeId || resolved.serviceChargeId || '',
        code: 'SURGERY',
        description: proc.procedureName || 'Surgical Procedure',
        quantity: 1,
        price: resolved.price,
        appointmentId: proc.id || proc._id || proc.appointmentId,
      };
    });

  return [
    ...labItems,
    ...prescriptionItems,
    ...admissionItems,
    ...procedureItems,
  ];
};

  const openBillModal = (setModalOpen) => {
    setBillDefaults(getBillItems());
    setModalOpen(true);
  };

  const handleEditAdditionalNote = async (noteId, currentNote) => {
    const newNote = window.prompt('Edit additional note:', currentNote);
    if (newNote === null) return;
    try {
      let updatedNotes;
      if (Array.isArray(consultation.additionalNotes)) {
        updatedNotes = consultation.additionalNotes.map((n) =>
          n.id === noteId ? { ...n, note: newNote } : n
        );
      } else {
        updatedNotes = newNote; // If it's a string, update to new string
      }
      await updateConsultation(consultationId, {
        additionalNotes: updatedNotes,
      });
      await loadData(); // Reload page data
      setAdditionalNotes('');
    } catch (error) {
      console.error('Error editing additional note:', error);
    }
  };

  const handleDeleteAdditionalNote = async (noteId) => {
    if (!window.confirm('Delete this additional note?')) return;
    try {
      const updatedNotes = consultation.additionalNotes.filter(
        (n) => n.id !== noteId,
      );
      await updateConsultation(consultationId, {
        additionalNotes: updatedNotes,
      });
      // await loadData();
      setAdditionalNotes('');
    } catch (error) {
      console.error('Error deleting additional note:', error);
    }
  };

  const handleRemoveDiagnosisItem = async (itemToRemove) => {
    if (!window.confirm(`Remove "${itemToRemove}" from diagnosis?`)) return;
    try {
      const remaining = (consultation?.diagnosis || '')
        .split(',')
        .map((d) => d.trim())
        .filter((d) => d && d.toLowerCase() !== itemToRemove.toLowerCase());

      const payload =
        remaining.length > 0 ? remaining.join(', ') : 'Pending diagnosis'; // backend rejects empty string

      await updateConsultation(consultationId, { diagnosis: payload });
      await loadData();
    } catch (error) {
      console.error('Error removing diagnosis:', error);
      toast.error(
        error?.response?.data?.message || 'Failed to remove diagnosis',
      );
    }
  };

  // ================= ADD PROCEDURE (SURGICAL NOTE) =================
  // CreateSurgicalNote needs an investigationRequestId to attach the surgical
  // note to. If none exist, block with a toast; if exactly one, go straight
  // there; if more than one, let the doctor pick which one.
  const navigateToCreateProcedure = (investigationRequestId) => {
    navigate(
      `/dashboard/doctor/medical-history/${patientId}/consultation/${consultationId}/surgical-note/${investigationRequestId}`,
      {
        state: {
          dependantId: consultation?.dependantId || null,
          dependantSnapshot: consultation?.dependant || null,
          patientSnapshot: patient,
          investigationRequestId,
        },
      },
    );
  };

  const handleAddProcedureClick = () => {
    setIsAddProcedureModalOpen(true);
  };

  const openAdmissionConfirmation = () => {
    const activeAdmission = activeAdmissions.find(
      (item) => String(item.status || '').toLowerCase() === 'active'
    );
    if (activeAdmission) {
      toast.error('This patient already has an active admission.');
      return;
    }
    setAdmissionForEdit(null);
    setIsAdmissionConfirmationOpen(true);
  };

  const handleAdmissionSaved = (savedAdmission) => {
    const savedId = String(savedAdmission?._id || savedAdmission?.id || '');
    const editingId = String(admissionForEdit?._id || admissionForEdit?.id || '');
    const admissionId = savedId || editingId;
    setActiveAdmissions((previous) => {
      if (admissionId && previous.some((item) => String(item._id || item.id || '') === admissionId)) {
        return previous.map((item) =>
          String(item._id || item.id || '') === admissionId ? savedAdmission : item
        );
      }
      return [...previous, savedAdmission];
    });
    setIsAdmissionConfirmationOpen(false);
    setAdmissionForEdit(null);
  };

  // Mapped Data
  const complaints = consultation?.complaint || [];
  const medicalHistory = consultation?.medicalHistory || [];
  const surgicalHistory = consultation?.surgicalHistory || [];
  const familyHistory = consultation?.familyHistory || [];
  const socialHistory = consultation?.socialHistory || [];
  const allergyHistory = consultation?.allergicHistory || [];
  const notes = consultation?.notes || '';
  const visitReason = consultation?.visitReason || 'Not specified';
  const diagnosis = consultation?.diagnosis || 'Pending diagnosis';
  const doctorName =
    consultation?.doctorName ||
    (consultation?.doctor
      ? `${consultation.doctor.firstName} ${consultation.doctor.lastName}`
      : null) ||
    consultationDoctorName ||
    (consultation?.doctorId
      ? `Dr. ${consultation.doctorId}`
      : 'Unknown Doctor');
  const consultationDate = consultation?.createdAt
    ? formatNigeriaDate(consultation.createdAt)
    : '';
  const recentPrescriptions = prescriptions.slice(0, 3);

  const isForDependant = !!consultation?.dependantId;
  const consultationSubject = isForDependant
    ? consultation?.dependant
      ? `${consultation.dependant.firstName || ''} ${consultation.dependant.lastName || ''}`.trim()
      : 'Dependant'
    : patientName;
  const subjectRelation = isForDependant
    ? consultation?.dependant?.relationshipType || 'Dependant'
    : 'Main Patient';

  // Helper for Skeleton Loading
  const SkeletonCard = ({ title, icon }) => (
    <div className="card bg-base-100 shadow-sm border border-base-200">
      <div className="card-body p-6">
        <div className="flex items-center gap-2 mb-4 text-base-content/60">
          {icon}
          <div className="skeleton h-6 w-32"></div>
        </div>
        <div className="space-y-3">
          <div className="skeleton h-4 w-full"></div>
          <div className="skeleton h-4 w-3/4"></div>
          <div className="skeleton h-4 w-1/2"></div>
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex h-screen bg-base-200/50">
         {loading && <KolakLoader fullscreen />}
        <div
          className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
        >
          <Sidebar />
        </div>

        <div className="flex overflow-hidden flex-col flex-1">
          <Header onToggleSidebar={toggleSidebar} />

          <div className="flex overflow-y-auto flex-col p-4 sm:p-6 space-y-6">
            {/* Header Skeleton */}
            <div className="flex justify-between items-start mb-6">
              <div className="space-y-2">
                <div className="skeleton h-8 w-64"></div>
                <div className="skeleton h-4 w-48"></div>
              </div>
              <div className="skeleton h-10 w-10 rounded-full"></div>
            </div>

            {/* Content Grid Skeleton */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <SkeletonCard icon={<FaUserMd />} />
              <SkeletonCard icon={<FaNotesMedical />} />
              <SkeletonCard icon={<FaFileMedical />} />
              <SkeletonCard icon={<FaHistory />} />
              <SkeletonCard icon={<FaSyringe />} />
              <SkeletonCard icon={<FaUsers />} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <DoctorLayout>
      <AdmissionConfirmationModal
        isOpen={isAdmissionConfirmationOpen}
        onClose={() => {
          setIsAdmissionConfirmationOpen(false);
        }}
        patientId={patientId}
        dependantId={consultation?.dependantId || dependantId}
        consultationId={consultationId}
        diagnosis={consultation?.diagnosis || ''}
        visitReason={consultation?.visitReason || ''}
        onAdmissionCreated={handleAdmissionSaved}
      />
      <ConfirmAdmissionModal
        isOpen={Boolean(admissionForEdit)}
        onClose={() => setAdmissionForEdit(null)}
        editMode
        item={admissionForEdit ? {
          name: consultationSubject || patientName,
          displayId: patient?.hospitalId || patient?.patientId || patientId,
          admission: admissionForEdit,
        } : null}
        onAdmissionUpdated={handleAdmissionSaved}
      />
      <AddDiagnosisModal
        isOpen={isDiagnosisModalOpen}
        onClose={() => setIsDiagnosisModalOpen(false)}
        consultationId={consultationId}
        existingDiagnosis={consultation?.diagnosis || ''}
        onDiagnosisAdded={(newDiagnosis) => {
          setConsultation((prev) => ({ ...prev, diagnosis: newDiagnosis }));
        }}
      />
      <CreateBillModal
        isOpen={isBillModalOpen}
        onClose={() => setIsBillModalOpen(false)}
        patientId={patientId}
        dependantId={consultation?.dependantId || dependantId}
        defaultItems={billDefaults}
        onSuccess={loadData}
      />
      <SendToHmoModal
        isOpen={isSendToHmoModalOpen}
        onClose={() => setIsSendToHmoModalOpen(false)}
        patientId={patientId}
        patientName={consultationSubject}
        dependantId={consultation?.dependantId || dependantId}
        doctorName={doctorName}
        consultationDate={consultationDate}
        visitReason={visitReason}
        diagnosis={diagnosis}
        defaultItems={billDefaults}
        onSentSuccessfully={() => {
          setIsSendToHmoModalOpen(false);
          loadData();
        }}
      />
      <AddExaminationModal
        isOpen={editingExamination}
        consultationId={consultationId}
        examination={examination}
        onSkip={() => setEditingExamination(false)}
        onSaved={() => {
          setEditingExamination(false);
          setClinicalAssessmentVersion((version) => version + 1);
        }}
      />
      <AddReviewOfSystemsModal
        isOpen={!!editingReview}
        consultationId={consultationId}
        patientId={patientId}
        dependantId={consultation?.dependantId || null}
        review={editingReview === 'new' ? null : editingReview}
        onClose={() => setEditingReview(null)}
        onReviewAdded={() => {
          setEditingReview(null);
          setClinicalAssessmentVersion((version) => version + 1);
        }}
      />
      <AddComplaintModal
        isOpen={activeModal === 'complaint'}
        onClose={() => setActiveModal(null)}
        onAdd={(item) =>
          setEditForm((prev) => ({
            ...prev,
            complaints: [...prev.complaints, item],
          }))
        }
        data={medicalRecords.symptoms}
      />
      <AddFamilyHistoryModal
        isOpen={activeModal === 'family'}
        onClose={() => setActiveModal(null)}
        onAdd={(item) =>
          setEditForm((prev) => ({
            ...prev,
            familyHistory: [...prev.familyHistory, item],
          }))
        }
        data={medicalRecords.family}
      />
      <AddHistoryModal
        isOpen={activeModal === 'medical history'}
        onClose={() => setActiveModal(null)}
        onAdd={(item) =>
          setEditForm((prev) => ({
            ...prev,
            medicalHistory: [...prev.medicalHistory, item],
          }))
        }
        type="Medical_History"
        data={medicalRecords.symptoms}
      />
      <AddHistoryModal
        isOpen={activeModal === 'surgical'}
        onClose={() => setActiveModal(null)}
        onAdd={(item) =>
          setEditForm((prev) => ({
            ...prev,
            surgicalHistory: [...prev.surgicalHistory, item],
          }))
        }
        type="Surgical"
        data={medicalRecords.surgical}
      />
      <AddHistoryModal
        isOpen={activeModal === 'social'}
        onClose={() => setActiveModal(null)}
        onAdd={(item) =>
          setEditForm((prev) => ({
            ...prev,
            socialHistory: [...prev.socialHistory, item],
          }))
        }
        type="Social"
        data={medicalRecords.social}
      />
      <AddHistoryModal
        isOpen={activeModal === 'allergic'}
        onClose={() => setActiveModal(null)}
        onAdd={(item) =>
          setEditForm((prev) => ({
            ...prev,
            allergyHistory: [...prev.allergyHistory, item],
          }))
        }
        type="Allergic"
        data={medicalRecords.allergic}
      />
      {isFemale && (
        <AddHistoryModal
          isOpen={activeModal === 'gynaecological'}
          onClose={() => setActiveModal(null)}
          onAdd={(item) =>
            setEditForm((prev) => ({
              ...prev,
              gynaecologicalHistory: [...prev.gynaecologicalHistory, item],
            }))
          }
          type="Gynaecological"
          data={medicalRecords.gynaecological}
        />
      )}
      {isFemale && (
        <AddHistoryModal
          isOpen={activeModal === 'obstetrics'}
          onClose={() => setActiveModal(null)}
          onAdd={(item) =>
            setEditForm((prev) => ({
              ...prev,
              obstetricsHistory: [...(prev.obstetricsHistory || []), item],
            }))
          }
          type="Obstetrics"
          data={medicalRecords.obstetrics}
        />
      )}
      <OrderInvestigationModal
        isOpen={isInvestigationModalOpen}
        onClose={() => {
          setIsInvestigationModalOpen(false);
          setEditingLab(null);
        }}
        patientId={patientId}
        consultationId={consultationId}
        dependantId={
          consultation?.dependantId ||
          consultation?.dependant?._id ||
          consultation?.dependant?.id
        }
        investigation={editingLab}
        onOrderCreated={loadData}
      />

      <AdmissionDetailsModal
        admission={selectedAdmission}
        doctorName={selectedAdmission ? getDoctorName(selectedAdmission.doctorId) : null}
        showPrices={!summarySubject?.hmos?.length}
        onClose={() => setSelectedAdmission(null)}
      />

      <SendToNurseModal
        isOpen={isSendToNurseModalOpen}
        onClose={() => setIsSendToNurseModalOpen(false)}
        dependantId={consultation?.dependantId || dependantId}
        consultation={consultation}
        patient={patient}
        prescriptions={prescriptions}
        labRequests={labRequests}
        additionalNotes={additionalNotes}
        patientName={patientName}
        doctorName={doctorName}
        consultationDate={consultationDate}
        complaints={complaints}
        medicalHistory={medicalHistory}
        surgicalHistory={surgicalHistory}
        familyHistory={familyHistory}
        socialHistory={socialHistory}
        allergyHistory={allergyHistory}
        notes={notes}
        visitReason={visitReason}
        diagnosis={diagnosis}
        patientId={patientId}
        consultationId={consultationId}
        onSentSuccessfully={() =>
          navigate(
            fromIncoming
              ? '/dashboard/doctor/incoming'
              : `/dashboard/doctor/medical-history/${patientId}`,
          )
        }
      />

      <AttachmentViewerModal
        isOpen={isAttachmentViewerOpen}
        onClose={() => setIsAttachmentViewerOpen(false)}
        attachments={attachedFiles}
        initialIndex={currentFileIndex}
        title="Consultation Attachments"
      />

      <AddProcedureModal
        isOpen={isAddProcedureModalOpen}
        onClose={() => setIsAddProcedureModalOpen(false)}
        patientId={patientId}
        consultationId={consultationId}
        dependantId={
          consultation?.dependantId ||
          consultation?.dependant?._id ||
          consultation?.dependant?.id
        }
        patient={patient}
        onProcedureCreated={(appointment) => {
          setProcedures((prev) => [...prev, appointment]);
          loadData();
        }}
      />

      <AppointmentDetailsModal
        isOpen={isProcedureDetailsOpen}
        onClose={() => setIsProcedureDetailsOpen(false)}
        appointmentId={selectedProcedureId}
        procedureData={
          procedures.find(
            (p) => (p._id || p.id || p.appointmentId) === selectedProcedureId,
          ) || null
        }
        onUpdated={(updated) => {
          setProcedures((prev) =>
            prev.map((p) =>
              (p._id || p.id) === (updated?._id || updated?.id)
                ? { ...p, ...updated }
                : p,
            )
          );
        }}
      />

      {/* {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-opacity-50 lg:hidden"
          onClick={closeSidebar}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <Sidebar />
      </div> */}

      <div className="flex overflow-hidden flex-col flex-1">
        {/* <Header onToggleSidebar={toggleSidebar} /> */}

        <div className="flex overflow-y-auto flex-col p-4 sm:p-6 space-y-6">
          {/* Header Section */}
         <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-base-100 p-4 sm:p-6 rounded-xl shadow-sm border border-base-200">
  
  {/* Left / Top Section: Title & Details */}
  <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 pr-10 sm:pr-0">
    <div className="bg-primary/10 p-2 sm:p-3 rounded-full text-primary hidden sm:flex flex-shrink-0">
      <FaUserMd className="w-5 sm:w-6 h-5 sm:h-6" />
    </div>

    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg sm:text-2xl font-bold text-base-content truncate">
          Consultation Details
        </h1>
        {consultation?.consultationType === 'postnatal' && (
          <span className="badge badge-secondary">Postnatal visit</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-4 gap-y-1 text-xs sm:text-sm text-base-content/70 mt-1">
        <span className="flex items-center gap-1 whitespace-nowrap">
          <FaUserMd className="w-3 h-3 text-primary" /> Dr. {doctorName}
        </span>
        <span className="hidden sm:inline text-base-content/30">•</span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          <FaCalendarAlt className="w-3 h-3 text-primary" /> {consultationDate}
        </span>
        <span className="hidden sm:inline text-base-content/30">•</span>
        <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
          <span className="font-medium text-primary truncate">
            {consultationSubject}
          </span>
          <span
            className={`badge badge-xs sm:badge-sm ${
              isForDependant ? 'badge-secondary' : 'badge-primary'
            }`}
          >
            {subjectRelation}
          </span>
          {isForDependant && (
            <span className="text-xs text-base-content/50">
              (of {patientName})
            </span>
          )}
          {isConsultationExpired && (
            <span className="badge badge-error badge-xs sm:badge-sm gap-1 font-semibold">
              <FaLock className="w-3 h-3" /> Expired (24h+)
            </span>
          )}
        </div>
      </div>
    </div>
  </div>

  {/* Close Button - Absolutely positioned on Mobile top-right, regular flex item on Desktop */}
  <button
    className="absolute top-3 right-3 sm:static btn btn-ghost btn-circle btn-sm sm:btn-md text-base-content/60 hover:text-error hover:bg-base-200 transition-colors flex-shrink-0 order-first sm:order-last"
    aria-label="Close"
    onClick={() =>
      navigate(
        `/dashboard/doctor/medical-history/${consultation?.patientId || patientId}`,
        {
          state: {
            from: 'incoming',
            patientSnapshot: consultation?.snapshot || patient,
            dependantId: consultation?.dependantId,
            dependantSnapshot:
              consultation?.type === 'dependant'
                ? consultation?.snapshot
                : null,
          },
        }
      )
    }
  >
    <IoIosCloseCircleOutline className="w-6 sm:w-7 h-6 sm:h-7" />
  </button>


</div>
  {/* Action Controls (Send Patient Modal & Edit Buttons) */}
  <div className="flex  sm:flex-nowrap items-center gap-2 sm:gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-base-200 sm:border-none">
    <SendPatientModal
      patientId={patientId}
      patient={patient}
      defaultDependantId={dependantId}
      defaultDependantLabel={summarySubject?.fullName}
      lockSubject
       onUpdated={() => {
                  refreshQueueCount();
                  navigate('/dashboard/doctor');
                }}
      allowedRoles={[
        'nurse', 'pharmacist', 'cashier', 'hmo', 'sonographer'
      ]}
    />

    <ConfirmOrdersModal
      items={getBillItems()}
      patientId={patientId}
      patient={patient}
      defaultDependantId={dependantId}
      defaultDependantLabel={summarySubject?.fullName}
      showPrices={!summarySubject?.hmos?.length}
      onUpdated={() => {
        refreshQueueCount();
        navigate('/dashboard/doctor');
      }}
    />

    {canEdit && (
      <div className="flex items-center gap-2 w-full sm:w-auto flex-1 sm:flex-none">
        {isEditMode ? (
          <>
            <button
              className="btn btn-sm btn-success flex-1 sm:flex-initial gap-2"
              onClick={handleSaveEdit}
              disabled={isSavingEdit}
            >
              {isSavingEdit ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                'Save Changes'
              )}
            </button>
            <button
              className="btn btn-sm btn-ghost flex-1 sm:flex-initial"
              onClick={() => setIsEditMode(false)}
              disabled={isSavingEdit}
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            className="btn btn-sm btn-outline btn-primary flex-1 sm:flex-initial gap-2"
            onClick={() => setIsEditMode(true)}
          >
            <FaEdit className="w-3 h-3" />Edit Consultation
          </button>
        )}
      </div>
    )}
  </div>
          <DraftNotice draft={draft} className="mb-4" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            {/* Left Column - Key Clinical Info */}
            <div className="lg:col-span-2 min-w-0 space-y-4 sm:space-y-6">
              {/* Consultation Summary Section */}
              <div className="card bg-base-100 shadow-sm border border-base-200">
                <div className="card-body p-0">
                  <div className="p-3 sm:p-4 border-b border-base-200 bg-base-50/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-4">
                    <div className="flex items-center gap-2">
                      <FaNotesMedical className="text-primary w-4 sm:w-5 h-4 sm:h-5 flex-shrink-0" />
                      <h3 className="font-bold text-base sm:text-lg text-base-content">
                        Consultation Overview
                      </h3>
                    </div>
                    {canEdit && (
                      <button
                        className="btn btn-sm btn-outline btn-success gap-2 w-full sm:w-auto"
                        onClick={() => setIsDiagnosisModalOpen(true)}
                      >
                        <FaPlus className="w-3 h-3" />
                        {!diagnosis || diagnosis.toLowerCase().includes('pending')
                          ? 'Add Diagnosis'
                          : 'Edit Diagnoses'}
                      </button>
                    )}
                  </div>

                  <div className="p-3 sm:p-6 grid gap-3 sm:gap-6">
                    {/* Reason & Diagnosis Row */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60 mb-2">
                          Visit Reason
                        </h4>
                        <div className="p-3 bg-base-200/50 rounded-lg">
                          {isEditMode ? (
                            <textarea
                              className="textarea textarea-bordered w-full"
                              rows={3}
                              value={editForm.visitReason}
                              onChange={(e) =>
                                setEditForm((prev) => ({
                                  ...prev,
                                  visitReason: e.target.value,
                                }))
                              }
                            />
                          ) : (
                            <p className="font-medium text-base-content [overflow-wrap:anywhere]">
                              {visitReason}
                            </p>
                          )}
                        </div>
                      </div>
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60 mb-2">
                          Diagnosis
                        </h4>
                        {diagnosis.includes('Pending') ? (
                          <div className="p-3 rounded-lg border bg-warning/10 border-warning/20 text-base-content">
                            <p className="font-medium">{diagnosis}</p>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {diagnosis.split(',').map((item, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-2 px-3 py-1 bg-success/10 border border-success/30 rounded-full text-sm text-base-content font-medium"
                              >
                                {item.trim()}
                                <button
                                  type="button"
                                  className="text-error hover:text-red-700"
                                  onClick={() =>
                                    handleRemoveDiagnosisItem(item.trim())
                                  }
                                  title="Remove this diagnosis"
                                >
                                  <FaTimes className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    
                    {/* History of Presenting Complaint */}
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60 mb-2">
                        History of Presenting Complaint
                      </h4>
                      <div className="p-4 bg-base-200/30 rounded-xl border border-base-200 min-h-[100px] min-w-0 overflow-hidden">
                        {isEditMode ? (
                          <textarea
                            className="textarea textarea-bordered w-full max-w-full min-h-[100px] resize-y"
                            value={editForm.complaintHistory}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                complaintHistory: e.target.value,
                              }))
                            }
                          />
                        ) : (
                          <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed text-base-content/80">
                            {consultation?.complaintHistory ||
                              'No history of presenting complaint recorded.'}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Complaints */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60">
                          Patient Complaints
                        </h4>
                        {isEditMode && (
                          <button
                            className="btn btn-xs btn-primary gap-1"
                            onClick={() => setActiveModal('complaint')}
                          >
                            <FaPlus className="w-2 h-2" /> Add
                          </button>
                        )}
                      </div>
                      {isEditMode ? (
                        <div className="flex flex-wrap gap-2">
                          {editForm.complaints.map((item, idx) => (
                            <span
                              key={idx}
                              className="inline-flex max-w-full items-center gap-2 px-3 py-1 bg-base-200 border border-base-300 rounded-2xl text-sm"
                            >
                              <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] font-medium">{item.name}</span>
                              <span className="text-xs text-base-content/50">
                                {item.duration}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditForm((prev) => ({
                                    ...prev,
                                    complaints: prev.complaints.filter(
                                      (_, i) => i !== idx,
                                    ),
                                  }))
                                }
                                className="text-error"
                              >
                                <FaTimes className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                          {editForm.complaints.length === 0 && (
                            <span className="text-sm text-base-content/40 italic">
                              No complaints added
                            </span>
                          )}
                        </div>
                      ) : // existing view chips
                      complaints.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {complaints.map((item, idx) => (
                            <div
                              key={idx}
                              className="inline-flex max-w-full items-center gap-2 px-3 py-1 bg-base-100 border border-base-content/40 rounded-2xl"
                            >
                              <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] font-semibold">
                                {item.symptom}
                              </span>
                              {item.durationInDays && (
                                <span className="shrink-0 text-xs opacity-70 border-l pl-2">
                                  {item.durationInDays} days
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-base-content/50 italic">
                          No complaints recorded
                        </p>
                      )}
                    </div>

                    {/* Clinical Notes */}
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60 mb-2">
                        Clinical Notes
                      </h4>
                      <div className="p-4 bg-base-200/30 rounded-xl border border-base-200 min-h-[100px]">
                        {isEditMode ? (
                          <textarea
                            className="textarea textarea-bordered w-full min-h-[100px]"
                            value={editForm.notes}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                notes: e.target.value,
                              }))
                            }
                          />
                        ) : (
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-base-content/80">
                            {notes || 'No additional clinical notes.'}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Attachments */}
                    {consultation?.attachedFileIds &&
                      consultation.attachedFileIds.length > 0 && (
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60 mb-3 flex items-center gap-2">
                            <FaFileImage className="w-4 h-4" /> Attachments (
                            {consultation.attachedFileIds.length})
                          </h4>
                          {!attachedFiles.length && !isLoadingFiles ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                              {consultation.attachedFileIds.map(
                                (fileId, idx) => (
                                  <button
                                    key={idx}
                                    onClick={() =>
                                      handleOpenAttachmentViewer(idx)
                                    }
                                    disabled={isLoadingFiles}
                                    className="flex items-center justify-center p-3 bg-base-200/50 rounded-lg border border-base-200 hover:border-primary hover:bg-primary/5 transition-all group disabled:opacity-50 disabled:cursor-not-allowed"
                                    title="Click to load and view"
                                  >
                                    <div className="flex flex-col items-center gap-1 w-full">
                                      <FaFileImage className="w-6 h-6 text-primary group-hover:scale-110 transition-transform" />
                                      <span className="text-xs font-medium text-base-content/70 group-hover:text-primary text-center truncate w-full px-1">
                                        Load File {idx + 1}
                                      </span>
                                    </div>
                                  </button>
                                ),
                              )}
                            </div>
                          ) : isLoadingFiles ? (
                            <div className="flex justify-center p-8">
                              <span className="loading loading-spinner loading-lg text-primary"></span>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                              {attachedFiles.map((file, idx) => {
                                const isImage =
                                  /\.(jpg|jpeg|png|gif|webp)$/i.test(
                                    file.name || file.filename,
                                  );

                                const getImageUrl = () => {
                                  if (!file.data) return '';
                                  if (typeof file.data === 'string') {
                                    return file.data.startsWith('data:') ||
                                      file.data.startsWith('http')
                                      ? file.data
                                      : `data:${file.mimetype};base64,${file.data}`;
                                  }
                                  if (file.data instanceof Uint8Array) {
                                    const blob = new Blob([file.data], {
                                      type: file.mimetype,
                                    });
                                    return URL.createObjectURL(blob);
                                  }
                                  return '';
                                };
                                return (
                                  <div
                                    key={idx}
                                    className="relative group rounded-lg overflow-hidden border border-base-300 hover:border-primary transition-all cursor-pointer"
                                    onClick={() =>
                                      setCurrentFileIndex(idx) ||
                                      setIsAttachmentViewerOpen(true)
                                    }
                                  >
                                    {isImage && getImageUrl() ? (
                                      <>
                                        <img
                                          src={getImageUrl()}
                                          alt={file.name}
                                          className="w-full h-32 object-cover group-hover:scale-105 transition-transform"
                                        />
                                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                                          <span className="text-white text-sm font-semibold">
                                            View
                                          </span>
                                        </div>
                                      </>
                                    ) : (
                                      <div className="w-full h-32 bg-base-200 flex items-center justify-center group-hover:bg-base-300 transition-all">
                                        <FaFileImage className="w-10 h-10 text-base-content/40" />
                                      </div>
                                    )}
                                    <div className="p-2 bg-base-100 border-t border-base-300">
                                      <p
                                        className="text-xs font-medium text-base-content truncate"
                                        title={file.name}
                                      >
                                        {file.name || `File ${idx + 1}`}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                  </div>
                </div>
              </div>

              <div className="card bg-base-100 shadow-sm border border-base-200">
                <div className="card-body p-0">
                  <div className="p-3 sm:p-4 border-b border-base-200 bg-base-50/50 flex items-center gap-2">
                    <FaStethoscope className="text-primary w-4 sm:w-5 h-4 sm:h-5 flex-shrink-0" />
                    <h3 className="font-bold text-base sm:text-lg text-base-content">
                      Clinical Assessment
                    </h3>
                  </div>

                  <div className="p-2 sm:p-3 space-y-2">
                    <div className="collapse collapse-arrow bg-base-200/30 border border-base-200 rounded-lg">
                      <input type="checkbox" />
                      <div className="collapse-title text-sm font-semibold">
                        <span>
                          Review of Systems
                          {reviewOfSystems.length > 0 && ` (${reviewOfSystems.length})`}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-xs btn-ghost text-primary absolute right-9 top-2 z-20"
                            onClick={(event) => {
                              event.stopPropagation();
                              setEditingReview('new');
                            }}
                          >
                            + Add
                          </button>
                        )}
                      </div>
                      <div className="collapse-content">
                        {reviewOfSystems.length > 0 ? (
                          <ul className="space-y-2 text-sm">
                            {reviewOfSystems.map((review, index) => (
                              <li
                                key={review.id || index}
                                className="flex justify-between gap-3 border-b border-base-200 last:border-0 pb-2 last:pb-0"
                              >
                                <span className="font-medium capitalize">{review.system?.toLowerCase() === 'respiratory' || review.system?.toLowerCase() === 'respiration' ? 'chest' : review.system}</span>
                                <span className="flex items-center gap-2 text-base-content/70 text-right">
                                  {review.findings || (review.isNormal ? 'Normal' : '—')}
                                  {canEdit && (
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-ghost text-primary"
                                      onClick={() => setEditingReview(review)}
                                    >
                                      <FaEdit />
                                    </button>
                                  )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm text-base-content/50 italic">
                            No review of systems recorded
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="collapse collapse-arrow bg-base-200/30 border border-base-200 rounded-lg">
                      <input type="checkbox" />
                      <div className="collapse-title text-sm font-semibold">
                        <span>
                        Physical Examination
                        {examination?.findings?.length > 0 && ` (${examination.findings.length})`}
                      </span>
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-xs btn-ghost text-primary absolute right-9 top-2 z-20"
                            onClick={(event) => {
                              event.stopPropagation();
                              setEditingExamination(true);
                            }}
                          >
                            {examination ? <><FaEdit /> Edit</> : '+ Add'}
                          </button>
                        )}
                      </div>
                      <div className="collapse-content space-y-4">
                        {examination ? (
                          <div className="text-sm space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                              {[
                                ['Appearance', examination.generalAppearance],
                               
                              ].map(([label, value]) =>
                                value ? (
                                  <span key={label}>
                                    <span className="text-base-content/50">{label}:</span>{' '}
                                    {value}
                                  </span>
                                ) : null
                              )}
                            </div>

                            {examination.generalNotes && (
                              <p className="text-base-content/80 bg-base-200/40 rounded p-2">
                                {examination.generalNotes}
                              </p>
                            )}

                            {examination.findings?.length > 0 && (
                              <ul className="space-y-1">
                                {examination.findings.map((finding, index) => (
                                  <li
                                    key={finding.id || index}
                                    className="flex justify-between gap-3 border-b border-base-200 last:border-0 pb-1 last:pb-0"
                                  >
                                    <span className="font-medium">{finding.system?.toUpperCase() === 'RESPIRATORY' || finding.system?.toUpperCase() === 'RESPIRATION' ? 'CHEST' : finding.system}</span>
                                    <span className="text-base-content/70 text-right">
                                      {finding.findings || '—'}{' '}
                                      {finding.isNormal && (
                                        <span className="text-success">(Normal)</span>
                                      )}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ) : (
                          <p className="text-sm text-base-content/50 italic">
                            No examination recorded
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Treatment Plan Section */}
              <div className="card bg-base-100 shadow-sm border border-base-200">
                <div className="card-body p-0">
                  <div className="p-3 sm:p-4 border-b border-base-200 bg-base-50/50 flex flex-col gap-3 sm:gap-0 sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <FaPrescriptionBottleAlt className="text-success w-4 sm:w-5 h-4 sm:h-5 flex-shrink-0" />
                      <h3 className="font-bold text-base sm:text-lg text-base-content">
                        Treatment Plan & Orders
                      </h3>
                    </div>
                    {canEdit ? (
                      <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                        <button
                          className="btn btn-sm btn-ghost text-primary hover:bg-primary/10 gap-2 flex-1 sm:flex-none min-w-[120px]"
                          onClick={() => setIsInvestigationModalOpen(true)}
                        >
                          <FaFlask className="hidden sm:inline" /> Order Labs
                        </button>
                        <button
                          className="btn btn-sm btn-primary gap-2 flex-1 sm:flex-none min-w-[120px]"
                          onClick={() =>
                            navigate(
                              `/dashboard/doctor/medical-history/${patientId}/consultation/${consultationId}/prescription`,
                              {
                                state: {
                                  dependantId: consultation?.dependantId || null,
                                  dependantSnapshot:
                                    consultation?.dependant || null,
                                  patientSnapshot: patient,
                                },
                              },
                            )
                          }
                        >
                          <FaPrescriptionBottleAlt className="hidden sm:inline" /> Prescribe
                        </button>
                        <button
                          className="btn btn-sm btn-ghost text-base-content/70 hover:bg-base-200 gap-2 flex-1 sm:flex-none min-w-[120px]"
                          onClick={openAdmissionConfirmation}
                          disabled={activeAdmissions.some((item) => String(item.status || '').toLowerCase() === 'active')}
                        >
                          <FaHospital className="hidden sm:inline" />
                          {activeAdmissions.some((item) => String(item.status || '').toLowerCase() === 'active') ? 'Admission Confirmed' : 'Confirm Admission'}
                        </button>
                        <button
                          className="btn btn-sm btn-ghost text-base-content/70 hover:bg-base-200 gap-2 flex-1 sm:flex-none min-w-[120px]"
                          onClick={handleAddProcedureClick}
                        >
                          <FaHospital className="hidden sm:inline" /> Procedure
                        </button>
                      </div>
                    ) : (
                      <div className="badge badge-error badge-sm gap-1 font-semibold py-2 px-3">
                        <FaLock className="w-3 h-3" /> Actions Locked (24h+ Expired)
                      </div>
                    )}
                  </div>

                  <div className="p-3 sm:p-6 space-y-6 sm:space-y-8">
                    {/* Lab Requests (Placeholder) */}
                    <div>
                      <h4 className="text-sm font-bold text-base-content mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-info"></span>
                        Lab Investigations
                      </h4>
                      {labRequests.length > 0 ? (
                        <div className="grid gap-2 sm:gap-3">
                          {labRequests.map((lab, idx) => (
                            <div
                              key={idx}
                              className="flex flex-col sm:flex-row sm:justify-between sm:items-start mb-2 gap-2"
                            >
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`badge ${lab.status === 'in_progress' ? 'badge-info' : lab.status === 'completed' ? 'badge-success' : 'badge-ghost'} badge-sm`}
                                  >
                                    {lab.status.replace('_', ' ')}
                                  </span>

                                  <span className="text-xs text-base-content/50">
                                    Requested {formatNigeriaDate(lab.createdAt)}
                                  </span>
                                  {lab.doctorId && (
                                    <span className="text-xs text-base-content/50">
                                      • by Dr. {getDoctorName(lab.doctorId)}
                                    </span>
                                  )}
                                </div>

                                <div className="text-sm text-base-content/70">
                                  {lab.tests
                                    ?.map((test) => test.name)
                                    .join(', ')}
                                </div>
                              </div>

                              {/* ACTION BUTTONS */}
                              {!lab.isBilled && canEdit && (
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    className="btn btn-xs btn-ghost text-warning"
                                    onClick={() => {
                                      setEditingLab(lab);
                                      setIsInvestigationModalOpen(true);
                                    }}
                                  >
                                    <FaEdit />
                                  </button>

                                  <button
                                    type="button"
                                    className="btn btn-xs btn-ghost text-error"
                                    onClick={() => handleDeleteLab(lab._id)}
                                  >
                                    <FaTrash />
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6 bg-base-200/20 rounded-lg border border-dashed border-base-300">
                          <p className="text-sm text-base-content/50">
                            No lab investigations ordered yet
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="divider my-0"></div>

                    <div>
                      <h4>Procedures / Surgical Notes</h4>
                    </div>
                    <div className="max-h-72 overflow-y-auto pr-1 space-y-3">
                      {procedures.length > 0 ? (
                        procedures.map((proc, idx) => (
                          <div
                            key={proc.id || proc._id || proc.appointmentId || idx}
                            className="border border-base-200 rounded-lg p-3 hover:shadow-sm hover:border-primary transition-all cursor-pointer"
                            onClick={() => {
                              setSelectedProcedureId(
                                proc._id || proc.id || proc.appointmentId,
                              );
                              setIsProcedureDetailsOpen(true);
                            }}
                          >
                            <div className="flex justify-between items-start mb-1">
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`badge badge-sm ${
                                      proc.status === 'completed'
                                        ? 'badge-success'
                                        : proc.status === 'cancelled'
                                          ? 'badge-error'
                                          : 'badge-ghost'
                                    }`}
                                  >
                                    {proc.status?.replace('_', ' ') ||
                                      'scheduled'}
                                  </span>
                                  <span className="text-xs text-base-content/50">
                                    {formatNigeriaDate(proc.appointmentDate)} •
                                  </span>
                                </div>
                                <span className="text-sm font-medium text-base-content">
                                  {proc.procedureName}{' '}
                                  {proc.procedureCode &&
                                    `(${proc.procedureCode})`}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-6 bg-base-200/20 rounded-lg border border-dashed border-base-300">
                          <p className="text-sm text-base-content/50">
                            No procedures scheduled yet
                          </p>
                        </div>
                      )}
                    </div>

                    {selectedProcedure && (
                      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
                        <div className="w-full max-w-2xl rounded-xl bg-base-100 shadow-xl max-h-[85vh] overflow-y-auto">
                          <div className="flex items-center justify-between border-b border-base-200 p-5 sticky top-0 bg-base-100 z-10">
                            <h2 className="text-lg font-bold">
                              Surgical Note Details
                            </h2>
                            <button
                              type="button"
                              className="btn btn-sm btn-circle btn-ghost"
                              onClick={() => setSelectedProcedure(null)}
                            >
                              <FaTimes />
                            </button>
                          </div>
                          <div className="p-6 space-y-6">
                            <div className="flex items-center gap-2">
                              <span
                                className={`badge ${selectedProcedure.status === 'completed' ? 'badge-success' : selectedProcedure.status === 'in_progress' ? 'badge-info' : selectedProcedure.status === 'cancelled' ? 'badge-error' : 'badge-ghost'}`}
                              >
                                {selectedProcedure.status?.replace('_', ' ')}
                              </span>
                              <span className="text-sm text-base-content/60">
                                {formatNigeriaDate(
                                  selectedProcedure.scheduledDate,
                                )}
                              </span>
                            </div>

                            <div className="grid md:grid-cols-2 gap-4">
                              <div>
                                <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60 mb-1">
                                  Procedure
                                </h4>
                                <p className="font-medium">
                                  {selectedProcedure.procedureName}{' '}
                                  {selectedProcedure.procedureCode &&
                                    `(${selectedProcedure.procedureCode})`}
                                </p>
                              </div>
                            </div>

                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/60 mb-1">
                                Notes
                              </h4>
                              <p className="text-sm bg-base-200/40 rounded-lg p-3">
                                {selectedProcedure.notes ||
                                  'No additional notes'}
                              </p>
                            </div>
                          </div>
                          <div className="flex justify-end gap-2 p-5 border-t border-base-200 sticky bottom-0 bg-base-100">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline btn-warning gap-2"
                              onClick={() => {
                                setSelectedProcedure(null);
                                handleEditProcedure(selectedProcedure);
                              }}
                            >
                              <FaEdit /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              onClick={() => setSelectedProcedure(null)}
                            >
                              Close
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Prescriptions */}
                    <div>
                      <h4 className="text-sm font-bold text-base-content mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-success"></span>
                        Active Prescriptions
                      </h4>
                      {recentPrescriptions.length > 0 ? (
                        <div className="grid gap-3">
                          {recentPrescriptions.map((pres, idx) => (
                            <div
                              key={idx}
                              className="border border-base-200 rounded-lg p-3 hover:shadow-sm transition-shadow"
                            >
                              <div className="flex justify-between items-start mb-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`badge ${pres.status === 'pending' ? 'badge-warning' : 'badge-success'} badge-sm`}
                                  >
                                    {pres.status}
                                  </span>
                                  <span className="text-xs text-base-content/50">
                                    Ordered {formatNigeriaDate(pres.createdAt)}
                                  </span>
                                  {pres.doctorId && (
                                    <span className="text-xs text-base-content/50">
                                      • by Dr. {getDoctorName(pres.doctorId)}
                                    </span>
                                  )}
                                </div>

                                {/* ACTION BUTTONS */}
                                {!pres.isBilled && canEdit && (
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-ghost text-warning"
                                      onClick={() =>
                                        navigate(
                                          `/dashboard/doctor/medical-history/${patientId}/consultation/${consultationId}/prescription`,
                                          { state: { prescription: pres } },
                                        )
                                      }
                                    >
                                      <FaEdit />
                                    </button>

                                    <button
                                      type="button"
                                      className="btn btn-xs btn-ghost text-error"
                                      onClick={() =>
                                        handleDeletePrescription(pres._id)
                                      }
                                    >
                                      <FaTrash />
                                    </button>
                                  </div>
                                )}
                              </div>
                              <div className="space-y-1">
                                {pres.medications?.map((med, mIdx) => (
                                  <div
                                    key={mIdx}
                                    className="flex items-center gap-2 text-sm"
                                  >
                                    <span className="font-medium text-base-content">
                                      {med.drugName}
                                    </span>
                                    <span className="text-base-content/40">
                                      •
                                    </span>
                                    <span className="text-base-content/70">
                                      {med.dosage}
                                    </span>
                                    <span className="text-base-content/40">
                                      •
                                    </span>
                                    <span className="text-base-content/70">
                                      {med.frequency}
                                    </span>
                                    <span className="text-base-content/40">
                                      •
                                    </span>
                                    <span className="text-base-content/70">
                                      {med.duration}
                                    </span>
                                    <span className="text-base-content/40">
                                      •
                                    </span>
                                    <span className="text-base-content/70">
                                      {med.availability}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6 bg-base-200/20 rounded-lg border border-dashed border-base-300">
                          <p className="text-sm text-base-content/50">
                            No prescriptions ordered yet
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Admission section */}
                    {/* Active Admissions */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-bold text-base-content flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-primary"></span>
                          Active Admissions
                        </h4>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() =>
                            navigate(
                              `/dashboard/doctor/view-admissions/${patientId}`,
                              {
                                state: {
                                  dependantId: consultation?.dependantId,
                                  dependantSnapshot:
                                    consultation?.type === 'dependant'
                                      ? consultation?.snapshot
                                      : null,
                                },
                              },
                            )
                          }
                        >
                          View All
                        </button>
                      </div>

                      {activeAdmissions.length > 0 ? (
                        <div className="grid gap-3">
                          {activeAdmissions.map((admission, idx) => (
                            <div
                              key={admission._id || idx}
                              className="border border-base-200 rounded-lg p-4 hover:shadow-sm hover:border-primary transition-all cursor-pointer"
                              onClick={() => setSelectedAdmission(admission)}
                            >
                              <div className="flex items-start justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-base-content/50">
                                    Admission
                                  </span>
                                  {admission.wardId && (
                                    <span className="badge badge-outline badge-sm">Ward assigned</span>
                                  )}
                                  {admission.doctorId && (
                                    <span className="text-xs text-base-content/50">
                                      • by Dr. {getDoctorName(admission.doctorId)}
                                    </span>
                                  )}
                                </div>

                                {!admission.isBilled && !admission.billId && canEdit && (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-ghost"
                                      aria-label="Edit unbilled admission"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        setAdmissionForEdit(admission);
                                      }}
                                    >
                                      <FaEdit />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-ghost text-error"
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        if (admission._id) {
                                          try {
                                            await deleteAdmission(admission._id);
                                          } catch (err) {
                                            console.error('Failed to delete admission:', err);
                                            toast.error('Failed to delete admission');
                                            return;
                                          }
                                        }
                                        setActiveAdmissions((prev) =>
                                          prev.filter((a) =>
                                            a._id
                                              ? a._id !== admission._id
                                              : a !== admission,
                                          ),
                                        );
                                      }}
                                    >
                                      <FaTrash />
                                    </button>
                                  </div>
                                )}
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-base-content/70">
                                <span>Ward: {admission.ward || 'Not assigned'}</span>
                                <span>Bed: {admission.bedNumber || 'Not assigned'}</span>
                              </div>
                              {admission.reason && (
                                <p className="mt-2 whitespace-pre-wrap text-sm text-base-content/80">
                                  <span className="font-semibold">Reason: </span>{admission.reason}
                                </p>
                              )}
                              <div className="mt-3 space-y-3">
                                {admission.admissions?.map((item, itemIndex) => (
                                  <div key={item._id || item.serviceChargeId || itemIndex} className="rounded-lg bg-base-200/20 p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-medium text-sm">
                                        {item.name} — {Math.max(1, Number(item.coverageDays ?? admission.initialCoverageDays) || 1)} day(s)
                                      </span>
                                      {!summarySubject?.hmos?.length && item.amount != null && (
                                        <span className="text-xs text-base-content/60">
                                          ₦{Number(item.amount).toLocaleString()} / day
                                        </span>
                                      )}
                                    </div>
                                    {item.clinicalInstructions && (
                                      <p className="mt-2 whitespace-pre-wrap text-xs text-base-content/70">
                                        Doctor&apos;s instructions: {item.clinicalInstructions}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                              {admission.admissionNotes && (
                                <p className="mt-3 whitespace-pre-wrap rounded-lg bg-warning/5 p-3 text-xs text-base-content/70">
                                  Nursing note: {admission.admissionNotes}
                                </p>
                              )}
                              <p className="mt-3 text-xs text-primary">Click for full admission details →</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6 bg-base-200/20 rounded-lg border border-dashed border-base-300">
                          <p className="text-sm text-base-content/50">
                            No active admissions yet
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Additional Notes for Nurse */}
                    <div>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-3 gap-2">
                        <h4 className="text-sm font-bold text-base-content flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-warning flex-shrink-0"></span>
                          Additional Note for Nurse
                        </h4>
                        <button
                          type="submit"
                          className="btn btn-sm btn-primary w-full sm:w-auto"
                          onClick={handleSaveAdditionalNotes}
                        >
                          Save Note
                        </button>
                      </div>
                      <textarea
                        className="textarea textarea-bordered w-full text-sm"
                        required
                        placeholder="Enter any additional instructions or notes for the nurse..."
                        rows={3}
                        value={additionalNotes}
                        onChange={(e) => setAdditionalNotes(e.target.value)}
                      />
                    </div>
                    <div>
                      <h4>Additional Note History</h4>
                      {(() => {
                        const rawNotes = consultation?.additionalNotes;
                        const notes = Array.isArray(rawNotes)
                          ? rawNotes
                          : rawNotes
                            ? [
                                {
                                  note: rawNotes,
                                  date:
                                    consultation?.updatedAt ||
                                    consultation?.createdAt,
                                  doctorName: doctorName,
                                },
                              ]
                            : [];

                        return notes.length > 0 ? (
                          <ul className="space-y-2 mt-2">
                            {notes.map((note, idx) => (
                              <li
                                key={idx}
                                className="p-3 bg-base-200/50 rounded-lg border border-base-200"
                              >
                                <div className="flex items-center gap-2 mb-1">
                                  <FaStickyNote className="w-4 h-4 text-warning" />
                                  <span className="text-xs text-base-content/50">
                                    {formatNigeriaDate(note.date)} by Dr.{' '}
                                    {note.doctorName || 'Unknown'}
                                  </span>
                                </div>
                                <div className="flex gap-2">
                                  <p className="text-sm text-base-content flex">
                                    {note.note}{' '}
                                  </p>

                                  <button
                                    type="button"
                                    className="btn btn-xs btn-ghost text-warning"
                                    onClick={() =>
                                      handleEditAdditionalNote(
                                        note.id,
                                        note.note,
                                      )
                                    }
                                  >
                                    <FaEdit />
                                  </button>

                                  <button
                                    type="button"
                                    className="btn btn-xs btn-ghost text-error"
                                    onClick={() =>
                                      handleDeleteAdditionalNote(note.id)
                                    }
                                  >
                                    <FaTrash />
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm text-base-content/50 italic mt-2">
                            No previous notes history.
                          </p>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column - History & Background */}
            <div className="space-y-4 sm:space-y-6">
              {/* Medical History */}
              <div className="card bg-base-100 shadow-sm border border-base-200">
                <div className="card-body p-3 sm:p-5">
                  <div className="flex items-center justify-between mb-3 sm:mb-4 gap-2">
                    <div className="flex items-center gap-2 text-primary min-w-0">
                      <FaHistory className="flex-shrink-0" />
                      <h3 className="font-bold uppercase text-xs sm:text-sm tracking-wider truncate">
                        Medical History
                      </h3>
                    </div>
                    {isEditMode && (
                      <button
                        className="btn btn-xs btn-primary"
                        onClick={() => setActiveModal('medical history')}
                      >
                        <FaPlus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {isEditMode ? (
                    <div className="flex flex-wrap gap-2">
                      {editForm.medicalHistory.map((item, idx) => (
                        <span
                          key={idx}
                          className="inline-flex max-w-full items-center gap-2 px-3 py-1 bg-base-200 border border-base-300 rounded-2xl text-sm"
                        >
                          {item}
                          <button
                            type="button"
                            onClick={() =>
                              setEditForm((prev) => ({
                                ...prev,
                                medicalHistory: prev.medicalHistory.filter(
                                  (_, i) => i !== idx,
                                ),
                              }))
                            }
                            className="text-error"
                          >
                            <IoCloseCircleOutline className="w-4 h-4" />
                          </button>
                        </span>
                      ))}
                      {editForm.medicalHistory.length === 0 && (
                        <span className="text-sm text-base-content/40 italic">
                          None added
                        </span>
                      )}
                    </div>
                  ) : medicalHistory.length > 0 ? (
                    <ul className="space-y-3">
                      {medicalHistory.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex justify-between items-start text-sm border-b border-base-200 last:border-0 pb-2"
                        >
                          <span className="font-medium">
                            {typeof item === 'object'
                              ? item.title || item.name
                              : item}
                          </span>
                          <span className="text-base-content/60 bg-base-200 px-2 py-0.5 rounded text-xs">
                            {idx + 1}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-base-content/50 italic">
                      None recorded
                    </p>
                  )}
                </div>
              </div>

              {/* Surgical History */}
              <div className="card bg-base-100 shadow-sm border border-base-200">
                <div className="card-body p-3 sm:p-5">
                  <div className="flex items-center justify-between mb-3 sm:mb-4 gap-2">
                    <div className="flex items-center gap-2 text-secondary min-w-0">
                      <FaSyringe className="flex-shrink-0" />
                      <h3 className="font-bold uppercase text-xs sm:text-sm tracking-wider truncate">
                        Surgical History
                      </h3>
                    </div>
                    {isEditMode && (
                      <button
                        className="btn btn-xs btn-secondary"
                        onClick={() => setActiveModal('surgical')}
                      >
                        <FaPlus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {isEditMode ? (
                    <div className="flex flex-wrap gap-2">
                      {editForm.surgicalHistory.map((item, idx) => (
                        <span
                          key={idx}
                          className="inline-flex max-w-full items-center gap-2 px-3 py-1 bg-base-200 border border-base-300 rounded-2xl text-sm"
                        >
                          {item}
                          <button
                            type="button"
                            onClick={() =>
                              setEditForm((prev) => ({
                                ...prev,
                                surgicalHistory: prev.surgicalHistory.filter(
                                  (_, i) => i !== idx,
                                ),
                              }))
                            }
                            className="text-error"
                          >
                            <IoCloseCircleOutline className="w-4 h-4" />
                          </button>
                        </span>
                      ))}
                      {editForm.surgicalHistory.length === 0 && (
                        <span className="text-sm text-base-content/40 italic">
                          None added
                        </span>
                      )}
                    </div>
                  ) : surgicalHistory.length > 0 ? (
                    <ul className="space-y-3">
                      {surgicalHistory.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex justify-between items-start text-sm border-b border-base-200 last:border-0 pb-2 last:pb-0"
                        >
                          <span className="font-medium">
                            {typeof item === 'object'
                              ? item.procedureName ||
                                item.procedure ||
                                item.title ||
                                item.name
                              : item}
                          </span>
                          {typeof item === 'object' && item.dateOfSurgery && (
                            <span className="text-base-content/60 text-xs">
                              {formatNigeriaDate(item.dateOfSurgery)}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-base-content/50 italic">
                      None recorded
                    </p>
                  )}
                </div>
              </div>

              {/* Allergies */}
              <div className="card bg-base-100 shadow-sm border border-base-200">
                <div className="card-body p-3 sm:p-5">
                  <div className="flex items-center justify-between mb-3 sm:mb-4 gap-2">
                    <div className="flex items-center gap-2 text-error min-w-0">
                      <FaAllergies className="flex-shrink-0" />
                      <h3 className="font-bold uppercase text-xs sm:text-sm tracking-wider truncate">
                        Allergies
                      </h3>
                    </div>
                    {isEditMode && (
                      <button
                        className="btn btn-xs btn-error"
                        onClick={() => setActiveModal('allergic')}
                      >
                        <FaPlus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {isEditMode ? (
                    <div className="flex flex-wrap gap-2">
                      {editForm.allergyHistory.map((item, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-2 px-3 py-1 bg-error/10 border border-error/30 rounded-full text-sm"
                        >
                          {item}
                          <button
                            type="button"
                            onClick={() =>
                              setEditForm((prev) => ({
                                ...prev,
                                allergyHistory: prev.allergyHistory.filter(
                                  (_, i) => i !== idx,
                                ),
                              }))
                            }
                            className="text-error"
                          >
                            <IoCloseCircleOutline className="w-4 h-4" />
                          </button>
                        </span>
                      ))}
                      {editForm.allergyHistory.length === 0 && (
                        <span className="text-sm text-base-content/40 italic">
                          None added
                        </span>
                      )}
                    </div>
                  ) : allergyHistory.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {allergyHistory.map((item, idx) => (
                        <div
                          key={idx}
                          className="badge badge-error badge-outline gap-1 h-auto py-1"
                        >
                          <span className="font-medium">
                            {typeof item === 'object'
                              ? item.allergen ||
                                item.title ||
                                item.name ||
                                JSON.stringify(item)
                              : item}
                          </span>
                          {typeof item === 'object' && item.reaction && (
                            <span className="text-xs opacity-75">
                              ({item.reaction})
                            </span>
                          )}
                          {!item.reaction && (
                            <span className="text-xs opacity-75">
                              (reaction)
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-base-content/50 italic">
                      None recorded
                    </p>
                  )}
                  {consultation?.dependantName && (
                    <div className="mt-2">
                      <span className="badge badge-info badge-sm">
                        Dependant: {consultation.dependantName}
                      </span>
                      {consultation.dependantRelation && (
                        <span className="badge badge-outline badge-sm ml-2">
                          {consultation.dependantRelation}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Gynaecological History */}
              {isFemale && (
                <div className="flex gap-4">
                  <div className="mt-1 bg-secondary/10 p-2 rounded-full text-secondary h-min">
                    <FaFileMedical className="flex-shrink-0" />
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-center mb-2">
                      <h4 className="font-semibold text-base-content">
                        Gynaecological History
                      </h4>
                      {isEditMode && (
                        <button
                          onClick={() => setActiveModal('gynaecological')}
                          className="btn btn-xs btn-outline btn-secondary gap-1"
                        >
                          <FaPlus className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {isEditMode ? (
                      <div className="flex flex-wrap gap-2">
                        {editForm.gynaecologicalHistory.map((item, idx) => (
                          <span
                            key={idx}
                            className="inline-flex max-w-full items-center gap-2 px-3 py-1 bg-base-200 border border-base-300 rounded-2xl text-sm"
                          >
                            {item}
                            <button
                              type="button"
                              onClick={() =>
                                setEditForm((prev) => ({
                                  ...prev,
                                  gynaecologicalHistory: prev.gynaecologicalHistory.filter(
                                    (_, i) => i !== idx,
                                  ),
                                }))
                              }
                              className="text-error hover:text-red-600"
                            >
                              <IoCloseCircleOutline className="w-4 h-4" />
                            </button>
                          </span>
                        ))}
                        {editForm.gynaecologicalHistory.length === 0 && (
                          <span className="text-sm text-base-content/40 italic">
                            None added
                          </span>
                        )}
                      </div>
                    ) : (editForm.gynaecologicalHistory || []).length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {(editForm.gynaecologicalHistory || []).map((item, idx) => (
                          <div
                            key={idx}
                            className="badge badge-secondary badge-outline gap-1 h-auto py-1 px-3"
                          >
                            <span className="font-medium">
                              {typeof item === 'object'
                                ? item.title ||
                                  item.name ||
                                  JSON.stringify(item)
                                : item}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-base-content/50 italic">
                        None recorded
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Obstetrics History */}
              {isFemale && (
                <div className="flex gap-4">
                  <div className="mt-1 bg-secondary/10 p-2 rounded-full text-secondary h-min">
                    <FaFileMedical className="flex-shrink-0" />
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-center mb-2">
                      <h4 className="font-semibold text-base-content">
                        Obstetrics History
                      </h4>
                      {isEditMode && (
                        <button
                          onClick={() => setActiveModal('obstetrics')}
                          className="btn btn-xs btn-outline btn-secondary gap-1"
                        >
                          <FaPlus className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {isEditMode ? (
                      <div className="flex flex-wrap gap-2">
                        {(editForm.obstetricsHistory || []).map((item, idx) => (
                          <span
                            key={idx}
                            className="inline-flex max-w-full items-center gap-2 px-3 py-1 bg-base-200 border border-base-300 rounded-2xl text-sm"
                          >
                            {item}
                            <button
                              type="button"
                              onClick={() =>
                                setEditForm((prev) => ({
                                  ...prev,
                                  obstetricsHistory: (prev.obstetricsHistory || []).filter(
                                    (_, i) => i !== idx,
                                  ),
                                }))
                              }
                              className="text-error hover:text-red-600"
                            >
                              <IoCloseCircleOutline className="w-4 h-4" />
                            </button>
                          </span>
                        ))}
                        {(editForm.obstetricsHistory || []).length === 0 && (
                          <span className="text-sm text-base-content/40 italic">
                            None added
                          </span>
                        )}
                      </div>
                    ) : (editForm.obstetricsHistory || []).length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {(editForm.obstetricsHistory || []).map((item, idx) => (
                          <div
                            key={idx}
                            className="badge badge-secondary badge-outline gap-1 h-auto py-1 px-3"
                          >
                            <span className="font-medium">
                              {typeof item === 'object'
                                ? item.title ||
                                  item.name ||
                                  JSON.stringify(item)
                                : item}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-base-content/50 italic">
                        None recorded
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Family History */}
              <div className="card bg-base-100 shadow-sm border border-base-200">
                <div className="card-body p-3 sm:p-5">
                  <div className="flex items-center justify-between mb-3 sm:mb-4 gap-2">
                    <div className="flex items-center gap-2 text-info min-w-0">
                      <FaUsers className="flex-shrink-0" />
                      <h3 className="font-bold uppercase text-xs sm:text-sm tracking-wider truncate">
                        Family History
                      </h3>
                    </div>
                    {isEditMode && (
                      <button
                        className="btn btn-xs btn-info"
                        onClick={() => setActiveModal('family')}
                      >
                        <FaPlus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {isEditMode ? (
                    <div className="space-y-2">
                      {editForm.familyHistory.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between px-3 py-2 bg-base-200 border border-base-300 rounded-lg text-sm"
                        >
                          <div className="flex gap-4">
                            <span className="font-medium">{item.title}</span>
                            <span className="text-base-content/60">
                              {item.value}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setEditForm((prev) => ({
                                ...prev,
                                familyHistory: prev.familyHistory.filter(
                                  (_, i) => i !== idx,
                                ),
                              }))
                            }
                            className="text-error"
                          >
                            <IoCloseCircleOutline className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      {editForm.familyHistory.length === 0 && (
                        <span className="text-sm text-base-content/40 italic">
                          None added
                        </span>
                      )}
                    </div>
                  ) : familyHistory.length > 0 ? (
                    <ul className="space-y-3">
                      {familyHistory.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex justify-between items-start text-sm border-b border-base-200 last:border-0 pb-2 last:pb-0"
                        >
                          <span className="font-medium">
                            {typeof item === 'object'
                              ? item.relation || item.title
                              : item}
                          </span>
                          <span className="text-base-content/70">
                            {typeof item === 'object'
                              ? item.condition || item.value
                              : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-base-content/50 italic">
                      None recorded
                    </p>
                  )}
                </div>
              </div>

              {/* Social History */}
              <div className="card bg-base-100 shadow-sm border border-base-200">
                <div className="card-body p-3 sm:p-5">
                  <div className="flex items-center justify-between mb-3 sm:mb-4 gap-2">
                    <div className="flex items-center gap-2 text-success min-w-0">
                      <FaUsers className="flex-shrink-0" />
                      <h3 className="font-bold uppercase text-xs sm:text-sm tracking-wider truncate">
                        Social History
                      </h3>
                    </div>
                    {isEditMode && (
                      <button
                        className="btn btn-xs btn-success"
                        onClick={() => setActiveModal('social')}
                      >
                        <FaPlus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {isEditMode ? (
                    <div className="flex flex-wrap gap-2">
                      {editForm.socialHistory.map((item, idx) => (
                        <span
                          key={idx}
                          className="inline-flex max-w-full items-center gap-2 px-3 py-1 bg-base-200 border border-base-300 rounded-2xl text-sm"
                        >
                          {item}
                          <button
                            type="button"
                            onClick={() =>
                              setEditForm((prev) => ({
                                ...prev,
                                socialHistory: prev.socialHistory.filter(
                                  (_, i) => i !== idx,
                                ),
                              }))
                            }
                            className="text-error"
                          >
                            <IoCloseCircleOutline className="w-4 h-4" />
                          </button>
                        </span>
                      ))}
                      {editForm.socialHistory.length === 0 && (
                        <span className="text-sm text-base-content/40 italic">
                          None added
                        </span>
                      )}
                    </div>
                  ) : socialHistory.length > 0 ? (
                    <ul className="space-y-3">
                      {socialHistory.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex justify-between items-start text-sm border-b border-base-200 last:border-0 pb-2 last:pb-0"
                        >
                          <span className="font-medium">
                            {typeof item === 'object'
                              ? item.title || item.habit || item.name
                              : item}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-base-content/50 italic">
                      None recorded
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <WhatChanged consultationId={consultationId} />

          {/* Bottom Spacing */}
          <div className="h-12"></div>
        </div>
      </div>
  
    </DoctorLayout>
  );
};

export default ViewConsultation;

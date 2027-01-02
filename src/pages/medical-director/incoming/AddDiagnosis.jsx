import { todayText } from '@/utils/serverClock';
import React, { useEffect, useMemo, useState } from "react";
import { activeCardOf } from '@/constants/cardTypes';
import { useAutosave } from "@/hooks/useAutosave";
import DraftNotice from "@/components/common/DraftNotice";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Header } from "@/components/common";
import Sidebar from "@/components/medical-director/dashboard/Sidebar";
import { getPatientById, updatePatientStatus } from "@/services/api/patientsAPI";
import { getAllComplaint } from "@/services/api/medicalRecordAPI";
import { createConsultation } from "@/services/api/consultationAPI";
import { getAllDependantsForPatient, getDependantById } from "@/services/api/dependantAPI";
import { getVitalsByPatient, normalizeVitalsResponse, getLatestVital } from "@/services/api/vitalsAPI";
import { useAppSelector } from "@/store/hooks";
import toast from "react-hot-toast";
import { fitConsultationFiles } from "@/utils/consultationFiles";
import { IoCloseCircleOutline } from "react-icons/io5";
import { IoIosCloseCircleOutline } from "react-icons/io";

// Modals
import AddComplaintModal from "./modals/AddComplaintModal";
import AddFamilyHistoryModal from "./modals/AddFamilyHistoryModal";
import AddHistoryModal from "./modals/AddHistoryModal";
import { ConfirmationModal } from "@/components/modals";
import { getInventories } from "@/services/api/inventoryAPI";
import CurrentVitalsCard from "@/components/doctor/patient/CurrentVitalsCard";
import KolakLoader from "@/components/common/KolakLoader";

import ClinicalAssessmentFields from "@/components/consultation/ClinicalAssessmentFields";
import { emptyEntry, saveClinicalAssessment, tickedWithoutFindings } from "@/utils/clinicalAssessment";
import { createReviewOfSystems, getReviewOfSystemsByConsultationId } from "@/services/api/reviewOfSystemAPI";
import { createExamination, getExaminationByConsultationId, updateExamination } from "@/services/api/examinationAPI";

const assessmentAPI = {
  createReviews: createReviewOfSystems,
  getReviews: getReviewOfSystemsByConsultationId,
  createExamination,
  getExamination: getExaminationByConsultationId,
  updateExamination,
};

const AddDiagnosis = () => {
  const { patientId } = useParams();
  const location = useLocation();
  const incomingDependantId = location?.state?.dependantId || null;
  const incomingDependantSnapshot = location?.state?.dependantSnapshot || null;
  const navigate = useNavigate();
  const fromIncoming = location?.state?.from === "incoming";
  const snapshot = location?.state?.patientSnapshot;
  const isPostnatalConsultation = location?.state?.consultationType === "postnatal";
  const antenatalRecordId = location?.state?.antenatalRecordId || null;

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loadingPatient, setLoadingPatient] = useState(!!patientId && !snapshot);
  const [patient, setPatient] = useState(snapshot || null);
  const [saving, setSaving] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [dependants, setDependants] = useState([]);
  const [fullDependantRecord, setFullDependantRecord] = useState(null);
  const [selectedDependantId, setSelectedDependantId] = useState(incomingDependantId || "");

  const selectedDependant = useMemo(() => {
    if (!selectedDependantId) return null;
    return (
      dependants.find(d => (d.id || d._id) === selectedDependantId) ||
      fullDependantRecord ||
      incomingDependantSnapshot ||
      null
    );
  }, [selectedDependantId, dependants, fullDependantRecord, incomingDependantSnapshot]);

  // Form State
  const [complaints, setComplaints] = useState([]);
  const [medicalHistory, setMedicalHistory] = useState([]);
  const [surgicalHistory, setSurgicalHistory] = useState([]);
  const [familyHistory, setFamilyHistory] = useState([]);
  const [socialHistory, setSocialHistory] = useState([]);
  const [allergicHistory, setAllergicHistory] = useState([]);
  const [gynaecologicalHistory, setGynaecologicalHistory] = useState([]);
  const [obstetricsHistory, setObstetricsHistory] = useState([]);
  const [notes, setNotes] = useState("");
  const [visitReason, setVisitReason] = useState(isPostnatalConsultation ? "Postnatal care" : "");
  const [historyOfPresentingComplaint, setHistoryOfPresentingComplaint] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [reviews, setReviews] = useState([emptyEntry("chest")]);
  const [examination, setExamination] = useState({ generalNotes: "", findings: [emptyEntry("CVS")] });
  // Set once the consultation itself is saved. From then on only the two sections above can still be saved.
  const [cid, setCid] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const { user } = useAppSelector((state) => state.auth);
  

  const [activeModal, setActiveModal] = useState(null);
    const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [sortedVitals, setSortedVitals] = useState([]);
  const [latest, setLatest] = useState(null);
    const [loading, setLoading] = useState(true);
  const [medicalRecords, setMedicalRecords] = useState({
    symptoms: [],
    surgical: [],
    family: [],
    social: [],
    allergic: [],
    diagnosis: [],
    medicalHistory: [],
    gynaecological: [],
    obstetrics: [],
  });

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
              forName
            };
          })
        : [],
      [sortedVitals, dependants, patient]
    );
  
    // Get the enriched latest vital
    const enrichedLatest = useMemo(() => enrichedVitals[0] || latest, [enrichedVitals, latest]);
  
  // ✅ Fix 1 — fetch dependants in its own separate useEffect (was nested before)
  useEffect(() => {
    let mounted = true;
    const fetchDependants = async () => {
      try {
        const res = await getAllDependantsForPatient(patientId);
        const raw =
          res?.data?.data?.dependants ??
          res?.data?.dependants ??
          res?.data ??
          [];
        // Normalize dependants to always have id and fullName
        const normalized = (Array.isArray(raw) ? raw : []).map(dep => ({
          ...dep,
          id: dep.id || dep._id,
          fullName: dep.fullName || `${dep.firstName || ""} ${dep.lastName || ""}`.trim(),
        }));
        if (mounted) setDependants(normalized);
      } catch (error) {
        console.error("Error fetching dependants:", error);
      }
    };
    if (patientId) fetchDependants();
    return () => { mounted = false; };
  }, [patientId]);

  useEffect(() => {
    let mounted = true;
    const fetchDependant = async () => {
      if (!incomingDependantId) return;
      try {
        const res = await getDependantById(incomingDependantId);
        const dep = res?.data?.data?.dependant || res?.data?.dependant || res?.data || null;
        if (mounted) setFullDependantRecord(dep);
      } catch (error) {
        if (mounted && incomingDependantSnapshot) {
          setFullDependantRecord(incomingDependantSnapshot);
        }
      }
    };
    fetchDependant();
    return () => { mounted = false; };
  }, [incomingDependantId, incomingDependantSnapshot]);

  // ✅ Fix 2 — inventory fetch in its own useEffect
  useEffect(() => {
    let mounted = true;
    const loadInventory = async () => {
      try {
        const res = await getInventories();
        const list = Array.isArray(res?.data) ? res.data : res?.data ?? [];
        if (mounted) setMedicalRecords(prev => ({ ...prev, allergic: list }));
      } catch (err) {
        console.error("InventoryStocks: fetch error", err);
      }
    };
    loadInventory();
    return () => { mounted = false; };
  }, []);

  // ✅ Fix 3 — medical records + patient in its own useEffect
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const records = await getAllComplaint();
        if (mounted && Array.isArray(records)) {
          setMedicalRecords(prev => ({
            ...prev,
            symptoms: records.filter(r => r.category === "symptoms"),
            surgical: records.filter(r => r.category === "surgical"),
            family: records.filter(r => r.category === "family"),
            social: records.filter(r => r.category === "social"),
            allergic: records.filter(r => r.category === "allergic"),
            diagnosis: records.filter(r => r.category === "diagnosis"),
            medicalHistory: records.filter(r => r.category === "medical_history"),
            gynaecological: records.filter(r => r.category === "gynaecological"),
            obstetrics: records.filter(r => r.category === "obstetric" || r.category === "obstetrics"),
          }));
        }
      } catch (err) {
        console.error("Failed to load medical records", err);
      }

      if (snapshot) {
        if (mounted) {
          setPatient(snapshot);
          setLoadingPatient(false);
        }
        return;
      }

      if (!patientId) return;

      try {
        setLoadingPatient(true);
        const res = await getPatientById(patientId);
        const data = res?.data ?? res;
        if (mounted) setPatient(data);
      } catch (err) {
        console.error("Failed to load patient", err);
      } finally {
        if (mounted) setLoadingPatient(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [patientId, snapshot]);

  const patientName = useMemo(() => (
    patient?.fullName || `${patient?.firstName || ""} ${patient?.lastName || ""}`.trim()
  ), [patient]);

  const summarySubject = useMemo(() => {
  if (!incomingDependantId) return patient;
  const dep = selectedDependant || fullDependantRecord || incomingDependantSnapshot || {};
  const guardian = patient || {};
  const dependantHmos = Array.isArray(guardian.hmos)
    ? guardian.hmos.filter((h) => h.dependantId === dep.id)
    : [];

  return {
    phone: guardian.phone,
    phoneNumber: guardian.phoneNumber,
    hospitalId: guardian.hospitalId,
    cardType: activeCardOf(dep, guardian),
    familyName: guardian.familyName,
    companyName: guardian.companyName,
    id: dep.id || incomingDependantId,
    firstName: dep.firstName,
    middleName: dep.middleName,
    lastName: dep.lastName,
    fullName: dep.fullName || `${dep.firstName || ''} ${dep.lastName || ''}`.trim(),
    gender: dep.gender,
    dob: dep.dob,
    relationshipType: dep.relationshipType,
    hmos: dependantHmos,
  };
}, [incomingDependantId, selectedDependant, fullDependantRecord, incomingDependantSnapshot, patient]);

const summarySubjectName = summarySubject?.fullName
  || `${summarySubject?.firstName || ''} ${summarySubject?.lastName || ''}`.trim()
  || patientName;

const isFemale = useMemo(() => {
  const s = summarySubject || patient;
  return String(s?.gender || s?.sex || '').toLowerCase() === 'female';
}, [summarySubject, patient]);

  useEffect(() => {
    let mounted = true;
    const loadVitals = async () => {
      if (!patientId) {
        if (mounted) setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const res = await getVitalsByPatient(patientId);
        const list = normalizeVitalsResponse(res);
        if (!mounted) return;

        const allVitals = Array.isArray(list) ? list : [];
       const filteredVitals = allVitals.filter((v) =>
          incomingDependantId ? v.dependantId === incomingDependantId : !v.dependantId
        );

        const sorted = [...filteredVitals].sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );

        setSortedVitals(sorted);
        setLatest(getLatestVital(sorted));
      } catch (err) {
        console.error("Failed to load vitals:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadVitals();
    return () => { mounted = false; };
  }, [patientId, incomingDependantId]);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const closeSidebar = () => setIsSidebarOpen(false);

  // Handlers
  const handleAddComplaint = (item) => setComplaints(prev => [...prev, item]);
  const handleAddMedical = (item) => setMedicalHistory(prev => [...prev, item]);
  const handleAddSurgical = (item) => setSurgicalHistory(prev => [...prev, item]);
  const handleAddFamily = (item) => setFamilyHistory(prev => [...prev, item]);
  const handleAddSocial = (item) => setSocialHistory(prev => [...prev, item]);
  const handleAddAllergic = (item) => setAllergicHistory(prev => [...prev, item]);

  const removeComplaint = (idx) => setComplaints(prev => prev.filter((_, i) => i !== idx));
  const removeMedical = (idx) => setMedicalHistory(prev => prev.filter((_, i) => i !== idx));
  const removeSurgical = (idx) => setSurgicalHistory(prev => prev.filter((_, i) => i !== idx));
  const removeFamily = (idx) => setFamilyHistory(prev => prev.filter((_, i) => i !== idx));
  const removeSocial = (idx) => setSocialHistory(prev => prev.filter((_, i) => i !== idx));
  const removeAllergic = (idx) => setAllergicHistory(prev => prev.filter((_, i) => i !== idx));
  const handleAddGynaecological = (item) => setGynaecologicalHistory(prev => [...prev, item]);
  const removeGynaecological = (idx) => setGynaecologicalHistory(prev => prev.filter((_, i) => i !== idx));
  const handleAddObstetrics = (item) => setObstetricsHistory(prev => [...prev, item]);
  const removeObstetrics = (idx) => setObstetricsHistory(prev => prev.filter((_, i) => i !== idx));

  const handleAttachmentsChange = async (e) => {
    const newFiles = Array.from(e.target.files || []);
    e.target.value = "";
    try {
      await fitConsultationFiles([...attachments, ...newFiles]);
      setAttachments(prev => [...prev, ...newFiles]);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const removeAttachment = (idx) => {
    setAttachments(prev => prev.filter((_, i) => i !== idx));
  };

  const [filesToAddAgain, setFilesToAddAgain] = useState([]);
  // Kept until everything is saved, so a logout in between continues with what is left
  // instead of an empty form that would create the consultation twice.
  const draft = useAutosave({
    draftKey: `consultation:new:${isPostnatalConsultation ? "postnatal:" : ""}${patientId}:${selectedDependantId || "self"}`,
    version: "new",
    value: {
      complaints, medicalHistory, surgicalHistory, familyHistory, socialHistory, allergicHistory,
      gynaecologicalHistory, obstetricsHistory, notes, visitReason, historyOfPresentingComplaint,
      fileNames: attachments.map((file) => file.name),
      reviews, examination, cid,
    },
    restore: (saved) => {
      setComplaints(saved.complaints);
      setMedicalHistory(saved.medicalHistory);
      setSurgicalHistory(saved.surgicalHistory);
      setFamilyHistory(saved.familyHistory);
      setSocialHistory(saved.socialHistory);
      setAllergicHistory(saved.allergicHistory);
      setGynaecologicalHistory(saved.gynaecologicalHistory);
      setObstetricsHistory(saved.obstetricsHistory);
      setNotes(saved.notes);
      setVisitReason(saved.visitReason);
      setHistoryOfPresentingComplaint(saved.historyOfPresentingComplaint);
      setFilesToAddAgain(saved.cid ? [] : saved.fileNames);
      setCid(saved.cid);
      // Work kept before these sections were part of this form does not have them.
      if (saved.reviews) setReviews(saved.reviews);
      if (saved.examination) setExamination(saved.examination);
    },
  });

  const openConsultation = (consultationId) => {
    draft.finish();
    navigate(`/dashboard/medical-director/medical-history/${patientId}/consultation/${consultationId}`, {
      state: {
        from: "incoming",
        patientSnapshot: patient,
        dependantId: selectedDependantId || null,
        dependantSnapshot: selectedDependant || null,
      },
    });
  };

  /** Saves Review of Systems and Examination, then opens the consultation. Stays here if one fails. */
  const finishConsultation = async (consultationId, { toastId, retrying }) => {
    const failed = await saveClinicalAssessment({
      api: assessmentAPI,
      consultationId,
      patientId,
      dependantId: selectedDependantId || null,
      reviews,
      examination,
      retrying,
    });
    if (failed.length > 0) {
      toast.error(`The consultation is saved, but ${failed.join(" and ")} could not be saved. Please try again.`, { id: toastId });
      return;
    }
    toast.success("Consultation saved successfully", { id: toastId });
    openConsultation(consultationId);
  };

  const onSave = async () => {
    const unfinished = [["Review of Systems", reviews], ["Examination", examination.findings]]
      .map(([title, entries]) => [title, tickedWithoutFindings(entries)])
      .find(([, entry]) => entry);
    if (unfinished) {
      toast.error(`${unfinished[0]}: write the findings for ${unfinished[1].system}, or untick Normal`);
      return;
    }
    if (!cid) {
      setIsConfirmOpen(true);
      return;
    }
    setSaving(true);
    try {
      await finishConsultation(cid, { toastId: toast.loading("Saving..."), retrying: true });
    } finally {
      setSaving(false);
    }
  };

  // ✅ Fix 4 — handleConfirmSave is now clean with dependantId included
const handleConfirmSave = async () => {
  setIsConfirmOpen(false);
  if (!patientId) return;
  if (isPostnatalConsultation && !antenatalRecordId) {
    toast.error("An active antenatal record is required for a postnatal consultation");
    return;
  }

    const payload = {
      patientId,
      doctorId: user?.id || user?._id,
      doctorName: user?.fullName || `${user?.firstName || ""} ${user?.lastName || ""}`.trim(),
      ...(isPostnatalConsultation && {
        consultationType: "postnatal",
        antenatalRecordId,
      }),
      ...(selectedDependantId && { dependantId: selectedDependantId }),
      ...(selectedDependantId && selectedDependant && { dependant: selectedDependant }),
      visitReason,
      complaintHistory: historyOfPresentingComplaint,
      diagnosis: "Pending Diagnosis",
      notes,
      attachments,
      complaint: complaints.map(c => {
        let days = c.value || parseInt(c.duration) || 1;
        const unit = c.unit;
        if (unit === "Week(s)") days *= 7;
        else if (unit === "Month(s)") days *= 30;
        else if (unit === "Year(s)") days *= 365;
        return { symptom: c.name, durationInDays: days };
      }),
      surgicalHistory: surgicalHistory.map(s => ({
        procedureName: s,
        dateOfSurgery: todayText(),
      })),
      familyHistory: familyHistory.map(f => ({
        relation: f.title,
      })),
      medicalHistory: medicalHistory.map(m => ({
        title: m,
        value: 1,
      })),
      gynaecologicalHistory: isFemale ? gynaecologicalHistory.map(g => ({
        title: g,
        value: 1,
      })) : [],
      obstetricsHistory: isFemale ? obstetricsHistory.map(o => ({
        title: o,
        value: 1,
      })) : [],
      obstetricHistory: isFemale ? obstetricsHistory.map(o => ({
        title: o,
        value: 1,
      })) : [],
      allergicHistory: allergicHistory.map(a => ({ allergen: a })),
      socialHistory: socialHistory.map(s => ({
        habit: s,
        frequencyPerDay: "1",
      })),
    };


  const toastId = toast.loading("Saving consultation...");
  
  try {
    const res = await createConsultation(payload);
    const data = res?.data ?? res;
    const newConsultationId = data.id || data._id;
    setCid(newConsultationId);
    await finishConsultation(newConsultationId, { toastId, retrying: false });
  } catch (err) {
    const errorMsg = err?.response?.data?.message || "Failed to save consultation";
    toast.error(errorMsg, { id: toastId });
  } finally {
    setSaving(false);
  }
};
  return (
    <div className="flex h-screen">
        {loading && <KolakLoader fullscreen />}
        {isSidebarOpen && (
          <div className="fixed inset-0 z-40 bg-opacity-50 lg:hidden" onClick={closeSidebar} />
        )}

        <div
          className={`
          fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0
          ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}
        `}
        >
        <Sidebar />
      </div>

      <div className="flex overflow-y-auto overflow-x-hidden flex-col flex-1 bg-base-300/20">
        <Header onToggleSidebar={toggleSidebar} />

         <div className="flex overflow-y-auto flex-col p-2 py-1 h-full sm:p-6 sm:py-4">


          {/* Header Section */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3 w-full justify-between">
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-semibold text-base-content">
                  {isPostnatalConsultation ? "Add Post Natal Consultation" : "Add New Consultation"}
                </h1>
                <div className="flex items-center gap-1 flex-col">
                 <p className="text-sm text-base-content/70">{summarySubjectName || ""}</p>
                  <p className="text-sm text-base-content/70">{summarySubject?.hospitalId || patient?.hospitalId || patientId || "—"}</p>
               </div>
              </div>
              <IoIosCloseCircleOutline
                className="text-error text-3xl cursor-pointer"
                onClick={() => navigate(`/dashboard/medical-director/medical-history/${patientId}`, {
                  state: {
                    from: fromIncoming ? "incoming" : "patients",
                    patientSnapshot: patient,
                    dependantId: incomingDependantId,
                    dependantSnapshot: selectedDependant || fullDependantRecord || incomingDependantSnapshot,
                  },
                })}
              />
            </div>
          </div>

          

          <CurrentVitalsCard patient={summarySubject} latest={enrichedLatest} loading={loading} onRecordOpen={() => setIsRecordOpen(true)} buttonHidden={true} />
 
          <DraftNotice
            draft={draft}
            note={filesToAddAgain.length > 0 ? `Add these files again: ${filesToAddAgain.join(", ")}.` : ""}
          />

          {/* Once the consultation is saved, changes here would not be saved any more */}
          <fieldset disabled={Boolean(cid)} className="contents">
          {/* Visit Reason */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-4">
              <h3 className="card-title text-lg font-semibold text-base-content mb-2">Visit Reason</h3>
              <textarea
                className="textarea textarea-bordered w-full text-base min-h-[150px] focus:outline-none focus:border-primary resize-y rounded-md"
                placeholder="e.g. for wellness"
                value={visitReason}
                onChange={(e) => setVisitReason(e.target.value)}
              />
            </div>
          </div>

          {/* Complaint Section */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center border-b border-base-200">
                <h3 className="card-title text-lg font-semibold text-base-content">Complaint</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal("complaint")}
                >
                  <span className="text-lg">+</span> Add Complaint
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="table w-full">
                  <thead>
                    <tr className="border-b border-base-200">
                      {/* ✅ Fix 5 — no code inside <th>, just labels */}
                      <th className="font-medium text-base-content/70 py-4 pl-6">Complaint Name</th>
                      <th className="font-medium text-base-content/70 py-4">Duration</th>
                      <th className="w-16"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {complaints.length > 0 ? (
                      complaints.map((item, idx) => (
                        <tr key={idx} className="border-b border-base-200 last:border-0 hover:bg-base-200/50">
                          <td className="py-4 pl-6 font-medium text-base-content">{item.name}</td>
                          <td className="py-4 text-base-content/80">{item.duration} {item.unit}</td>
                          <td className="py-4 pr-6 text-right">
                            <button onClick={() => removeComplaint(idx)} className="btn btn-ghost btn-xs text-error">
                              <span className="text-lg font-bold">−</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="3" className="text-center py-8 text-base-content/40">No complaints recorded</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* History of Presenting Complaint */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-4">
              <h3 className="card-title text-lg font-semibold text-base-content mb-2">History of Presenting Complaint</h3>
              <textarea
                className="textarea textarea-bordered w-full text-base min-h-[120px] focus:outline-none focus:border-primary resize-y rounded-md"
                placeholder="Describe the history of presenting complaint..."
                value={historyOfPresentingComplaint}
                onChange={(e) => setHistoryOfPresentingComplaint(e.target.value)}
              />
            </div>
          </div>

          {/* Medical History */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center mb-2">
                <h3 className="card-title text-lg font-semibold text-base-content">Medical History</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal("medical")}
                >
                  <span className="text-lg">+</span> Add Medical History
                </button>
              </div>
              <div className="px-6 pb-6 flex flex-wrap gap-3">
                {medicalHistory.map((item, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm text-base-content shadow-sm">
                    <span className="font-medium">{item}</span>
                    <button onClick={() => removeMedical(idx)} className="text-error ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                      <IoCloseCircleOutline className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {medicalHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No medical history recorded</span>}
              </div>
            </div>
          </div>

          {/* Surgical History */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center mb-2">
                <h3 className="card-title text-lg font-semibold text-base-content">Surgical History</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal("surgical")}
                >
                  <span className="text-lg">+</span> Add Surgical History
                </button>
              </div>
              <div className="px-6 pb-6 flex flex-wrap gap-3">
                {surgicalHistory.map((item, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm text-base-content shadow-sm">
                    <span className="font-medium">{item}</span>
                    <button onClick={() => removeSurgical(idx)} className="text-error ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                      <IoCloseCircleOutline className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {surgicalHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No surgical history recorded</span>}
              </div>
            </div>
          </div>

          {/* Family History */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center border-b border-base-200">
                <h3 className="card-title text-lg font-semibold text-base-content">Family History</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal("family")}
                >
                  <span className="text-lg">+</span> Add Family History
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="table w-full">
                  <thead>
                    <tr className="border-b border-base-200">
                      <th className="font-medium text-base-content/70 py-4 pl-6">Title</th>
                      <th className="w-16"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {familyHistory.length > 0 ? (
                      familyHistory.map((item, idx) => (
                        <tr key={idx} className="border-b border-base-200 last:border-0 hover:bg-base-200/50">
                          <td className="py-4 pl-6 font-medium text-base-content">{item.title}</td>
                          <td className="py-4 pr-6 text-right">
                            <button onClick={() => removeFamily(idx)} className="btn btn-ghost btn-xs text-error">
                              <span className="text-lg font-bold">−</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="3" className="text-center py-8 text-base-content/40">No family history recorded</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Social History */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center mb-2">
                <h3 className="card-title text-lg font-semibold text-base-content">Social History</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal("social")}
                >
                  <span className="text-lg">+</span> Add Social History
                </button>
              </div>
              <div className="px-6 pb-6 flex flex-wrap gap-3">
                {socialHistory.map((item, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm shadow-sm">
                    <span className="font-medium">{item}</span>
                    <button onClick={() => removeSocial(idx)} className="text-error ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                      <IoCloseCircleOutline className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {socialHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No social history recorded</span>}
              </div>
            </div>
          </div>

          {/* Allergic History */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center mb-2">
                <h3 className="card-title text-lg font-semibold text-base-content">Past Allergy History</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal("allergic")}
                >
                  <span className="text-lg">+</span> Add Allergy History
                </button>
              </div>
              <div className="px-6 pb-6 flex flex-wrap gap-3">
                {allergicHistory.map((item, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm shadow-sm">
                    <span className="font-medium">{item}</span>
                    <button onClick={() => removeAllergic(idx)} className="text-error ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                      <IoCloseCircleOutline className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {allergicHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No allergic history recorded</span>}
              </div>
            </div>
          </div>

          {/* Gynaecological History (Female Only) */}
          {isFemale && (
            <div className="card bg-base-100 shadow-sm">
              <div className="card-body p-0">
                <div className="p-4 flex justify-between items-center mb-2">
                  <h3 className="card-title text-lg font-semibold text-base-content">Gynaecological History</h3>
                  <button
                    className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                    onClick={() => setActiveModal("gynaecological")}
                  >
                    <span className="text-lg">+</span> Add Gynaecological History
                  </button>
                </div>
                <div className="px-6 pb-6 flex flex-wrap gap-3">
                  {gynaecologicalHistory.map((item, idx) => (
                    <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm shadow-sm">
                      <span className="font-medium">{item}</span>
                      <button onClick={() => removeGynaecological(idx)} className="text-error ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                        <IoCloseCircleOutline className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {gynaecologicalHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No gynaecological history recorded</span>}
                </div>
              </div>
            </div>
          )}

          {/* Obstetrics History (Female Only) */}
          {isFemale && (
            <div className="card bg-base-100 shadow-sm">
              <div className="card-body p-0">
                <div className="p-4 flex justify-between items-center mb-2">
                  <h3 className="card-title text-lg font-semibold text-base-content">Obstetrics History</h3>
                  <button
                    className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                    onClick={() => setActiveModal("obstetrics")}
                  >
                    <span className="text-lg">+</span> Add Obstetrics History
                  </button>
                </div>
                <div className="px-6 pb-6 flex flex-wrap gap-3">
                  {obstetricsHistory.map((item, idx) => (
                    <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm shadow-sm">
                      <span className="font-medium">{item}</span>
                      <button onClick={() => removeObstetrics(idx)} className="text-error ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                        <IoCloseCircleOutline className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {obstetricsHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No obstetrics history recorded</span>}
                </div>
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-4">
              <h3 className="card-title text-lg font-semibold text-base-content mb-3">Notes</h3>
              <textarea
                className="textarea textarea-bordered w-full text-base min-h-[150px] focus:outline-none focus:border-primary resize-y rounded-md"
                placeholder="Enter Additional Notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          </fieldset>

          <ClinicalAssessmentFields
            reviews={reviews}
            onReviewsChange={setReviews}
            examination={examination}
            onExaminationChange={setExamination}
            disabled={saving}
          />

          {/* Attachments */}
          <fieldset disabled={Boolean(cid)} className="contents">
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-4">
              <h3 className="card-title text-lg font-semibold text-base-content mb-3">
                Attachments <span className="text-sm font-normal text-base-content/60">(optional)</span>
              </h3>
              <input
                type="file"
                multiple
                onChange={handleAttachmentsChange}
                className="file-input file-input-bordered w-full"
              />
              <p className="mt-2 text-sm text-base-content/60">
                Any type of file, such as a picture, PDF or Word document. Up to 5 files. Large pictures are made smaller for you.
              </p>
              {attachments.length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="text-sm font-medium text-base-content">Selected Files:</p>
                  <ul className="space-y-2">
                    {attachments.map((file, i) => (
                      <li key={i} className="flex items-center justify-between p-2 bg-base-200/50 rounded-lg">
                        <span className="text-sm text-base-content truncate">{file.name}</span>
                        <button type="button" onClick={() => removeAttachment(i)} className="btn btn-ghost btn-xs text-error">
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          </fieldset>

          {cid && !saving && (
            <div role="alert" className="alert alert-warning">
              The consultation is already saved. Save what is left in Review of Systems and Examination, or open the consultation.
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-center gap-4 pt-4 pb-12">
            <button
              className={`btn btn-primary text-white px-12 h-12 text-lg font-normal normal-case rounded-md ${saving ? "loading" : ""}`}
              onClick={onSave}
              disabled={saving}
            >
              {cid ? "Save what is left" : "Save Now"}
            </button>
            {cid && (
              <button
                className="btn btn-outline border-base-300 text-base-content px-12 h-12 text-lg font-normal normal-case rounded-md"
                onClick={() => openConsultation(cid)}
                disabled={saving}
              >
                Open Consultation
              </button>
            )}
          </div>
        </div>
 

      {/* Modals */}
      <AddComplaintModal isOpen={activeModal === "complaint"} onClose={() => setActiveModal(null)} onAdd={handleAddComplaint} data={medicalRecords.symptoms} />
      <AddFamilyHistoryModal isOpen={activeModal === "family"} onClose={() => setActiveModal(null)} onAdd={handleAddFamily} data={medicalRecords.family} />
      <AddHistoryModal isOpen={activeModal === "medical"} onClose={() => setActiveModal(null)} onAdd={handleAddMedical} type="Medical History" data={medicalRecords.medicalHistory} />
      <AddHistoryModal isOpen={activeModal === "surgical"} onClose={() => setActiveModal(null)} onAdd={handleAddSurgical} type="Surgical" data={medicalRecords.surgical} />
      <AddHistoryModal isOpen={activeModal === "social"} onClose={() => setActiveModal(null)} onAdd={handleAddSocial} type="Social" data={medicalRecords.social} />
      <AddHistoryModal isOpen={activeModal === "allergic"} onClose={() => setActiveModal(null)} onAdd={handleAddAllergic} type="Allergic" data={medicalRecords.allergic} />
      <AddHistoryModal isOpen={activeModal === "gynaecological"} onClose={() => setActiveModal(null)} onAdd={handleAddGynaecological} type="Gynaecological" data={medicalRecords.gynaecological} />
      <AddHistoryModal isOpen={activeModal === "obstetrics"} onClose={() => setActiveModal(null)} onAdd={handleAddObstetrics} type="Obstetrics" data={medicalRecords.obstetrics} />

      <ConfirmationModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleConfirmSave}
        title="Save Consultation"
        message={`Are you sure you want to save this ${isPostnatalConsultation ? "postnatal " : ""}consultation? This action cannot be undone.`}
        confirmText={isPostnatalConsultation ? "Save Post Natal Consultation" : "Save Consultation"}
        cancelText="Cancel"
      />
         </div>

      </div>
  );
};

export default AddDiagnosis;
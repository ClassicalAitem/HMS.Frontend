import { todayText } from '@/utils/serverClock';
import React, { useEffect, useMemo, useState } from "react";
import { useAutosave } from "@/hooks/useAutosave";
import DraftNotice from "@/components/common/DraftNotice";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Header } from "@/components/common";
import Sidebar from "@/components/medical-director/dashboard/Sidebar";
import PatientHeaderActions from "@/components/doctor/patient/PatientHeaderActions";
import { getPatientById } from "@/services/api/patientsAPI";
import { getAllComplaint } from "@/services/api/medicalRecordAPI";
import { getConsultationById, updateConsultation } from "@/services/api/consultationAPI";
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

const EditConsultation = () => {
  const { patientId, consultationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const fromIncoming = location?.state?.from === "incoming";
  const snapshot = location?.state?.patientSnapshot;

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loadingPatient, setLoadingPatient] = useState(!!patientId && !snapshot);
  const [loadingConsultation, setLoadingConsultation] = useState(!!consultationId);
  const [patient, setPatient] = useState(snapshot || null);
  const [saving, setSaving] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // Form State
  const [complaints, setComplaints] = useState([]);
  const [medicalHistory, setMedicalHistory] = useState([]);
  const [surgicalHistory, setSurgicalHistory] = useState([]);
  const [familyHistory, setFamilyHistory] = useState([]);
  const [socialHistory, setSocialHistory] = useState([]);
  const [allergyHistory, setAllergyHistory] = useState([]);
  const [gynaecologicalHistory, setGynaecologicalHistory] = useState([]);
  const [obstetricsHistory, setObstetricsHistory] = useState([]);
  const [consultationData, setConsultationData] = useState(null);
  const [notes, setNotes] = useState("");
  const [visitReason, setVisitReason] = useState("");
  const [historyOfPresentingComplaint, setHistoryOfPresentingComplaint] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [cid, setCid] = useState(null);
  const [items, setItems] = useState([]);

  // Modals State
  const [activeModal, setActiveModal] = useState(null); // 'complaint', 'medical', 'surgical', 'family', 'social', 'allergy'
  const [medicalRecords, setMedicalRecords] = useState({
    symptoms: [],
    surgical: [],
    family: [],
    social: [],
    allergic: [],
    gynaecological: [],
    obstetrics: [],
  });

  // load inventory allergic options
  useEffect(() => {
      let mounted = true;
      const load = async () => {
      try {
        const res = await getInventories();
        const list = Array.isArray(res?.data) ? res.data : (res?.data ?? [])
        if (mounted) setMedicalRecords(prev => ({...prev, allergic: list}));
      } catch (err) {
        console.error('InventoryStocks: fetch error', err)
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  // load patient and medical-record templates
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        // Fetch Medical Records categories
        try {
          const records = await getAllComplaint();
          if (mounted && Array.isArray(records)) {
            const categorized = {
              symptoms: records.filter(r => r.category === 'symptoms'),
              surgical: records.filter(r => r.category === 'surgical'),
              family: records.filter(r => r.category === 'family'),
              social: records.filter(r => r.category === 'social'),
              allergic: records.filter(r => r.category === 'allergic'),
              diagnosis: records.filter(r => r.category === 'diagnosis'),
              gynaecological: records.filter(r => r.category === 'gynaecological'),
              obstetrics: records.filter(r => r.category === 'obstetric' || r.category === 'obstetrics'),
            };
            setMedicalRecords(categorized);
          }
        } catch (err) {
          console.error("Failed to load medical records", err);
        }

        // patient details
        if (snapshot) {
          setPatient(snapshot);
          setLoadingPatient(false);
        } else if (patientId) {
          setLoadingPatient(true);
          const res = await getPatientById(patientId);
          const data = res?.data ?? res;
          if (mounted) setPatient(data);
        }
      } finally {
        if (mounted) setLoadingPatient(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [patientId, snapshot]);

  // load existing consultation values when editing
  useEffect(() => {
    if (!consultationId) return;
    let mounted = true;
    const loadConsult = async () => {
      try {
        setLoadingConsultation(true);
        const res = await getConsultationById(consultationId);
        const data = res?.data ?? res;
        if (mounted && data) {
          setConsultationData(data);
          setNotes(data.notes || "");
          setVisitReason(data.visitReason || "");
          setHistoryOfPresentingComplaint(data.complaintHistory || "");
          setDiagnosis(data.diagnosis || "");

          // map arrays back to form state shapes
          setComplaints((data.complaint || []).map(c => ({
            name: c.symptom,
            duration: (c.durationInDays || 0).toString(),
            unit: "Day(s)"
          })));
          setSurgicalHistory((data.surgicalHistory || []).map(s => s.procedureName));
          setFamilyHistory((data.familyHistory || []).map(f => ({ title: f.relation, value: f.condition })));
          setMedicalHistory((data.medicalHistory || []).map(m => m.title));
          setGynaecologicalHistory((data.gynaecologicalHistory || []).map(g => g.title || g));
          const obs = data.obstetricHistory || data.obstetricsHistory || [];
          setObstetricsHistory(obs.map(o => o.title || o));
          setAllergyHistory((data.allergicHistory || []).map(a => a.allergen));
          setSocialHistory((data.socialHistory || []).map(s => s.title));
        }
      } catch (err) {
        console.error('Failed to load consultation for editing', err);
      } finally {
        if (mounted) setLoadingConsultation(false);
      }
    };

    loadConsult();
    return () => { mounted = false; };
  }, [consultationId]);

  const patientName = useMemo(() => (
    patient?.fullName || `${patient?.firstName || ""} ${patient?.lastName || ""}`.trim()
  ), [patient]);

  const isFemale = useMemo(() => {
    const depGender = consultationData?.dependant?.gender;
    const patGender = consultationData?.patient?.gender || patient?.gender || patient?.sex;
    return String(depGender || patGender || '').toLowerCase() === 'female';
  }, [consultationData, patient]);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const closeSidebar = () => setIsSidebarOpen(false);

  // Handlers
  const handleAddComplaint = (item) => setComplaints([...complaints, item]);
  const handleAddMedical = (item) => setMedicalHistory([...medicalHistory, item]);
  const handleAddSurgical = (item) => setSurgicalHistory([...surgicalHistory, item]);
  const handleAddFamily = (item) => setFamilyHistory([...familyHistory, item]);
  const handleAddSocial = (item) => setSocialHistory([...socialHistory, item]);
  const handleAddAllergy = (item) => setAllergyHistory([...allergyHistory, item]);
  const handleAddGynaecological = (item) => setGynaecologicalHistory([...gynaecologicalHistory, item]);
  const handleAddObstetrics = (item) => setObstetricsHistory([...obstetricsHistory, item]);

  const removeComplaint = (idx) => setComplaints(complaints.filter((_, i) => i !== idx));
  const removeMedical = (idx) => setMedicalHistory(medicalHistory.filter((_, i) => i !== idx));
  const removeSurgical = (idx) => setSurgicalHistory(surgicalHistory.filter((_, i) => i !== idx));
  const removeFamily = (idx) => setFamilyHistory(familyHistory.filter((_, i) => i !== idx));
  const removeSocial = (idx) => setSocialHistory(socialHistory.filter((_, i) => i !== idx));
  const removeAllergy = (idx) => setAllergyHistory(allergyHistory.filter((_, i) => i !== idx));
  const removeGynaecological = (idx) => setGynaecologicalHistory(gynaecologicalHistory.filter((_, i) => i !== idx));
  const removeObstetrics = (idx) => setObstetricsHistory(obstetricsHistory.filter((_, i) => i !== idx));

  const [attachments, setAttachments] = useState([]);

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
    setAttachments(attachments.filter((_, i) => i !== idx));
  };

  const [filesToAddAgain, setFilesToAddAgain] = useState([]);
  const draft = useAutosave({
    draftKey: `consultation:edit:${consultationId}`,
    ready: !loadingConsultation && Boolean(consultationData),
    value: {
      complaints, medicalHistory, surgicalHistory, familyHistory, socialHistory, allergyHistory,
      gynaecologicalHistory, obstetricsHistory, notes, visitReason, historyOfPresentingComplaint, diagnosis,
      fileNames: attachments.map((file) => file.name),
    },
    restore: (saved) => {
      setComplaints(saved.complaints);
      setMedicalHistory(saved.medicalHistory);
      setSurgicalHistory(saved.surgicalHistory);
      setFamilyHistory(saved.familyHistory);
      setSocialHistory(saved.socialHistory);
      setAllergyHistory(saved.allergyHistory);
      setGynaecologicalHistory(saved.gynaecologicalHistory);
      setObstetricsHistory(saved.obstetricsHistory);
      setNotes(saved.notes);
      setVisitReason(saved.visitReason);
      setHistoryOfPresentingComplaint(saved.historyOfPresentingComplaint);
      setDiagnosis(saved.diagnosis);
      setFilesToAddAgain(saved.fileNames);
    },
  });

  const onSave = async () => {
    setIsConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    setIsConfirmOpen(false);
    if (!patientId || !consultationId) return;

    // construct payload same as create but patch instead
    const payload = {
      patientId,
      visitReason: visitReason,
      complaintHistory: historyOfPresentingComplaint || "",
      diagnosis: diagnosis || "",
      notes: notes,
      complaint: complaints.map(c => {
        let days = c.value || parseInt(c.duration) || 1;
        const unit = c.unit;
        if (unit === "Week(s)") days *= 7;
        else if (unit === "Month(s)") days *= 30;
        else if (unit === "Year(s)") days *= 365;
        return {
          symptom: c.name,
          durationInDays: days
        };
      }),
      surgicalHistory: surgicalHistory.map(s => ({
        procedureName: s,
        dateOfSurgery: todayText()
      })),
      familyHistory: familyHistory.map(f => ({
        relation: f.title,
        condition: f.value,
        value: "1"
      })),
      medicalHistory: medicalHistory.map(m => ({
        title: m,
        value: "1"
      })),
      gynaecologicalHistory: isFemale ? gynaecologicalHistory.map(g => ({
        title: g,
        value: "1"
      })) : [],
      obstetricHistory: isFemale ? obstetricsHistory.map(o => ({
        title: o,
        value: "1"
      })) : [],
      obstetricsHistory: isFemale ? obstetricsHistory.map(o => ({
        title: o,
        value: "1"
      })) : [],
      allergicHistory: allergyHistory.map(a => ({
        allergen: a,
      })),
      socialHistory: (socialHistory || []).map(s => ({
        title: s,
        value: "1"
      })),
      attachments: attachments,
    };

    setSaving(true);
    toast.promise(
      updateConsultation(consultationId, payload),
      {
        loading: 'Updating consultation...',
        success: (res) => {
          draft.finish();
          toast.success('Consultation updated successfully');
          // after update go back to medical history
          navigate(`/dashboard/medical-director/medical-history/${patientId}`, {
            replace: true,
            state: { from: fromIncoming ? "incoming" : "patients", patientSnapshot: patient,
              dependantId: consultationData?.dependantId || location?.state?.dependantId || null,
              dependantSnapshot: consultationData?.dependant || location?.state?.dependantSnapshot || null }
          });
          return 'Updated';
        },
        error: (err) => {
          console.error('Consultation update error', err);
          return err?.response?.data?.message || 'Failed to update consultation';
        }
      }
    ).finally(() => setSaving(false));
  };

  const title = consultationId ? 'Edit Consultation' : 'Add New Consultation';

  return (
    <div className="flex h-screen bg-base-200/50">
      {isSidebarOpen && (
        <div className="fixed inset-0 z-40 bg-opacity-50 lg:hidden" onClick={closeSidebar} />
      )}

      <div className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <Sidebar />
      </div>

      <div className="flex overflow-hidden flex-col flex-1">
        <Header onToggleSidebar={toggleSidebar} />

        <div className="flex overflow-y-auto flex-col p-4 sm:p-6 space-y-6">
          {/* Header Section */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3 w-full justify-between">
              <div className="flex items-center gap-3">
                <div>
                  <h1 className="text-2xl font-semibold text-base-content">{title}</h1>
                </div>

                <div className="flex items-center gap-1 flex-col">
                  <p className="text-sm text-base-content/70">
                    {patient ? `${patientName || "Unknown"}` : ""}
                  </p>
                  <p className="text-sm text-base-content/70">
                    {patient ? `${patient?.hospitalId || patientId || "—"}` : ""}
                  </p>
                </div>
              </div>

              <div>
                <IoIosCloseCircleOutline 
                  className="btn btn-ghost text-error btn-md btn-circle" 
                  onClick={() => navigate(-1)} />
              </div>
            </div>
          </div>

          <DraftNotice
            draft={draft}
            note={filesToAddAgain.length > 0 ? `Add these files again: ${filesToAddAgain.join(", ")}.` : ""}
          />

          {/* Visit Reason & Diagnosis Section */}
          <div className="grid grid-cols-1 gap-4">
            <div className="card bg-base-100 shadow-sm">
              <div className="card-body p-4">
                <h3 className="card-title text-lg font-semibold text-base-content mb-2">Visit Reason</h3>
                <textarea
                  className="textarea textarea-bordered w-full text-base min-h-[150px] focus:outline-none focus:border-primary resize-y rounded-md bg-base-100 text-base-content"
                  placeholder="e.g. for wellness"
                  value={visitReason}
                  onChange={(e) => setVisitReason(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Complaint Section */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center border-b border-base-200">
                <h3 className="card-title text-lg font-semibold text-base-content">Complaint</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal('complaint')}
                >
                  <span className="text-lg">+</span> Add Complaint
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="table w-full">
                  <thead>
                    <tr className="border-b border-base-200">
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
                          <td className="py-4 text-base-content/80">{item.duration}</td>
                          <td className="py-4 pr-6 text-right">
                            <button onClick={() => removeComplaint(idx)} className="btn btn-ghost btn-xs text-error hover:bg-error/10">
                              <span className="text-lg font-bold">−</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="3" className="text-center py-8 text-base-content/40">No complaints added</td>
                      </tr>
                    )}
                  </tbody>
                </table>
                 <div className="card-body p-4">
                <h3 className="card-title text-lg font-semibold text-base-content mb-2">History of Presenting Complaints</h3>
                <textarea
                  className="textarea textarea-bordered w-full text-base min-h-[150px] focus:outline-none focus:border-primary resize-y rounded-md bg-base-100 text-base-content"
                  placeholder="history of presenting complaints"
                  value={historyOfPresentingComplaint}
                  onChange={(e) => setHistoryOfPresentingComplaint(e.target.value)}
                />
              </div>
              </div>
            </div>
          </div>

          {/* Past Medical History */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center mb-2">
                <h3 className="card-title text-lg font-semibold text-base-content">Past Medical History</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal('medical')}
                >
                  <span className="text-lg">+</span> Add Medical History
                </button>
              </div>
              <div className="px-6 pb-6 flex flex-wrap gap-3">
                {medicalHistory.map((item, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm text-base-content shadow-sm hover:border-base-content/30 transition-colors">
                    <span className="font-medium">{item}</span>
                    <button onClick={() => removeMedical(idx)} className="text-error hover:text-red-700 ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                      <IoCloseCircleOutline className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {medicalHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No medical history recorded</span>}
              </div>
            </div>
          </div>

          {/* Past Surgical History */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center mb-2">
                <h3 className="card-title text-lg font-semibold text-base-content">Past Surgical History</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal('surgical')}
                >
                  <span className="text-lg">+</span> Add Surgical History
                </button>
              </div>
              <div className="px-6 pb-6 flex flex-wrap gap-3">
                {surgicalHistory.map((item, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm text-base-content shadow-sm hover:border-base-content/30 transition-colors">
                    <span className="font-medium">{item}</span>
                    <button onClick={() => removeSurgical(idx)} className="text-error hover:text-red-700 ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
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
                  onClick={() => setActiveModal('family')}
                >
                  <span className="text-lg">+</span> Add Family History
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="table w-full">
                  <thead>
                    <tr className="border-b border-base-200">
                      <th className="font-medium text-base-content/70 py-4 pl-6 w-1/2">Title</th>
                      <th className="font-medium text-base-content/70 py-4 w-1/2">Value</th>
                      <th className="w-16"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {familyHistory.length > 0 ? (
                      familyHistory.map((item, idx) => (
                        <tr key={idx} className="border-b border-base-200 last:border-0 hover:bg-base-200/50">
                          <td className="py-4 pl-6 font-medium text-base-content">{item.title}</td>
                          <td className="py-4 text-base-content/80">{item.value}</td>
                          <td className="py-4 pr-6 text-right">
                            <button onClick={() => removeFamily(idx)} className="btn btn-ghost btn-xs text-error hover:bg-error/10">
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
                  onClick={() => setActiveModal('social')}
                >
                  <span className="text-lg">+</span> Add Social History
                </button>
              </div>
              <div className="px-6 pb-6 flex flex-wrap gap-3">
                {socialHistory.map((item, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm text-base-content shadow-sm hover:border-base-content/30 transition-colors">
                    <span className="font-medium">{item}</span>
                    <button onClick={() => removeSocial(idx)} className="text-error hover:text-red-700 ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                      <IoCloseCircleOutline className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {socialHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No social history recorded</span>}
              </div>
            </div>
          </div>

          {/* Past Allergy History */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-0">
              <div className="p-4 flex justify-between items-center mb-2">
                <h3 className="card-title text-lg font-semibold text-base-content">Past Allergy History</h3>
                <button
                  className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                  onClick={() => setActiveModal('allergy')}
                >
                  <span className="text-lg">+</span> Add Allergy History
                </button>
              </div>
              <div className="px-6 pb-6 flex flex-wrap gap-3">
                {allergyHistory.map((item, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm text-base-content shadow-sm hover:border-base-content/30 transition-colors">
                    <span className="font-medium">{item}</span>
                    <button onClick={() => removeAllergy(idx)} className="text-error hover:text-red-700 ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                      <IoCloseCircleOutline className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {allergyHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No allergy history recorded</span>}
              </div>
            </div>
          </div>

          {/* Gynaecological History */}
          {isFemale && (
            <div className="card bg-base-100 shadow-sm">
              <div className="card-body p-0">
                <div className="p-4 flex justify-between items-center mb-2">
                  <h3 className="card-title text-lg font-semibold text-base-content">Gynaecological History</h3>
                  <button
                    className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                    onClick={() => setActiveModal('gynaecological')}
                  >
                    <span className="text-lg">+</span> Add Gynaecological History
                  </button>
                </div>
                <div className="px-6 pb-6 flex flex-wrap gap-3">
                  {gynaecologicalHistory.map((item, idx) => (
                    <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm text-base-content shadow-sm hover:border-base-content/30 transition-colors">
                      <span className="font-medium">{item}</span>
                      <button onClick={() => removeGynaecological(idx)} className="text-error hover:text-red-700 ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
                        <IoCloseCircleOutline className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {gynaecologicalHistory.length === 0 && <span className="text-sm text-base-content/40 italic">No gynaecological history recorded</span>}
                </div>
              </div>
            </div>
          )}

          {/* Obstetrics History */}
          {isFemale && (
            <div className="card bg-base-100 shadow-sm">
              <div className="card-body p-0">
                <div className="p-4 flex justify-between items-center mb-2">
                  <h3 className="card-title text-lg font-semibold text-base-content">Obstetrics History</h3>
                  <button
                    className="btn btn-sm btn-primary text-white border-none gap-2 font-normal normal-case"
                    onClick={() => setActiveModal('obstetrics')}
                  >
                    <span className="text-lg">+</span> Add Obstetrics History
                  </button>
                </div>
                <div className="px-6 pb-6 flex flex-wrap gap-3">
                  {obstetricsHistory.map((item, idx) => (
                    <div key={idx} className="inline-flex items-center gap-2 px-4 py-2 bg-base-100 border border-base-300 rounded-full text-sm text-base-content shadow-sm hover:border-base-content/30 transition-colors">
                      <span className="font-medium">{item}</span>
                      <button onClick={() => removeObstetrics(idx)} className="text-error hover:text-red-700 ml-1 flex items-center justify-center bg-red-50 rounded-full w-5 h-5">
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
                className="textarea textarea-bordered w-full text-base min-h-[150px] focus:outline-none focus:border-primary resize-y rounded-md bg-base-100 text-base-content"
                placeholder="Enter Additional Notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>


          {/* File Attachments */}
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-4">
              <h3 className="card-title text-lg font-semibold text-base-content mb-3">Attachments <span className="text-sm font-normal text-base-content/60">(optional)</span></h3>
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
                        <button
                          type="button"
                          onClick={() => removeAttachment(i)}
                          className="btn btn-ghost btn-xs text-error"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>


          {/* Action Buttons */}
          <div className="flex justify-center gap-4 pt-4 pb-12">
            <button
              className={`btn btn-primary text-white px-12 h-12 text-lg font-normal normal-case rounded-md ${saving ? "loading" : ""}`}
              onClick={onSave}
              disabled={saving}
            >
              {consultationId ? "Update Consultation" : "Save Now"}
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      <AddComplaintModal
        isOpen={activeModal === 'complaint'}
        onClose={() => setActiveModal(null)}
        onAdd={handleAddComplaint}
        data={medicalRecords.symptoms}
      />
      <AddFamilyHistoryModal
        isOpen={activeModal === 'family'}
        onClose={() => setActiveModal(null)}
        onAdd={handleAddFamily}
        data={medicalRecords.family}
      />
      <AddHistoryModal
        isOpen={activeModal === 'medical'}
        onClose={() => setActiveModal(null)}
        onAdd={handleAddMedical}
        type="Medical"
        data={medicalRecords.symptoms}
      />
      <AddHistoryModal
        isOpen={activeModal === 'surgical'}
        onClose={() => setActiveModal(null)}
        onAdd={handleAddSurgical}
        type="Surgical"
        data={medicalRecords.surgical}
      />
      <AddHistoryModal
        isOpen={activeModal === 'social'}
        onClose={() => setActiveModal(null)}
        onAdd={handleAddSocial}
        type="Social"
        data={medicalRecords.social}
      />
      <AddHistoryModal
        isOpen={activeModal === 'allergy'}
        onClose={() => setActiveModal(null)}
        onAdd={handleAddAllergy}
        type="Allergy"
        data={medicalRecords.allergic}
      />
      {isFemale && (
        <AddHistoryModal
          isOpen={activeModal === 'gynaecological'}
          onClose={() => setActiveModal(null)}
          onAdd={handleAddGynaecological}
          type="Gynaecological"
          data={medicalRecords.gynaecological}
        />
      )}
      {isFemale && (
        <AddHistoryModal
          isOpen={activeModal === 'obstetrics'}
          onClose={() => setActiveModal(null)}
          onAdd={handleAddObstetrics}
          type="Obstetrics"
          data={medicalRecords.obstetrics}
        />
      )}

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleConfirmSave}
        title={consultationId ? "Update Consultation" : "Save Consultation"}
        message={consultationId ? "Are you sure you want to update this consultation?" : "Are you sure you want to save this consultation? This action cannot be undone."}
        confirmText={consultationId ? "Update Consultation" : "Save Consultation"}
        cancelText="Cancel"
      />
    </div>
  );
};

export default EditConsultation;

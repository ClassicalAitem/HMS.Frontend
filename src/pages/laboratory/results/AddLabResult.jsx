import React, { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import LaboratoryLayout from "@/layouts/laboratory";
import KolakLoader from "@/components/common/KolakLoader";
import { HmoStatusBadge } from "@/components/common";
import { createLabResult, getLabResultById, updateLabResult } from "@/services/api/labResultsAPI";
import { getPatientById } from "@/services/api/patientsAPI";
import { getOpdPatientById } from "@/services/api/opdPatientAPI";
import { getInvestigations, getInvestigationRequestByOpdPatientId, getInvestigationByPatientId, getInvestigationById } from "@/services/api/investigationRequestAPI";
import { usersAPI } from "@/services/api/usersAPI"; 
import { getAllDependantsForPatient, getDependantById } from "@/services/api/dependantAPI";
import ConfirmationModal from "@/components/modals/ConfirmationModal";
import toast from "react-hot-toast";
import criticalAlertAPI from "@/services/api/criticalAlertAPI";
import FindingList from "@/components/critical/FindingList";
import { useAppSelector } from "@/store/hooks"; 


const SectionHeader = ({ title, id, count, expandedSection, toggleSection }) => (
  <button
    onClick={() => toggleSection(id)}
    className="w-full flex items-center justify-between p-4 bg-gradient-to-r from-[#00943C]/10 to-[#00943C]/5 hover:from-[#00943C]/20 hover:to-[#00943C]/10 border border-[#00943C]/20 rounded-lg transition-all"
  >
    <div className="flex items-center gap-2">
      <h3 className="text-lg font-semibold text-[#00943C]">{title}</h3>
      {count && <span className="text-xs bg-[#00943C] text-white px-2 py-1 rounded">{count} fields</span>}
    </div>
    <svg
      className={`w-5 h-5 transform transition-transform ${
        expandedSection === id ? "rotate-180" : ""
      }`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M19 14l-7 7m0 0l-7-7m7 7V3"
      />
    </svg>
  </button>
);

const ranges = {
  HB: 'g/dl (11-16)',
  PCV: '% (37-54)',
  Platelets: '/mm (100-300)',
  WBCTotal: '/mm (4.0-10.0)',
  Neut: '% (50-70)',
  Lymp: '% (20-70)',
  Mono: '% (0-10)',
  Eosin: '% (1-6)',
  Baso: '% (0-3)',
  ESR: 'mm/h (0-9)',
  RBC: '(3.9-6)',
  Retics: '',
  MCV: 'fl (80-100)',
  ClottingTime: 'mins (2-7)',
  ProthrombinTime: 'secs (10-13)',
  APTT: 'secs (30-40)',
  'PT/INR': '(0.8-1.11)',
  LeCells: '%',
  Microfilaria: '',
  Genotype: '',
  BloodGroup: '',
  RhD: '',
  SicklingTest: '%',
  OccultBlood: '',
  'HIV Screening': '',
  'Hepatitis A': '',
  'Hepatitis B': '',
  'Hepatitis C': '',
  VDRL: '',
  'MANTOUX/HEAF': '',
  AFB: '',
  'TB(Serum)': '',
  'H. PYLORI': '',
  'Pregnancy Test (Urine)': '',
  'Pregnancy Test (Blood)': '',
  'Malaria Parasite': '',
  COMMENTS: '',
  'PT Test': 'secs (10-13)',
  Testosterone: '30-100 ng/dl',
  LH: '2.95-3.65 mIU/ml (f)',
  Prolactin: '4.6-25.0 (f)',
  Progesterone: '1.8-29.2 ng/ml',
  T3: '1.4-3 nmol/L',
  T4: '70-185 nmol/L',
  TSH: '0.3-4.2 mU/L',
  E1: '10-200 Pg/ml',
  E2: '35-310 Pg/ml',
  E3: '<2.0 ng/ml',
  Sodium: '130-150 mEq/L',
  Potassium: '3-5 mEq/L',
  Bicarbonate: '21-30 mEq/L',
  Chloride: '98-111 mEq/L',
  Urea: '1.5-55 mg/dl',
  Creatinine: '0.5-1.5 mg/dl',
  AST: '0.35 U/L',
  ALT: '0.49 U/L',
  'ALK Phos': '64-306 U/L',
  'T. Bilirubin': '0.2-1.2 mg/dl',
  'D. Bilirubin': '0.2-1.2 mg/dl',
  'Total Protein': '6-8 g/dl',
  Albumin: '3.2-5.2 g/dl',
  'Fasting Blood Sugar': '70-100 mg/dl',
  'Random Blood Sugar': '80-180 mg/dl',
  Cholesterol: '<200 mg/dl',
  Triglyceride: '150-199 mg/dl',
  HDL: '30-40 mg/dl',
  LDL: '<150 mg/dl',
  VLDL: '30-40 mg/dl',
  Calcium: '9-11 mg/dl',
  Phosphorus: '2.25 mg/dl',
  'Uric Acid': '2.5 mg/dl',
  'Serum Iron': '60-170 mg/dl',
  PSA: '0-4 ng/ml',
  HBA1C: '<6.5%',
  CA125: '0-35 ku/L',
};

const InputField = ({ label, value, onChange, placeholder = "", type = "text", disabled = false }) => {
  const displayLabel = ranges[label] ? `${label} ${ranges[label]}` : label;
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-[#605D66]">{displayLabel}</label>
      <textarea
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={`px-3 py-2 border border-[#AEAAAE] rounded-lg focus:outline-none focus:border-[#00943C] focus:ring-1 focus:ring-[#00943C] resize-vertical ${disabled ? "bg-gray-100 cursor-not-allowed" : ""}`}
      />
    </div>
  );
};

const SectionContent = ({ children }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-3 lg:p-4 bg-[#FFFFFF] border border-[#AEAAAE] border-t-0 rounded-b-lg">
    {children}
  </div>
);

const AddLabResult = () => {
  const { investigationId, labResultId: paramLabResultId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const admissionContext = location.state?.from === "admitted" ? location.state : null;


  const [patient, setPatient] = useState(null);
  const [investigation, setInvestigation] = useState(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [expandedSection, setExpandedSection] = useState("patientInfo");
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [criticalFindings, setCriticalFindings] = useState([]);
  const [checking, setChecking] = useState(false);
  const [isDependant, setIsDependant] = useState(false);
    const [mainPatientId, setMainPatientId] = useState(null);


  const currentUser = useAppSelector((state) => state.auth.user);



  const loadPatientData = async (patientId) => {
    if (!patientId) return null;

    let patientData = null;

    try {
      const res = await getPatientById(patientId);
      patientData = res?.data || res;
    } catch (err) {
      if (err?.response?.status !== 404) {
        console.warn("Failed to load regular patient:", err);
      }
    }

    if (!patientData || Object.keys(patientData).length === 0) {
      try {
        const res = await getOpdPatientById(patientId);
        patientData = res?.data || res;
      } catch (err) {
        console.warn("Failed to load OpD patient:", err);
      }
    }

    return patientData;
  };
  
  const [formData, setFormData] = useState({
    patientNames: "",
    age: "",
    sex: "",
    labNo: "", 
    clinicalDiagnosis: "",
    date: new Date().toISOString().split("T")[0],
    referral: "",
    natureOfSpecimen: "",
    remarks: "",
    criticalNote: "",

    haematology: {
      HB: "",
      PCV: "",
      Platelets: "",
      WBCTotal: "",
    },

    wbcDifferential: {
      Neut: "",
      Lymp: "",
      Mono: "",
      Eosin: "",
      Baso: "",
      ESR: "",
      RBC: "",
      Retics: "",
      MCV: "",
      ClottingTime: "",
      ProthrombinTime: "",
      APTT: "",
      "PT/INR": "",
      LeCells: "",
      Microfilaria: "",
      RhD: "",
      SicklingTest: "",
      OccultBlood: "",
    },

    serology: {
      "HIV Screening": "",
      "Hepatitis A": "",
      "Hepatitis B": "",
      "Hepatitis C": "",
      VDRL: "",
      "MANTOUX/HEAF": "",
      AFB: "",
      "TB(Serum)": "",
      "H. PYLORI": "",
      
    },

     ptTest: {
      "Pregnancy Test (Urine)": "",
      "Pregnancy Test (Blood)": "",
      "Malaria Parasite": ""
    },

    bloodCrossmaching: {
      Name: "",
      "BD-Recipiant": "",
      BagNo: "",
      BigDonor: "",
      ExpiryDate: "",
      Compatibility: "",
      Genotype: "",
      BloodGroup: "",
    },

    hormoneProfile: {
      FSH: "",
      Testosterone: "",
      LH: "",
      Prolactin: "",
      Progesterone: "",
      T3: "",
      T4: "",
      TSH: "",
    },

    oestrogen: {
      E1: "",
      E2: "",
      E3: "",
    },

    urinalysis: {
      Appearance: "",
      "Sp. Gravity": "",
      "Urine PH": "",
      Glucose: "",
      Protein: "",
      Ketones: "",
      "Ascorbic Acid": "",
      Nitrite: "",
      Bilirubin: "",
      Urobilinogen: "",
      Blood: "",
      Leukocyte: "",
      Comments: "",
    },

    kidneyFunctionTest: {
      Sodium: "",
      Potassium: "",
      Bicarbonate: "",
      Chloride: "",
      Urea: "",
      Creatinine: "",
    },

    liverFunctionTest: {
      AST: "",
      ALT: "",
      "ALK Phos": "",
      "T. Bilirubin": "",
      "D. Bilirubin": "",
      "Total Protein": "",
      Albumin: "",
    },

    diabetesScreening: {
      "Fasting Blood Sugar": "",
      "Random Blood Sugar": "",
      "2hrs Post-prandial": "",
      OGTT: "",
    },

    lipidProfile: {
      Cholesterol: "",
      Triglyceride: "",
      HDL: "",
      LDL: "",
      VLDL: "",
    },

    others: {
      Calcium: "",
      Phosphorus: "",
      "Uric Acid": "",
      "Serum Iron": "",
      PSA: "",
      HBA1C: "",
      CA125: "",
    },

    widalReport: {
      SalmTyphi: { O: "", H: "" },
      SalmParatyphiA: { O: "", H: "" },
      SalmParatyphiB: { O: "", H: "" },
      SalmParatyphiC: { O: "", H: "" },
    },

    microbiology: {
      Specimen: "",
      Appearance: "",
      Microscopy: "",
      Culture: "",
    },

    wetPreparation: {
      PusCells: "",
      EpithelialCells: "",
      YeastCells: "",
      BactCells: "",
      RedBloodCells: "",
      "T Vaginalis": "",
      "Clue cells": "",
    },

    semiFluidAnalysis: {
      MethodOfProduction: "",
      Abstinence: "",
      TimeOfProduction: "",
      TimeReceived: "",
      TimeExamined: "",
      Appearance: "",
      Viscosity: "",
      Volume: "",
      Microscopy: {
        Active: "",
        Dead: "",
        Sluggish: "",
        SpermCount: "",
        NormalCells: "",
        AbnormalCells: "",
        PusCells: "",
        RedCells: "",
        EpithelialCells: "",
        Comments: "",
      },
    },

    sensitiveProfile: {
      Drugs: {
        Erythromycin: "",
        Gentamicin: "",
        Ampiclox: "",
        NalidixicAcid: "",
        Levofloxacin: "",
        Ciprofloxacin: "",
        Azithromycin: "",
        Amoxicillin: "",
        Clavulanate: "",
        Cefotaxime: "",
        Ceftriaxone: "",
        Sulbactam: "",
        Imipenem: "",
        Ofloxacine: "",
        Cefexime: "",
        Others: "",
      },
   
    },
  });

useEffect(() => {
  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const searchParams = new URLSearchParams(location.search);
      const opdPatientId = searchParams.get("opdPatientId");

      // ✅ 1. Set Lab Technician
      if (currentUser) {
        const name = `${currentUser.firstName || ""} ${currentUser.lastName || ""}`.trim();
        if (name) {
          setFormData(prev => ({ ...prev, labNo: name }));
        }
      }

      // ✅ Helper: normalize patient/dependant into form
  const mapToForm = (data ,referral = "") => {
  if (!data || typeof data !== "object") {
    console.warn("Invalid data passed to mapToForm:", data);
    return;
  }

  console.log("MAPPING DATA:", data);

  const fullName =
    data.fullName ||
    `${data.firstName || ""} ${data.lastName || ""}`.trim() ||
    data.name ||
    "Unknown Patient";

  let age = data.age || "";
  if (data.dob || data.dateOfBirth) {
    const dob = new Date(data.dob || data.dateOfBirth);
    if (!isNaN(dob)) {
      const today = new Date();
      age = today.getFullYear() - dob.getFullYear();
      const monthDiff = today.getMonth() - dob.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
        age--;
      }
    }
  }

  const gender = data.gender?.toString().toLowerCase().trim();
  const sexMap = { male: "M", female: "F" };

  const sex = sexMap[gender] || "";

  console.log({ fullName, age, sex });

  setFormData(prev => ({
    ...prev,
    patientNames: fullName,
    age: age?.toString() || "",
    sex,
     ...(referral ? { referral } : {}),
  }));
};

      // =====================================================
      // ✅ 2. EDIT MODE (highest priority)
      // =====================================================
      if (paramLabResultId) {
        setEditing(true);

        const res = await getLabResultById(paramLabResultId);
        const data = res?.data || res;

        if (!data) return;

        const formToLoad = { ...data.form };
        
        if (formToLoad?.wbcDifferential) {
          if (formToLoad.wbcDifferential.Genotype !== undefined) {
             formToLoad.bloodCrossmaching = {
               ...formToLoad.bloodCrossmaching,
               Genotype: formToLoad.wbcDifferential.Genotype
             };
             delete formToLoad.wbcDifferential.Genotype;
          }
          if (formToLoad.wbcDifferential.BloodGroup !== undefined) {
             formToLoad.bloodCrossmaching = {
               ...formToLoad.bloodCrossmaching,
               BloodGroup: formToLoad.wbcDifferential.BloodGroup
             };
             delete formToLoad.wbcDifferential.BloodGroup;
          }
        }

        // load saved form
        setFormData(prev => ({ ...prev, ...formToLoad }));

        // Load investigation if exists
        let loadedInvestigation = null;
        if (data.investigationId) {
          try {
            const invRes = await getInvestigationRequestByOpdPatientId(data.investigationId);
            loadedInvestigation = invRes?.data || invRes;
          } catch {
            console.log("Failed to load investigation by OPD patient ID")
          }
          if (!loadedInvestigation && data.patientId) {
            try {
              const invRes = await getInvestigationByPatientId(data.patientId);
              const list = Array.isArray(invRes) ? invRes : invRes?.data || [];
              loadedInvestigation = list.find(i => i._id === data.investigationId || i.id === data.investigationId);
            } catch {
              console.warn("Failed to load investigation by patient ID");
            }
          }
          if (loadedInvestigation) {
            setInvestigation(loadedInvestigation);
          }
        }

        // dependant takes priority
        if (data.dependantId) {
          const depRes = await getDependantById(data.dependantId);
          const dependant = depRes?.data?.data?.dependant || depRes?.data || depRes?.dependant || depRes;

          setPatient(dependant);
          setIsDependant(true);
          setMainPatientId(data.patientId);
          mapToForm(dependant);
        } else if (loadedInvestigation?.dependantId) {
          // If labResult doesn't have dependantId but investigation does
          const depRes = await getDependantById(loadedInvestigation.dependantId);
          const dependant = depRes?.data?.data?.dependant|| depRes?.data?.dependant || depRes?.data || depRes?.dependant || depRes;

          setPatient(dependant);
          setIsDependant(true);
          setMainPatientId(loadedInvestigation.patientId);
          mapToForm(dependant);
        } else if (data.patientId || data.opdPatientId) {
          let patientData = null;
          
          // ✅ If it's an OPD patient, call OPD API explicitly
          if (data.opdPatientId) {
            try {
              const res = await getOpdPatientById(data.opdPatientId);
              patientData = res?.data || res;
            } catch (err) {
              console.warn("Failed to load OPD patient:", err);
            }
          } else {
            patientData = await loadPatientData(data.patientId);
          }
          
          if (patientData) {
            setPatient(patientData);
            mapToForm(patientData);
          }
        }

        if (data.investigationId) {
          setInvestigation(data.investigationId);
        }

        return; // ✅ stop further execution
      }

      // =====================================================
      // ✅ 3. INVESTIGATION FLOW
      // =====================================================
      if (investigationId) {
        let foundInvestigation = null;

        // Fetch investigation directly by ID first (fast)
        try {
          const res = await getInvestigationById(investigationId);
          foundInvestigation = res?.data || res;
        } catch {
          console.warn("Failed to load investigation directly by ID, trying fallback");
        }

        // Fallback if not found
        if (!foundInvestigation || (!foundInvestigation._id && !foundInvestigation.id)) {
          try {
            const res = await getInvestigations();
            const list = Array.isArray(res) ? res : res?.data || [];
            foundInvestigation = list.find(
              (inv) => inv._id === investigationId || inv.id === investigationId
            );
          } catch {
            console.warn("Failed to load investigations fallback list");
          }
        }

        if (!foundInvestigation) {
          setError("Investigation not found");
          return;
        }

        setInvestigation(foundInvestigation);

        // Doctor / referral name
        let referralName =
          foundInvestigation.doctorName ||
          foundInvestigation.doctor?.name ||
          (foundInvestigation.doctor?.firstName
            ? `${foundInvestigation.doctor.firstName} ${foundInvestigation.doctor.lastName || ""}`.trim()
            : "");

        if (!referralName && foundInvestigation.doctorId) {
          try {
            const docRes = await usersAPI.getUserById(foundInvestigation.doctorId);
            const doc = docRes?.data?.data || docRes?.data || docRes;
            referralName = doc?.name || `${doc?.firstName || ""} ${doc?.lastName || ""}`.trim();
          } catch {
            console.warn("Failed to load doctor data for referral name");
          }
        }

        setFormData((prev) => ({ ...prev, referral: referralName }));

        // Resolve patient: check enriched fields first before falling back to API
        if (foundInvestigation.dependantId) {
          let dependant = foundInvestigation.dependant;
          if (!dependant) {
            const depRes = await getDependantById(foundInvestigation.dependantId);
            dependant = depRes?.data?.data?.dependant || depRes?.data?.dependant || depRes?.data || depRes;
          }

          setPatient(dependant);
          setIsDependant(true);
          setMainPatientId(foundInvestigation.patientId);
          mapToForm(dependant, referralName);
          return;
        } else {
          let patientData = foundInvestigation.opdPatient || foundInvestigation.patient;

          if (!patientData) {
            if (foundInvestigation.opdPatientId) {
              try {
                const res = await getOpdPatientById(foundInvestigation.opdPatientId);
                patientData = res?.data || res;
              } catch (err) {
                console.warn("Failed to load OPD patient:", err);
              }
            } else if (foundInvestigation.patientId) {
              patientData = await loadPatientData(foundInvestigation.patientId);
            }
          }

          if (patientData) {
            setPatient(patientData);
            mapToForm(patientData, referralName);
          }
        }

        setFormData((prev) => ({
          ...prev,
          clinicalDiagnosis: foundInvestigation?.clinicalDiagnosis || "",
          referral: referralName,
        }));

        return;
      }

      // =====================================================
      // ✅ 4. OPD DIRECT FLOW
      // =====================================================
      if (opdPatientId) {
        let patientData = null;
        
        // ✅ Call OPD API explicitly for OPD patient ID
        try {
          const res = await getOpdPatientById(opdPatientId);
          patientData = res?.data || res;
        } catch (err) {
          console.warn("Failed to load OPD patient from direct flow:", err);
        }

        if (!patientData) {
          setError("Patient not found");
          return;
        }

        setPatient(patientData);
        mapToForm(patientData);

        setFormData(prev => ({
          ...prev,
          referral: "Front Desk (OpD)",
        }));

        return;
      }

    } catch (err) {
      console.error(err);
      setError("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  loadData();
}, [investigationId, paramLabResultId, currentUser, location.search]);
  const handleInputChange = (section, field, value) => {
    if (typeof section === "string" && !field) {
      setFormData((prev) => ({
        ...prev,
        [section]: value,
      }));
    } else if (typeof formData[section] === "object") {
      setFormData((prev) => ({
        ...prev,
        [section]: {
          ...prev[section],
          [field]: value,
        },
      }));
    }
  };

  const handleNestedInputChange = (section, subsection, field, value) => {
    setFormData((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [subsection]: {
          ...prev[section][subsection],
          [field]: value,
        },
      },
    }));
  };

  const onSave = async () => {
    if (checking) return;
    setChecking(true);
    try {
      setCriticalFindings(await criticalAlertAPI.check({ form: formData }));
    } catch {
      // The server checks again when the result is saved.
      setCriticalFindings([]);
    } finally {
      setChecking(false);
    }
    setIsConfirmOpen(true);
  };

const handleSave = async () => {
  try {
    setSaving(true);
    setError(null);
    setIsConfirmOpen(false);

    const searchParams = new URLSearchParams(location.search);
    const opdPatientId = searchParams.get('opdPatientId');
    const investigationRealId = investigation?._id || investigation?.id;  

   const payload = {
      result: [],
      form: (() => {
        const { patientNames, age, sex, referral, ...cleanForm } = formData;
        return cleanForm;
      })(),
      remarks: formData.remarks,
      labTechnicianId: currentUser?._id || currentUser?.id,
    };
    if (isDependant) {
      payload.patientId = mainPatientId;
      payload.dependantId = patient?.id;
    } else if (opdPatientId && !investigation) {
      payload.opdPatientId = opdPatientId;
    } else {
      payload.patientId = patient?._id || patient?.id;
    }

    if (investigation?.opdPatientId && !isDependant) {
      payload.opdPatientId = patient?._id || patient?.id;
    }

    let resultId = paramLabResultId;
    let saved = null;
    if (editing && resultId) {
      const response = await updateLabResult(resultId, payload);
      saved = response?.data || response;
    } else if (investigation && investigationRealId) {   // ← guard on real id too
      const response = await createLabResult(investigationRealId, payload);   // ← fixed
      const labResultData = response?.data || response;
      saved = labResultData;
      resultId = labResultData?._id || labResultData?.id;
    } else if (opdPatientId && !isDependant) {
      const response = await createLabResult(null, payload);
      const labResultData = response?.data || response;
      saved = labResultData;
      resultId = labResultData?._id || labResultData?.id;
    } else {
      setError("Unable to determine lab result type");
      setSaving(false);
      return;
    }

    if (saved?.criticalAlertFailed) {
      toast.error("Result saved, but the critical value check did not run. If a value is dangerous, phone the doctor now.", { duration: 15000 });
    } else if (saved?.criticalAlert?.status === "open") {
      toast.success(
        saved.criticalAlert.escalated || !saved.criticalAlert.doctorName
          ? "Critical result saved. Every doctor has been told."
          : `Critical result saved. ${saved.criticalAlert.doctorName} has been told.`,
        { duration: 8000 }
      );
    }

    navigate(`/dashboard/laboratory/results/${resultId}`, {
      state: { from: editing ? "edit" : "add", patientSnapshot: patient },
    });
  } catch (err) {
  console.error("Save lab result error:", err.response?.data || err.message || err);
  setError(err.response?.data?.message || err.response?.data?.error || "Failed to save lab result.");
  setSaving(false);
}

};

const handleComplete = async () => {
  try {
    setSaving(true);
    setError(null);

    const payload = {
  result: [],
  form: (() => {
    const { patientNames, age, sex, referral, ...cleanForm } = formData;
    return cleanForm;
  })(),
  remarks: formData.remarks,
  labTechnicianId: currentUser?._id || currentUser?.id,
};

    // Set the right patient ID type
    if (investigation?.opdPatientId || location.search.includes('opdPatientId')) {
      const searchParams = new URLSearchParams(location.search);
      const opdPatientId = searchParams.get('opdPatientId');
      payload.opdPatientId = isDependant ? mainPatientId : opdPatientId || patient?._id || patient?.id;
    } else {
      payload.patientId = isDependant ? mainPatientId : patient?._id || patient?.id;
    }

    if (isDependant) {
      payload.dependantId = patient?.id;
    }

    // Update the lab result
    await updateLabResult(paramLabResultId, payload);

    // If there's an investigation, update its status to completed
    if (investigation) {
      // Assuming there's an API to update investigation status
      // For now, we'll just log it
      console.log("Completing investigation:", investigation.id);
      // TODO: Call API to update investigation status to completed
    }

    toast.success("Lab result completed successfully!");
    navigate("/dashboard/laboratory");
  } catch (err) {
    setError(err.response?.data?.message || "Failed to complete lab result.");
    setSaving(false);
  }
};

  const toggleSection = (section) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

  if (loading) {
    return (
      <LaboratoryLayout>
        <KolakLoader fullscreen text="Loading investigation details..." />
      </LaboratoryLayout>
    );
  }

  return (
    <LaboratoryLayout>
      {saving && <KolakLoader fullscreen text={editing ? "Updating lab result..." : "Saving lab result..."} />}
      <div className="flex-1 overflow-y-auto">
        <section className="p-4 lg:p-7">
          {error && (
            <div className="mb-4 p-4 bg-red-100 text-red-700 rounded-lg border border-red-300">
              {error}
            </div>
          )}

            <div className="mb-6">
              <h1 className="text-2xl lg:text-[32px] text-[#00943C] font-bold">
                {editing ? "Edit Lab Result" : "Laboratory Result Form"}
              </h1>
              <p className="text-[12px] text-[#605D66]">
                Complete the patient's laboratory test results. All fields are optional.
                You can save a draft and send results to the doctor later using the send
                button on the result detail page.
              </p>
            </div>

            {admissionContext && (
              <section className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <h2 className="mb-3 text-sm font-bold text-emerald-900">Admitted Patient Details</h2>
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs text-emerald-800/70">Patient</dt>
                    <dd className="font-semibold text-emerald-950">
                      {formData.patientNames || patient?.fullName || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-emerald-800/70">Hospital ID</dt>
                    <dd className="font-semibold text-emerald-950">
                      {patient?.hospitalId || admissionContext.patientSnapshot?.hospitalId || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-emerald-800/70">Age</dt>
                    <dd className="font-semibold text-emerald-950">{formData.age || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-emerald-800/70">Gender</dt>
                    <dd className="font-semibold text-emerald-950">
                      {patient?.gender || (formData.sex === "M" ? "Male" : formData.sex === "F" ? "Female" : "—")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-emerald-800/70">Phone</dt>
                    <dd className="font-semibold text-emerald-950">
                      {patient?.phone || patient?.phoneNumber || admissionContext.patientSnapshot?.phone || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-emerald-800/70">Ward</dt>
                    <dd className="font-semibold text-emerald-950">
                      {admissionContext.admission?.ward || admissionContext.admission?.wardId || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-emerald-800/70">Bed</dt>
                    <dd className="font-semibold text-emerald-950">
                      {admissionContext.admission?.bedNumber || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-emerald-800/70">Admission Status</dt>
                    <dd className="font-semibold capitalize text-emerald-950">
                      {admissionContext.admission?.status || "Admitted"}
                    </dd>
                  </div>
                </dl>
              </section>
            )}

            <div className="space-y-4">
              {/* PATIENT INFORMATION SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Patient Information" id="patientInfo" expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "patientInfo" && (
                  <SectionContent>
                    <InputField
                      label="Patient Name"
                      value={formData.patientNames}
                      onChange={(val) => handleInputChange("patientNames", null, val)}
                      placeholder="Patient full name"
                      disabled={true}
                    />
                    <InputField
                      label="Age"
                      value={formData.age}
                      onChange={(val) => handleInputChange("age", null, val)}
                      type="number"
                      placeholder="Age in years"
                      disabled={true}
                    />
                    <div className="flex flex-col gap-1">
                      <label className="text-sm font-medium text-[#605D66]">Sex</label>
                      <select
                        value={formData.sex}
                        onChange={(e) => handleInputChange("sex", null, e.target.value)}
                        className="px-3 py-2 border border-[#AEAAAE] rounded-lg focus:outline-none focus:border-[#00943C]"
                        disabled={true}
                      >
                        <option value="">Select</option>
                        <option value="M">Male</option>
                        <option value="F">Female</option>
                      </select>
                    </div>
                    <InputField
                      label="Medical Laboratory"
                      value={formData.labNo}
                      onChange={(val) => handleInputChange("labNo", null, val)}
                      placeholder="Medical laboratory name"
                      type="text"
                      disabled={true}
                    />
                    <InputField
                      label="Date"
                      value={formData.date}
                      onChange={(val) => handleInputChange("date", null, val)}
                      type="date"
                    />
                    
                    <InputField
                      label="Referral/Doctor"
                      value={formData.referral}
                      onChange={(val) => handleInputChange("referral", null, val)}
                      placeholder="Dr. Name"
                      disabled={true}
                    />
                    <InputField
                      label="Clinical Diagnosis"
                      value={formData.clinicalDiagnosis}
                      onChange={(val) => handleInputChange("clinicalDiagnosis", null, val)}
                      placeholder="e.g. Routine check"
                    />
                    <InputField
                      label="Nature of Specimen"
                      value={formData.natureOfSpecimen}
                      onChange={(val) => handleInputChange("natureOfSpecimen", null, val)}
                      placeholder="e.g. Blood, Urine"
                    />
                  </SectionContent>
                )}
              </div>

              {/* HAEMATOLOGY SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Haematology" id="haematology" count={4} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "haematology" && (
                  <SectionContent>
                    {Object.entries(formData.haematology).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("haematology", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* WBC DIFFERENTIAL SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="WBC Differential" id="wbcDifferential" count={18} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "wbcDifferential" && (
                  <SectionContent>
                    {Object.entries(formData.wbcDifferential).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("wbcDifferential", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* SEROLOGY SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Serology" id="serology" count={9} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "serology" && (
                  <SectionContent>
                    {Object.entries(formData.serology).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("serology", key, val)}
                        placeholder="Negative/Positive"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* PT TEST SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="PT Test And Malaria Test" id="ptTest" count={3} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "ptTest" && (
                  <SectionContent>
                    {Object.entries(formData.ptTest).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("ptTest", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Blood Cross Matching and Blood Group" id="bloodCrossmaching" count={8} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "bloodCrossmaching" && (
                  <SectionContent>
                    {Object.entries(formData.bloodCrossmaching).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("bloodCrossmaching", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* HORMONE PROFILE SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Hormone Profile" id="hormoneProfile" count={8} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "hormoneProfile" && (
                  <SectionContent>
                    {Object.entries(formData.hormoneProfile).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("hormoneProfile", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* OESTROGEN SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Oestrogen" id="oestrogen" count={3} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "oestrogen" && (
                  <SectionContent>
                    {Object.entries(formData.oestrogen).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("oestrogen", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* URINALYSIS SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Urinalysis" id="urinalysis" count={12} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "urinalysis" && (
                  <SectionContent>
                    {Object.entries(formData.urinalysis).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("urinalysis", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* KIDNEY FUNCTION TEST SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Kidney Function Test" id="kidneyFunctionTest" count={6} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "kidneyFunctionTest" && (
                  <SectionContent>
                    {Object.entries(formData.kidneyFunctionTest).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("kidneyFunctionTest", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* LIVER FUNCTION TEST SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Liver Function Test" id="liverFunctionTest" count={7} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "liverFunctionTest" && (
                  <SectionContent>
                    {Object.entries(formData.liverFunctionTest).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("liverFunctionTest", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* DIABETES SCREENING SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Diabetes Screening" id="diabetesScreening" count={4} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "diabetesScreening" && (
                  <SectionContent>
                    {Object.entries(formData.diabetesScreening).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("diabetesScreening", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* LIPID PROFILE SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Lipid Profile" id="lipidProfile" count={5} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "lipidProfile" && (
                  <SectionContent>
                    {Object.entries(formData.lipidProfile).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("lipidProfile", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* OTHERS SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Others" id="others" count={7} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "others" && (
                  <SectionContent>
                    {Object.entries(formData.others).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("others", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* WIDAL REPORT SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Widal Report" id="widalReport" count={8} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "widalReport" && (
                  <div className="p-3 lg:p-4 bg-[#FFFFFF] border border-[#AEAAAE] border-t-0 rounded-b-lg overflow-x-auto">  <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-gradient-to-r from-[#00943C]/20 to-[#00943C]/10">
                          <th className="border border-[#AEAAAE] px-4 py-3 text-left font-semibold text-[#00943C]">Organism</th>
                          <th className="border border-[#AEAAAE] px-4 py-3 text-left font-semibold text-[#00943C]">O </th>
                          <th className="border border-[#AEAAAE] px-4 py-3 text-left font-semibold text-[#00943C]">H </th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(formData.widalReport).map(([key, subValues]) => (
                          <tr key={key} className="hover:bg-[#00943C]/5">
                            <td className="border border-[#AEAAAE] px-4 py-3 font-medium text-[#605D66]">
                              {key === "SalmTyphi" && "Salmonella Typhi"}
                              {key === "SalmParatyphiA" && "Salmonella Paratyphi A"}
                              {key === "SalmParatyphiB" && "Salmonella Paratyphi B"}
                              {key === "SalmParatyphiC" && "Salmonella Paratyphi C"}
                            </td>
                            <td className="border border-[#AEAAAE] px-4 py-3">
                              <input
                                type="text"
                                value={subValues.O}
                                onChange={(e) =>
                                  handleNestedInputChange("widalReport", key, "O", e.target.value)
                                }
                                placeholder="e.g. 1:80"
                                className="w-full px-3 py-2 border border-[#AEAAAE] rounded-lg focus:outline-none focus:border-[#00943C] focus:ring-1 focus:ring-[#00943C]"
                              />
                            </td>
                            <td className="border border-[#AEAAAE] px-4 py-3">
                              <input
                                type="text"
                                value={subValues.H}
                                onChange={(e) =>
                                  handleNestedInputChange("widalReport", key, "H", e.target.value)
                                }
                                placeholder="e.g. 1:160"
                                className="w-full px-3 py-2 border border-[#AEAAAE] rounded-lg focus:outline-none focus:border-[#00943C] focus:ring-1 focus:ring-[#00943C]"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* MICROBIOLOGY SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Microbiology" id="microbiology" count={4} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "microbiology" && (
                  <SectionContent>
                    {Object.entries(formData.microbiology).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("microbiology", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* WET PREPARATION SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Wet Preparation" id="wetPreparation" count={7} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "wetPreparation" && (
                  <SectionContent>
                    {Object.entries(formData.wetPreparation).map(([key, value]) => (
                      <InputField
                        key={key}
                        label={key}
                        value={value}
                        onChange={(val) => handleInputChange("wetPreparation", key, val)}
                        placeholder="Enter value"
                      />
                    ))}
                  </SectionContent>
                )}
              </div>

              {/* SEMI FLUID ANALYSIS SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Semi Fluid Analysis" id="semiFluidAnalysis" count={10} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "semiFluidAnalysis" && (
                  <div className="p-4 bg-[#FFFFFF] border border-[#AEAAAE] border-t-0 rounded-b-lg space-y-6">
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {Object.entries(formData.semiFluidAnalysis)
                        .filter(([key]) => key !== "Microscopy")
                        .map(([key, value]) => (
                          <InputField
                            key={key}
                            label={key}
                            value={value}
                            onChange={(val) =>
                              handleInputChange("semiFluidAnalysis", key, val)
                            }
                            placeholder="Enter value"
                          />
                        ))}
                    </div>

                    {/* Microscopy subsection */}
                    <div className="border-t pt-4">
                      <h4 className="font-semibold text-[#00943C] mb-4">Microscopy Details</h4>
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                        {Object.entries(formData.semiFluidAnalysis.Microscopy).map(
                          ([key, value]) => (
                            <InputField
                              key={`microscopy-${key}`}
                              label={key}
                              value={value}
                              onChange={(val) =>
                                handleNestedInputChange(
                                  "semiFluidAnalysis",
                                  "Microscopy",
                                  key,
                                  val
                                )
                              }
                              placeholder="Enter value"
                            />
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* SENSITIVE PROFILE SECTION */}
              <div className="bg-white rounded-lg shadow">
                <SectionHeader title="Sensitive Profile" id="sensitiveProfile" count={16} expandedSection={expandedSection} toggleSection={toggleSection} />
                {expandedSection === "sensitiveProfile" && (
                  <div className="p-4 bg-[#FFFFFF] border border-[#AEAAAE] border-t-0 rounded-b-lg">
                    <h4 className="font-semibold text-[#00943C] mb-4">Antibiotic Sensitivity</h4>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {Object.entries(formData.sensitiveProfile.Drugs).map(([key, value]) => (
                        <InputField
                          key={key}
                          label={key}
                          value={value}
                          onChange={(val) =>
                            handleNestedInputChange("sensitiveProfile", "Drugs", key, val)
                          }
                          placeholder="S/R/I"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>



              <div className="bg-white rounded-lg shadow">
                <div className="p-4 flex flex-col gap-3">
                  <label className="text-lg font-semibold text-[#00943C]">
                    Overall Remarks <span className="text-sm font-normal text-[#605D66]">(Optional)</span>
                  </label>
                  <textarea
                    value={formData.remarks}
                    onChange={(e) => handleInputChange("remarks", null, e.target.value)}
                    placeholder="Add any additional remarks or findings..."
                    rows="4"
                    className="px-3 py-2 border border-[#AEAAAE] rounded-lg focus:outline-none focus:border-[#00943C] focus:ring-1 focus:ring-[#00943C]"
                  />
                </div>
              </div>

              <div className="bg-white rounded-lg shadow p-4">
                <label className="flex flex-col gap-2 text-sm text-[#605D66]">
                  <span className="text-lg font-semibold text-red-700">Critical finding <span className="text-sm font-normal text-[#605D66]">(Optional)</span></span>
                  Dangerous numbers are found automatically. Use this for anything else the doctor must know at once, such as a positive blood culture.
                  <input
                    type="text"
                    maxLength={300}
                    value={formData.criticalNote || ""}
                    onChange={(e) => handleInputChange("criticalNote", null, e.target.value)}
                    className="px-3 py-2 border border-[#AEAAAE] rounded-lg focus:outline-none focus:border-red-600"
                  />
                </label>
              </div>

              {/* ACTION BUTTONS */}
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-10">
              <button
                className={`btn btn-primary text-white h-12 text-base lg:text-lg font-normal normal-case rounded-md w-full sm:w-auto sm:px-12 ${saving ? "loading" : ""}`}
                onClick={onSave}
                disabled={saving}
              >
                {editing ? "Update" : "Save Draft"}
              </button>

              <button
                onClick={() => navigate(-1)}
                disabled={saving}
                className="flex-1 px-6 py-3 border border-[#AEAAAE] text-[#605D66] font-semibold rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-all"
              >
                Cancel
              </button>
            </div>
            </div>
          </section>
        </div>

        {/* Confirmation Modal */}
        <ConfirmationModal
          isOpen={isConfirmOpen}
          onClose={() => setIsConfirmOpen(false)}
          onConfirm={handleSave}
          title={criticalFindings.length ? "Critical values found" : "Save Lab Result"}
          message={criticalFindings.length
            ? "Check these numbers and their units. When you save, the doctor is told at once."
            : "Are you sure you want to save this lab result? This action cannot be undone."}
          confirmText={criticalFindings.length ? "Values are correct, save" : "Save Lab Result"}
          cancelText={criticalFindings.length ? "Go back and check" : "Cancel"}
        >
          {criticalFindings.length > 0 && <FindingList findings={criticalFindings} />}
        </ConfirmationModal>
    </LaboratoryLayout>
  );
};

export default AddLabResult;
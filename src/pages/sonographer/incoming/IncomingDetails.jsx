import WhatChanged from '@/components/patient-details/WhatChanged';
import React, { useEffect, useState, useMemo, useRef } from "react";
import { getDependantById, updateDependantStatus } from "@/services/api/dependantAPI";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { SonographerLayout } from "@/layouts/sonographer";
import KolakLoader from "@/components/common/KolakLoader";
import { getPatientById, updatePatientStatus } from "@/services/api/patientsAPI";
import { getInvestigations, updateInvestigation, getInvestigationRequestByOpdPatientId, getInvestigationByPatientId } from "@/services/api/investigationRequestAPI";
import {
  createLabResult,
  getLabResults,
  removeLabResultAttachment,
  replaceLabResultAttachment,
  updateLabResult,
} from "@/services/api/labResultsAPI";
import { getOpdPatientById, updateOpdPatient } from "@/services/api/opdPatientAPI";
import { PATIENT_STATUS } from "@/constants/patientStatus";
import { getAllBillings } from "@/services/api/billingAPI";
import toast from "react-hot-toast";
import { FaUpload, FaCheckCircle, FaArrowLeft, FaTimes, FaEye, FaXRay, FaHistory, FaTrash } from "react-icons/fa";
import { formatNigeriaDateTime, formatNigeriaDate } from "@/utils/formatDateTimeUtils";
import PatientCardTypeInfo from "@/components/common/PatientCardTypeInfo";
import PatientDetailsCard from "@/components/common/PatientDetailsCard";
import ConsultationAntenatalHistory from "@/components/common/ConsultationAntenatalHistory";
import { useAppSelector } from "@/store/hooks";
import SendPatientModal from "@/components/modals/SendPatientModal";
import { LabResultDetailsModal } from "@/components/modals";
import mammoth from "mammoth";
import AdmissionLockGate from "@/components/admitted/AdmissionLockGate";
import DOMPurify from "dompurify";
import { FaFileWord } from "react-icons/fa";
import HmoStatusBadge from "@/components/common/HmoStatusBadge";
import { enrichInvestigationTestPayment } from "@/utils/investigationVisibility";

const SCAN_RESULT_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

const getRecordId = (value) => {
  if (typeof value === "string") return value;
  return value?.id || value?._id || "";
};

const getResultAttachments = (result) => {
  const attachments = Array.isArray(result?.attachedFiles) && result.attachedFiles.length > 0
    ? result.attachedFiles
    : Array.isArray(result?.form?.attachments)
      ? result.form.attachments
      : [];
  return attachments.filter((file) => (
    typeof file === "string" ||
    file?._id ||
    file?.id ||
    file?.filename ||
    file?.name ||
    file?.url ||
    file?.data
  ));
};

const getScanResultForInvestigation = async (investigationId) => {
  const response = await getLabResults({ investigationRequestId: investigationId });
  const payload = response?.data?.data ?? response?.data ?? response;
  const results = Array.isArray(payload) ? payload : payload ? [payload] : [];
  return results.find((result) => (
    getRecordId(result.investigationRequestId || result.investigationId) === String(investigationId)
  )) || null;
};

const isScanResultEditable = (investigation) => {
  const completedAt = new Date(investigation?.completedAt || investigation?.updatedAt || "").getTime();
  const elapsed = Date.now() - completedAt;
  return Number.isFinite(completedAt) && elapsed >= 0 && elapsed <= SCAN_RESULT_EDIT_WINDOW_MS;
};

const investigationStatusBadge = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'completed') return 'badge-success';
  if (s === 'sonography_completed') return 'badge-info';
  if (s === 'awaiting_sonographer') return 'badge-warning';
  if (s === 'cancelled') return 'badge-error';
  return 'badge-ghost';
};

const renderTestPaymentBadge = (test, size = "sm") => {
  const isPaid = test && typeof test === 'object'
    ? (test.isPaid || test.paymentStatus === 'paid' || test.isCleared)
    : false;
  const hmoStatus = test && typeof test === 'object' ? test.hmoStatus : null;

  if (isPaid) {
    return (
      <span className={`badge badge-success text-success-content font-semibold whitespace-nowrap ${size === 'xs' ? 'badge-xs px-1.5 py-0.5' : 'badge-sm px-2 py-0.5'}`}>
        ✓ Paid
      </span>
    );
  }

  if (hmoStatus) {
    return <HmoStatusBadge hmoStatus={hmoStatus} size={size} />;
  }

  return (
    <span className={`badge badge-warning text-warning-content font-semibold whitespace-nowrap ${size === 'xs' ? 'badge-xs px-1.5 py-0.5' : 'badge-sm px-2 py-0.5'}`}>
      Unpaid
    </span>
  );
};

const SonographerIncomingDetails = () => {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const passedDependantId = location.state?.dependantId;
  const { user } = useAppSelector((state) => state.auth);
  const [patient, setPatient] = useState(null);
  const [investigation, setInvestigation] = useState(null);
  const [radiologyHistory, setRadiologyHistory] = useState([]);
  const [scanResultsByInvestigationId, setScanResultsByInvestigationId] = useState({});
  const [scanResultLoadingByInvestigationId, setScanResultLoadingByInvestigationId] = useState({});
  const [scanResultErrorsByInvestigationId, setScanResultErrorsByInvestigationId] = useState({});
  const [selectedScanResult, setSelectedScanResult] = useState(null);
  const [scanResultActionKey, setScanResultActionKey] = useState(null);
  const [replacementTarget, setReplacementTarget] = useState(null);
  const replacementInputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [existingLabResult, setExistingLabResult] = useState(null);
  const [patientType, setPatientType] = useState("regular");
  const [dependantId, setDependantId] = useState(null);
  const [dependantInfo, setDependantInfo] = useState(null);
  const [opdPatientId, setOpdPatientId] = useState(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [docPreviewHtml, setDocPreviewHtml] = useState(null);
  const [docPreviewLoading, setDocPreviewLoading] = useState(false);
  const [showPendingModal, setShowPendingModal] = useState(false);
  const [pendingInvestigationsList, setPendingInvestigationsList] = useState([]);
  const [pendingLabCount, setPendingLabCount] = useState(0);


useEffect(() => {
  let mounted = true;

  const fetchPatient = async () => {
    try {
      setLoading(true);

      const extractId = (val) => {
        if (!val) return "";
        if (typeof val === "string") return val;
        if (typeof val === "object") return val.id || val._id || "";
        return String(val);
      };

      const cleanPatientId = extractId(patientId);
      const cleanDependantId = extractId(passedDependantId);
      const isOpd = location.state?.patientType === 'opd';

      // 1. Fetch Patient/OPD, Dependant, Investigations, and Scoped Billings ALL IN PARALLEL!
      const patientPromise = isOpd
        ? getOpdPatientById(cleanPatientId).catch(() => ({ id: cleanPatientId, fullName: "OPD Patient" }))
        : getPatientById(cleanPatientId).catch(() => null);

      const dependantPromise = cleanDependantId
        ? getDependantById(cleanDependantId).catch(() => null)
        : Promise.resolve(null);

      const investigationsPromise = isOpd
        ? getInvestigationRequestByOpdPatientId(cleanPatientId)
        : Promise.allSettled([
            getInvestigationByPatientId(cleanPatientId),
            getInvestigations({ type: 'radiology', limit: 100 })
          ]).then(([res1, res2]) => {
            const list1 = res1.status === 'fulfilled' ? (Array.isArray(res1.value) ? res1.value : res1.value?.data || []) : [];
            const list2 = res2.status === 'fulfilled' ? (Array.isArray(res2.value) ? res2.value : res2.value?.data || []) : [];
            const map = new Map();
            [...list1, ...list2].forEach((item) => {
              const id = item?._id || item?.id;
              if (id && !map.has(String(id))) map.set(String(id), item);
            });
            return Array.from(map.values());
          });

      // Scope billing lookup to ONLY this patient instead of loading the entire hospital database!
      const billingsPromise = getAllBillings(isOpd ? { opdPatientId: cleanPatientId } : { patientId: cleanPatientId }).catch(() => []);

      const [patientRes, depRes, investigationsResponse, billingsResponse] = await Promise.all([
        patientPromise,
        dependantPromise,
        investigationsPromise,
        billingsPromise,
      ]);

      const rawPatientData = patientRes?.data || patientRes;
      const patientData = Array.isArray(rawPatientData) ? rawPatientData[0] : rawPatientData;
      const depData = depRes?.data?.data?.dependant || depRes?.data?.dependant || depRes?.dependant || depRes?.data;
      const allBillings = Array.isArray(billingsResponse) ? billingsResponse : (billingsResponse?.data?.data || billingsResponse?.data || []);
      const allInvestigations = Array.isArray(investigationsResponse) ? investigationsResponse : (investigationsResponse?.data || []);

      // Enrich tests with billing and payment status without filtering out unpaid tests!
      const enrichedInvestigations = allInvestigations.map((inv) => {
        const rawTests = Array.isArray(inv.tests) && inv.tests.length > 0
          ? inv.tests
          : (inv.testName || inv.investigationType ? [{ name: inv.testName || inv.investigationType }] : []);

        const enrichedTests = rawTests.map((t) => {
          const testObj = typeof t === 'object' ? { ...t } : { name: t };
          const billingEnriched = enrichInvestigationTestPayment(inv, testObj, allBillings);

          // Only the bill line decides (see utils/billLineMatch.js); never the status stamped on
          // the test or the request, which can belong to another test.
          const hmoStatus = billingEnriched.hmoStatus || null;
          const isCleared = billingEnriched.isCleared === true;
          const isPaid = billingEnriched.isPaid === true || isCleared;
          const paymentStatus = isPaid ? 'paid' : (billingEnriched.paymentStatus || 'unpaid');
          const isHmoCovered = ['approved', 'partial'].includes(String(hmoStatus || '').toLowerCase());

          return {
            ...testObj,
            ...billingEnriched,
            isPaid,
            isCleared,
            paymentStatus,
            hmoStatus,
            isHmoCovered,
          };
        });

        return {
          ...inv,
          tests: enrichedTests,
        };
      });

      // Sonographer only deals with radiology/imaging-type investigations
      const radiologyInvestigations = enrichedInvestigations.filter(
        (inv) => {
          const type = String(inv.type || '').toLowerCase();
          return type === 'radiology' || type === 'imaging';
        }
      );

      // Sort newest first
      radiologyInvestigations.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

      const getInvPatientId = (inv) => extractId(inv.patientId) || extractId(inv.patient);
      const getInvDependantId = (inv) => extractId(inv.dependantId) || extractId(inv.dependant);
      const getInvOpdId = (inv) => extractId(inv.opdPatientId) || extractId(inv.opdPatient);

      // Determine patient type from investigation — search radiology-only list
      let investigationData = null;
      if (cleanDependantId) {
        investigationData = radiologyInvestigations.find(inv => 
          getInvDependantId(inv) === cleanDependantId && 
          getInvPatientId(inv) === cleanPatientId && 
          inv.status !== 'completed'
        );
        if (!investigationData) {
          investigationData = radiologyInvestigations.find(inv => 
            getInvDependantId(inv) === cleanDependantId && 
            getInvPatientId(inv) === cleanPatientId
          );
        }
        if (!investigationData) {
          investigationData = radiologyInvestigations.find(inv => 
            getInvDependantId(inv) === cleanDependantId
          );
        }
      } else {
        investigationData = radiologyInvestigations.find(inv =>
          ((getInvPatientId(inv) === cleanPatientId && !inv.dependantId) || getInvOpdId(inv) === cleanPatientId) && inv.status !== 'completed'
        );
        if (!investigationData) {
          investigationData = radiologyInvestigations.find(inv =>
            (getInvPatientId(inv) === cleanPatientId && !inv.dependantId) || getInvOpdId(inv) === cleanPatientId
          );
        }
      }

      const detectedPatientType = isOpd ? "opd" : cleanDependantId || investigationData?.dependantId ? "dependant" : "regular";
      const detectedOpdPatientId = isOpd ? cleanPatientId : extractId(investigationData?.opdPatientId);
      const detectedDependantId = cleanDependantId || extractId(investigationData?.dependantId);

      // Build radiology history for this exact subject (patient, dependant, or OPD patient)
      const historyList = radiologyInvestigations
        .filter((inv) => {
          if (detectedPatientType === 'opd') {
            return getInvOpdId(inv) === (detectedOpdPatientId || cleanPatientId);
          }
          if (detectedPatientType === 'dependant') {
            return getInvDependantId(inv) === (detectedDependantId || cleanDependantId);
          }
          return (
            getInvPatientId(inv) === cleanPatientId &&
            !inv.dependantId
          );
        })
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

      if (!investigationData && historyList.length > 0) {
        investigationData = historyList[0];
      }

      // Check pending lab count directly from allInvestigations (0ms, no network call!)
      const pendingLab = allInvestigations.filter(inv => {
        const isMatch = detectedPatientType === 'dependant'
          ? String(inv.dependantId) === String(detectedDependantId)
          : !inv.dependantId;
        const invType = String(inv.type || '').toLowerCase();
        const isLab = invType === 'laboratory' || invType === 'lab';
        const isPending = inv.status !== 'completed' && inv.status !== 'cancelled';
        return isMatch && isLab && isPending;
      });

      if (mounted) {
        setPatient(patientData);
        if (depData) setDependantInfo(depData);
        setPatientType(detectedPatientType);
        setOpdPatientId(detectedOpdPatientId);
        setDependantId(detectedDependantId);
        setInvestigation(investigationData);
        setRadiologyHistory(historyList);
        setPendingLabCount(pendingLab.length);

        const completedScans = historyList.filter(
          (item) => String(item.status || '').toLowerCase() === 'completed'
        );
        const completedScanIds = completedScans.map((item) => String(item._id || item.id));
        setScanResultsByInvestigationId({});
        setScanResultErrorsByInvestigationId({});
        setScanResultLoadingByInvestigationId(
          Object.fromEntries(completedScanIds.map((id) => [id, true]))
        );
        Promise.all(completedScans.map(async (item) => {
          const id = String(item._id || item.id);
          try {
            return { id, result: await getScanResultForInvestigation(id) };
          } catch (error) {
            console.warn(`Could not load scan result for investigation ${id}:`, error);
            return { id, error: true };
          }
        })).then((entries) => {
          if (!mounted) return;
          const results = {};
          const errors = {};
          entries.forEach(({ id, result, error }) => {
            if (error) errors[id] = true;
            else if (result) results[id] = result;
          });
          setScanResultsByInvestigationId(results);
          setScanResultErrorsByInvestigationId(errors);
          setScanResultLoadingByInvestigationId({});
        });

        // Check for existing lab result
        if (investigationData?._id) {
          try {
            const existingResult = await getScanResultForInvestigation(investigationData._id);

            if (mounted && existingResult) {
              setExistingLabResult(existingResult);
            }
          } catch (error) {
            console.warn("Could not check for existing lab results:", error);
          }
        }
      }
    }  catch (error) {
      console.error("SonographerIncomingDetails: fetch error", error);
      toast.error("Failed to load patient details");
    } finally {
      if (mounted) setLoading(false);
    }
  };

  fetchPatient();

  return () => {
    mounted = false;
  };
}, [patientId, location.state?.patientType, passedDependantId]);

  const refreshScanResult = async (investigationId) => {
    const result = await getScanResultForInvestigation(investigationId);
    setScanResultsByInvestigationId((current) => ({
      ...current,
      [String(investigationId)]: result,
    }));
    setScanResultErrorsByInvestigationId((current) => {
      const next = { ...current };
      delete next[String(investigationId)];
      return next;
    });
    if (String(investigation?._id || investigation?.id) === String(investigationId)) {
      setExistingLabResult(result);
    }
    return result;
  };

  const handleRemoveScanResultAttachment = async (investigationItem, result, file) => {
    const resultId = result?._id || result?.id;
    const fileId = getRecordId(file);
    if (!resultId || !fileId) {
      toast.error("Scan result file information is missing.");
      return;
    }
    if (!isScanResultEditable(investigationItem)) {
      toast.error("The 24-hour scan result update window has expired.");
      return;
    }
    if (!window.confirm("Remove this scan result file? This cannot be undone.")) return;

    const actionKey = `${resultId}:${fileId}`;
    setScanResultActionKey(actionKey);
    try {
      await removeLabResultAttachment(resultId, fileId);
      await refreshScanResult(investigationItem._id || investigationItem.id);
      toast.success("Scan result file removed.");
    } catch (error) {
      console.error("Failed to remove scan result file:", error);
      toast.error(error?.response?.data?.error || error?.response?.data?.message || "Failed to remove scan result file.");
    } finally {
      setScanResultActionKey(null);
    }
  };

  const handleReplaceScanResultAttachment = async (event) => {
    const file = event.target.files?.[0];
    const target = replacementTarget;
    event.target.value = "";
    if (!file || !target) return;

    const actionKey = `${target.resultId}:${target.fileId}`;
    setScanResultActionKey(actionKey);
    try {
      await replaceLabResultAttachment(target.resultId, target.fileId, file);
      await refreshScanResult(target.investigationId);
      toast.success("Scan result file replaced.");
    } catch (error) {
      console.error("Failed to replace scan result file:", error);
      toast.error(error?.response?.data?.error || error?.response?.data?.message || "Failed to replace scan result file.");
    } finally {
      setScanResultActionKey(null);
      setReplacementTarget(null);
    }
  };

  const handleFileChange = (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    setFiles((prev) => [...prev, ...selectedFiles]);
  };

  const removeFile = (index) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async () => {
    if (!patient) {
      toast.error("Patient not found.");
      return;
    }

    if (files.length === 0) {
      toast.error("Please upload at least one scan file.");
      return;
    }

    setSubmitting(true);
    try {
      const targetId = investigation?._id || investigation?.id;

      if (!targetId) {
        toast.error("Investigation ID not found.");
        return;
      }

      if (existingLabResult) {
        // Update existing lab result with new attachments
        const updatePayload = {
          form: {
            ...existingLabResult.form,
            attachments: [...(existingLabResult.form?.attachments || []), ...files],
          },
        };

        await updateLabResult(existingLabResult._id || existingLabResult.id, updatePayload);
        toast.success("Scan files added to existing lab result successfully.");
      } else {
        // Create new lab result with proper patient info
        const payload = {
          form: {
            attachments: files,
          },
          sonographerId: user?.id,
        };

        // Add patient identification based on type
        if (patientType === "dependant") {
          payload.patientId = patient?.id || patient?._id;
          payload.dependantId = dependantId;
        } else if (patientType === "opd") {
          payload.patientId = opdPatientId || patientId;
          payload.opdPatientId = opdPatientId || patientId;
        } else {
          payload.patientId = patient?.id || patient?._id;
          if (patient?.dependantId) {
            payload.dependantId = patient.dependantId;
          }
        }

        await createLabResult(targetId, payload);
        toast.success("Scan uploaded successfully.");
      }

      try {
        await refreshScanResult(targetId);
      } catch (error) {
        console.warn("Scan file uploaded but refreshed result details could not be loaded:", error);
      }

      // Show success state instead of navigating
      setUploadSuccess(true);
      setFiles([]);
    } catch (error) {
      console.error("SonographerIncomingDetails: submit error", error);
      toast.error(error?.response?.data?.message || "Failed to submit scan.");
    } finally {
      setSubmitting(false);
    }
  };

  // Marks this specific radiology investigation as completed — does not
  // move the patient anywhere, just closes out this particular order.
  const handleComplete = async () => {
    if (actionLoading) return;
    try {
      setActionLoading(true);

      if (investigation?._id) {
        const completionResponse = await updateInvestigation(investigation._id, { status: 'completed' });
        const completedInvestigation = completionResponse?.data?.data || completionResponse?.data || completionResponse;
        const completedAt = completedInvestigation?.completedAt || new Date().toISOString();
        const completedId = investigation._id || investigation.id;
        setInvestigation((current) => ({ ...current, ...completedInvestigation, status: 'completed', completedAt }));
        
        if (patientType === 'opd' && opdPatientId) {
          try {
            await updateOpdPatient(opdPatientId, { status: 'completed' });
          } catch (e) {
            console.warn("Failed to update OPD patient status:", e);
          }
        }

        toast.success("Investigation marked as completed!");
        setRadiologyHistory((prev) =>
          prev.map((inv) => (
            String(inv._id || inv.id) === String(completedId)
              ? { ...inv, ...completedInvestigation, status: 'completed', completedAt }
              : inv
          ))
        );
        if (existingLabResult) {
          setScanResultsByInvestigationId((current) => ({
            ...current,
            [String(completedId)]: existingLabResult,
          }));
        } else {
          try {
            await refreshScanResult(completedId);
          } catch (error) {
            console.warn("Scan completed but its result details could not be loaded:", error);
          }
        }

        if (patientType === 'opd') {
          navigate('/dashboard/sonographer/incoming');
          return;
        }
      } else {
        toast.error("Investigation ID not found");
      }
    } catch (error) {
      console.error("Complete investigation error:", error);
      toast.error("Failed to mark investigation as completed");
    } finally {
      setActionLoading(false);
    }
  };

  const proceedSendPatient = async (targetStatus) => {
    try {
      setActionLoading(true);
      setShowPendingModal(false);

      if (patientType === "opd" && opdPatientId) {
        await updateOpdPatient(opdPatientId, { status: targetStatus });
      } else if (patientType === "dependant" && dependantId) {
        await updateDependantStatus(dependantId, { status: targetStatus });
      } else if (patient?.id) {
        await updatePatientStatus(patient.id || patient._id, { status: targetStatus });
      }

      toast.success("Patient routed successfully!");
      navigate('/dashboard/sonographer/incoming');
    } catch (error) {
      console.error("Send patient error:", error);
      toast.error("Failed to route patient");
    } finally {
      setActionLoading(false);
    }
  };

  // Routes the patient/dependant/OPD patient to the doctor's queue
  const handleSendToDoctor = async () => {
    try {
      setActionLoading(true);

      const effectiveInvestigationId = investigation?._id || investigation?.id;

      let pendingInvestigations = [];
      try {
        if (patientType === "opd" && opdPatientId) {
          const res = await getInvestigationRequestByOpdPatientId(opdPatientId);
          const list = Array.isArray(res) ? res : (res?.data ?? []);
          pendingInvestigations = list.filter(inv => inv.status !== 'completed' && String(inv._id || inv.id) !== String(effectiveInvestigationId));
        } else if (patient?.id || patientId) {
          const res = await getInvestigationByPatientId(patient?.id || patientId);
          const list = Array.isArray(res) ? res : (res?.data ?? []);
          pendingInvestigations = list.filter(inv => {
            const isMatch = patientType === "dependant"
              ? String(inv.dependantId) === String(dependantId)
              : !inv.dependantId;
            return isMatch && inv.status !== 'completed' && String(inv._id || inv.id) !== String(effectiveInvestigationId);
          });
        }

        const today = new Date();
        const pendingToday = pendingInvestigations.filter(inv => {
          if (!inv.createdAt) return false;
          const invDate = new Date(inv.createdAt);
          return invDate.getDate() === today.getDate() && 
                 invDate.getMonth() === today.getMonth() && 
                 invDate.getFullYear() === today.getFullYear();
        });

        if (pendingToday.length > 0) {
          setPendingInvestigationsList(pendingToday);
          setShowPendingModal(true);
          setActionLoading(false);
          return;
        }
      } catch (err) {
        console.warn("Failed to check pending investigations:", err);
      }

      await proceedSendPatient(PATIENT_STATUS.SONOGRAPHY);
    } catch (error) {
      console.error("Send to doctor error:", error);
      toast.error("Failed to process request");
      setActionLoading(false);
    }
  };
    const isInvestigationCompleted = String(investigation?.status || '').toLowerCase() === 'completed';


  const openPreview = async (file) => {
    setPreviewFile(file);
    setShowPreview(true);
    setDocPreviewHtml(null);

    const isWord = file.name.toLowerCase().endsWith(".docx") || file.name.toLowerCase().endsWith(".doc");
    if (isWord) {
      setDocPreviewLoading(true);
      try {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        setDocPreviewHtml(result.value);
      } catch (err) {
        console.error("Word preview failed:", err);
        setDocPreviewHtml(null);
      } finally {
        setDocPreviewLoading(false);
      }
    }
  };


  const displaySubjectName = patientType === "dependant"
    ? (dependantInfo?.fullName || `${dependantInfo?.firstName || ''} ${dependantInfo?.lastName || ''}`.trim() || 'Unknown Dependant')
    : (patient?.fullName || `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || 'Unknown');

  const isViewingDependant = patientType === "dependant";
  const summarySubject = useMemo(() => {
    const subject = isViewingDependant ? (dependantInfo || {}) : (patient || {});
    const parent = isViewingDependant ? (patient || {}) : subject;

    return {
      fullName: displaySubjectName,
      gender: subject.gender || '—',
      phone: subject.phone || subject.phoneNumber || parent.phone || parent.phoneNumber || '—',
      hospitalId: parent.hospitalId || '—',
      status: subject.status || parent.status || 'Unknown',
      dob: subject.dob || subject.dateOfBirth || subject.birthDate,
      cardType: subject.cardType || parent.cardType || 'personal',
      familyName: subject.familyName || parent.familyName || subject.lastName || parent.lastName,
      companyName: subject.companyName || parent.companyName,
      hmos: Array.isArray(parent.hmos)
        ? parent.hmos.filter((h) => isViewingDependant ? h.dependantId === dependantId : !h.dependantId)
        : [],
      relationshipType: subject.relationshipType,
    };
  }, [dependantId, dependantInfo, displaySubjectName, isViewingDependant, patient]);

  return (
    <SonographerLayout>
      {loading && <KolakLoader fullscreen />}

      <div className="space-y-6 min-w-0">
          <div className="mb-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="bg-primary/10 p-3 rounded-full text-primary">
                  <FaXRay className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-base-content">
                    {existingLabResult ? "Add Scan Files" : "Upload Sonography Scan"}
                  </h1>
                  <p className="text-sm sm:text-base text-base-content/70">
                    {existingLabResult ? "Add additional scan files to existing lab result." : "Upload scan file for the selected patient."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn btn-ghost btn-sm" onClick={() => navigate('/dashboard/sonographer/incoming')}>
                  <FaArrowLeft className="w-4 h-4 mr-1" /> Back
                </button>
                <SendPatientModal
                  patientId={patient?.id || patientId}
                  patient={patient}
                  defaultDependantId={dependantId}
                  lockSubject
                  isOpdPatient={patientType === 'opd'}
                  onUpdated={() => navigate('/dashboard/sonographer/incoming')}
                  allowedRoles={
                    patientType === 'opd'
                      ? ['medical-laboratory', 'labtechnician']
                      : ['doctor', 'medical-director', 'medical-laboratory', 'labtechnician']
                  }
                />
              </div>
            </div>

            {pendingLabCount > 0 && (
              <div className="alert alert-warning shadow-sm rounded-xl py-3 px-4 mb-4 flex items-center gap-3">
                <span className="text-2xl">⚠️</span>
                <span className="text-sm text-warning-content font-medium">This patient has <strong>{pendingLabCount}</strong> pending laboratory test request(s).</span>
              </div>
            )}
          </div>
           <PatientDetailsCard
                patient={patient}
             subject={isViewingDependant ? dependantInfo : patient}
                summarySubject={summarySubject}
                isViewingDependant={isViewingDependant}
              />

          <ConsultationAntenatalHistory
            patientId={patient?.id || patient?._id || patientId}
            patient={patient}
            subject={isViewingDependant ? dependantInfo : patient}
            dependantId={dependantId}
            enabled={Boolean(patient) && patientType !== "opd"}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 space-y-6">
              {/* Ordered Tests / Current Order Card */}
              <div className="card bg-base-100 shadow-sm border border-base-200 rounded-2xl">
                <div className="card-body">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="card-title text-base flex items-center gap-2">
                      <FaXRay className="w-4 h-4 text-primary" />
                      Ordered Tests
                    </h2>
                    {investigation && (
                      <span className={`badge badge-sm uppercase font-semibold ${investigationStatusBadge(investigation.status)}`}>
                        {String(investigation.status || 'requested').replace(/_/g, ' ')}
                      </span>
                    )}
                  </div>

                  {loading ? (
                    <div className="py-6 flex justify-center">
                      <KolakLoader />
                    </div>
                  ) : !investigation ? (
                    <p className="text-sm text-base-content/50 italic py-2">
                      No active radiology request found for {displaySubjectName}.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {/* Meta information */}
                      <div className="text-xs space-y-1.5 bg-base-200/50 p-3 rounded-xl border border-base-200">
                        <div className="flex justify-between items-center">
                          <span className="text-base-content/60 font-medium">Doctor:</span>
                          <span className="font-semibold text-base-content text-right truncate ml-2">
                            {investigation.doctorName || (investigation.doctor ? `${investigation.doctor.firstName || ''} ${investigation.doctor.lastName || ''}`.trim() : '—')}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-base-content/60 font-medium">Priority:</span>
                          <span className={`badge badge-xs uppercase font-bold ${
                            String(investigation.priority).toLowerCase() === 'emergency' ? 'badge-error' :
                            String(investigation.priority).toLowerCase() === 'urgent' ? 'badge-warning' : 'badge-ghost'
                          }`}>
                            {investigation.priority || 'Normal'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-base-content/60 font-medium">Ordered:</span>
                          <span className="text-base-content/70">
                            {investigation.createdAt ? formatNigeriaDateTime(investigation.createdAt) : '—'}
                          </span>
                        </div>
                      </div>

                      {/* List of ordered tests with paid status */}
                      <div className="space-y-2">
                        <p className="text-xs uppercase font-bold tracking-wider text-base-content/50">
                          Tests ({investigation.tests?.length || 0})
                        </p>
                        <div className="space-y-2">
                          {(investigation.tests || []).map((t, idx) => {
                            const testName = typeof t === 'object' ? (t.name || t.code) : t;
                            return (
                              <div
                                key={idx}
                                className="flex items-center justify-between p-2.5 rounded-xl border border-base-200 bg-base-100 shadow-xs gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                                  <span className="text-sm font-medium text-base-content truncate capitalize">
                                    {testName}
                                  </span>
                                </div>
                                <div className="shrink-0">
                                  {renderTestPaymentBadge(t, "sm")}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Unpaid notice if any test is unpaid */}
                      {investigation.tests?.some(t => {
                        const isPaid = typeof t === 'object' ? (t.isPaid || t.paymentStatus === 'paid' || t.isCleared) : false;
                        const hmoStatus = typeof t === 'object' ? t.hmoStatus : null;
                        return !isPaid && !hmoStatus;
                      }) && (
                        <div className="alert alert-warning py-2.5 px-3 rounded-xl text-xs flex items-center gap-2">
                          <span className="text-base shrink-0">⚠️</span>
                          <span>Unpaid test(s) found. Check payment status with cashier.</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Radiology History */}
              <div className="card bg-base-100 shadow-sm border border-base-200 rounded-2xl">
                <div className="card-body">
                  <h2 className="card-title text-base flex items-center gap-2">
                    <FaHistory className="w-4 h-4 text-base-content/60" />
                    Radiology History
                  </h2>
                  {loading ? (
                    <div className="py-6 flex justify-center">
                      <KolakLoader />
                    </div>
                  ) : radiologyHistory.length === 0 ? (
                    <p className="text-sm text-base-content/50 italic py-2">No prior radiology orders for {displaySubjectName}.</p>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {radiologyHistory.map((inv) => {
                        const invId = String(inv._id || inv.id);
                        const isCurrent = invId === String(investigation?._id || investigation?.id);
                        const isCompleted = String(inv.status || '').toLowerCase() === 'completed';
                        const scanResult = scanResultsByInvestigationId[invId];
                        const resultFiles = getResultAttachments(scanResult);
                        const canUpdateResult = isCompleted && isScanResultEditable(inv);
                        return (
                          <div
                            key={invId}
                            onClick={() => {
                              if (invId !== String(investigation?._id || investigation?.id)) {
                                setInvestigation(inv);
                                setFiles([]);
                                setUploadSuccess(false);
                                setExistingLabResult(null);
                                getScanResultForInvestigation(invId).then(existing => {
                                  if (existing) setExistingLabResult(existing);
                                }).catch((error) => console.warn("Could not load scan result:", error));
                              }
                            }}
                            className={`p-3 rounded-lg border ${isCurrent ? 'border-primary bg-primary/5 shadow-sm' : 'border-base-200 bg-base-100'} ${!isCurrent ? 'cursor-pointer hover:border-primary/50 hover:bg-base-100/80 transition-colors' : ''} ${isCompleted ? 'opacity-70' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className={`badge badge-sm ${investigationStatusBadge(inv.status)}`}>
                                {String(inv.status || '').replace(/_/g, ' ')}
                              </span>
                              {isCurrent && (
                                <span className="badge badge-outline badge-primary badge-xs">Viewing</span>
                              )}
                            </div>
                            <div className="flex flex-col gap-1.5 mb-1.5 mt-1">
                              {(inv.tests || []).map((t, i) => {
                                const testName = typeof t === 'object' ? (t.name || t.code) : t;
                                return (
                                  <div key={i} className="flex items-center justify-between bg-base-100 px-2 py-1 rounded border border-base-200 gap-2">
                                    <span className="text-xs text-base-content/80 capitalize truncate">{testName}</span>
                                    {renderTestPaymentBadge(t, "xs")}
                                  </div>
                                );
                              })}
                            </div>
                            <p className="text-xs text-base-content/50">
                              Ordered {inv.createdAt ? formatNigeriaDateTime(inv.createdAt) : '—'}
                            </p>
                            {isCompleted && (
                              <div
                                className="mt-3 border-t border-base-200 pt-3 space-y-2"
                                onClick={(event) => event.stopPropagation()}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-base-content/70">Scan result</span>
                                  {scanResult && (
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-xs gap-1"
                                      onClick={() => setSelectedScanResult(scanResult)}
                                    >
                                      <FaEye aria-hidden="true" />
                                      View
                                    </button>
                                  )}
                                </div>
                                {scanResultLoadingByInvestigationId[invId] ? (
                                  <p className="text-xs text-base-content/50">Loading result...</p>
                                ) : scanResultErrorsByInvestigationId[invId] ? (
                                  <p className="text-xs text-error">Could not load this scan result.</p>
                                ) : !scanResult ? (
                                  <p className="text-xs text-base-content/50">No uploaded result found.</p>
                                ) : resultFiles.length === 0 ? (
                                  <p className="text-xs text-base-content/50">No report files attached.</p>
                                ) : (
                                  <div className="space-y-2">
                                    {resultFiles.map((file, fileIndex) => {
                                      const fileId = getRecordId(file);
                                      const fileKey = `${scanResult._id || scanResult.id}:${fileId}`;
                                      return (
                                        <div
                                          key={fileKey || fileIndex}
                                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-base-100 px-2.5 py-2 border border-base-200"
                                        >
                                          <span className="text-xs text-base-content/80 truncate">
                                            {file?.filename || file?.name || `Scan report ${fileIndex + 1}`}
                                          </span>
                                          {canUpdateResult ? (
                                            <AdmissionLockGate admissionId={inv.admissionId} fallback={<span className="text-[11px] text-base-content/70 shrink-0">View only</span>}>
                                            <div className="flex items-center gap-1 shrink-0">
                                              <button
                                                type="button"
                                                className="btn btn-outline btn-error btn-xs"
                                                disabled={scanResultActionKey === fileKey}
                                                onClick={() => handleRemoveScanResultAttachment(inv, scanResult, file)}
                                              >
                                                {scanResultActionKey === fileKey
                                                  ? <span className="loading loading-spinner loading-xs" />
                                                  : "Remove"}
                                              </button>
                                              <button
                                                type="button"
                                                className="btn btn-outline btn-primary btn-xs"
                                                disabled={scanResultActionKey === fileKey}
                                                onClick={() => {
                                                  setReplacementTarget({
                                                    investigationId: invId,
                                                    resultId: scanResult._id || scanResult.id,
                                                    fileId,
                                                  });
                                                  replacementInputRef.current?.click();
                                                }}
                                              >
                                                Replace
                                              </button>
                                            </div>
                                            </AdmissionLockGate>
                                          ) : (
                                            <span className="text-[11px] text-base-content/45 shrink-0">
                                              {isCompleted ? "Update window expired" : ""}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                    {canUpdateResult && (
                                      <AdmissionLockGate admissionId={inv.admissionId}>
                                        <p className="text-[11px] text-base-content/50">
                                          Remove or replace files within 24 hours of completing the scan.
                                        </p>
                                      </AdmissionLockGate>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="card bg-base-100 shadow-sm border border-base-200 rounded-2xl">
                <div className="card-body">
                  {uploadSuccess ? (
                    // Success state - show action buttons
                    <div className="space-y-5">
                      <div className="alert alert-success rounded-xl">
                        <FaCheckCircle className="w-5 h-5" />
                        <span>Scan uploaded successfully!</span>
                      </div>

                      <div className="divider">Next Steps</div>

                      <div className="space-y-3">
                        <p className="text-sm text-base-content/70">Choose an action:</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={handleComplete}
                            disabled={actionLoading}
                            className="btn btn-warning gap-2"
                          >
                            {actionLoading ? <span className="loading loading-spinner loading-sm"></span> : <>Complete This Order</>}
                          </button>
                          {patientType !== 'opd' && (
                            <button
                              onClick={handleSendToDoctor}
                              disabled={actionLoading}
                              className="btn btn-info gap-2"
                            >
                              {actionLoading ? <span className="loading loading-spinner loading-sm"></span> : <>Send to Doctor</>}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="divider">Actions</div>

                      <div className="flex flex-col gap-3">
                        <button
                          onClick={() => setUploadSuccess(false)}
                          className="btn btn-ghost"
                        >
                          Upload More Scans
                        </button>
                      </div>
                    </div>
                    ) : isInvestigationCompleted ? (
                    // This investigation is already completed — no more uploads allowed
                    <div className="space-y-4">
                      <div className="alert alert-info rounded-xl">
                        <FaCheckCircle className="w-5 h-5" />
                        <span>This radiology order has already been completed. No further uploads are needed.</span>
                      </div>
                      <div className="flex flex-col gap-3 sm:flex-row">
                        <button
                          className="btn btn-outline w-full sm:w-auto"
                          onClick={() => navigate('/dashboard/sonographer/incoming')}
                        >
                          Back to Incoming
                        </button>
                        {patientType !== 'opd' && (
                          <button
                            onClick={handleSendToDoctor}
                            disabled={actionLoading}
                            className="btn btn-info w-full sm:w-auto gap-2"
                          >
                            {actionLoading ? <span className="loading loading-spinner loading-sm"></span> : <>Send to Doctor</>}
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    // Upload form state
                    <div className="space-y-5">
                      <h2 className="card-title">Upload Scan Files</h2>
                      {loading ? (
                        <div className="py-16 flex justify-center">
                          <div className="loading loading-spinner" />
                        </div>
                      ) : (
                        <div className="space-y-5">
                          {/* Active Investigation Order Summary */}
                          {investigation && (
                            <div className="p-4 bg-base-200/50 rounded-xl border border-base-200 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-base-content/60 flex items-center gap-1.5">
                                  <FaXRay className="text-primary w-3.5 h-3.5" /> Ordered Scan Tests ({investigation.tests?.length || 0})
                                </span>
                                <span className={`badge badge-sm font-semibold uppercase ${investigationStatusBadge(investigation.status)}`}>
                                  {String(investigation.status || 'requested').replace(/_/g, ' ')}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {(investigation.tests || []).map((t, idx) => {
                                  const testName = typeof t === 'object' ? (t.name || t.code) : t;
                                  return (
                                    <div key={idx} className="flex items-center gap-2 bg-base-100 border border-base-200 px-3 py-1.5 rounded-lg shadow-xs">
                                      <span className="text-sm font-medium capitalize text-base-content">{testName}</span>
                                      {renderTestPaymentBadge(t, "xs")}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="form-control">
                            <label className="label">
                              <span className="label-text">Choose Scan Files</span>
                            </label>
                            <input
                              type="file"
                              multiple
                              accept=".doc,.docx"
                              onChange={handleFileChange}
                              className="file-input file-input-bordered w-full"
                            />
                          <p className="text-xs text-base-content/60 mt-2">Supported: DOC, DOCX.</p>
                          </div>

                          {files.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <p className="font-semibold">Selected Files</p>
                                <p className="text-sm text-base-content/60">{files.length} file(s)</p>
                              </div>
                              <div className="max-h-56 overflow-y-auto rounded-lg border border-base-200 bg-base-200 p-3 space-y-2">
                                {files.map((file, idx) => (
                                  <div key={idx} className="flex items-center justify-between gap-3 p-3 bg-base-100 rounded-lg">
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-medium truncate">{file.name}</p>
                                      <p className="text-xs text-base-content/60">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                                    </div>
                                    <div className="flex gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openPreview(file)}
                                        className="btn btn-ghost btn-xs"
                                      >
                                        <FaEye className="w-3 h-3" />
                                      </button>
                                     <button
                                        type="button"
                                        onClick={() => removeFile(idx)}
                                        className="btn btn-ghost btn-xs"
                                      >
                                        <FaTrash className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <button
                              className={`btn btn-primary w-full sm:w-auto gap-2 ${submitting ? "loading" : ""}`}
                              onClick={handleSubmit}
                              disabled={submitting || files.length === 0}
                            >
                              <FaCheckCircle className="w-4 h-4" />
                              {submitting ? "Submitting..." : "Submit Scan"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline w-full sm:w-auto"
                              onClick={() => navigate('/dashboard/sonographer/incoming')}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

      <input
        ref={replacementInputRef}
        type="file"
        accept=".doc,.docx"
        className="hidden"
        onChange={handleReplaceScanResultAttachment}
      />
      <LabResultDetailsModal
        isOpen={Boolean(selectedScanResult)}
        onClose={() => setSelectedScanResult(null)}
        labResult={selectedScanResult}
      />

      {/* Preview Modal */}
      {showPreview && previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
          <div className="bg-base-100 rounded-2xl shadow-lg max-w-2xl w-full max-h-[90vh] overflow-auto">
            <div className="p-4 border-b border-base-200 flex items-center justify-between sticky top-0 bg-base-100">
              <h3 className="text-lg font-semibold">{previewFile.name}</h3>
              <button
                onClick={() => setShowPreview(false)}
                className="btn btn-ghost btn-sm btn-circle"
              >
                <FaTimes className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 flex justify-center">
              {previewFile.type.startsWith('image/') ? (
                <img
                  src={URL.createObjectURL(previewFile)}
                  alt={previewFile.name}
                  className="max-w-full h-auto rounded-lg"
                />
              ) : docPreviewLoading ? (
                <div className="py-10 flex flex-col items-center gap-2">
                  <span className="loading loading-spinner loading-md" />
                  <p className="text-sm text-base-content/60">Rendering document…</p>
                </div>
              ) : docPreviewHtml ? (
                <div
                  className="prose prose-sm max-w-full w-full max-h-[60vh] overflow-y-auto text-left px-2"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(docPreviewHtml) }}
                />
              ) : (
                <div className="text-center py-10">
                  <FaFileWord className="w-10 h-10 text-primary/50 mx-auto mb-3" />
                  <p className="text-base-content/70 font-medium">{previewFile.name}</p>
                  <p className="text-sm text-base-content/50 mt-1">
                    {(previewFile.size / 1024 / 1024).toFixed(2)} MB · Preview not available
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    {/* Pending Investigations Modal */}
    {showPendingModal && (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
        <div className="bg-base-100 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
          <div className="p-5 border-b border-base-200 flex justify-between items-center bg-base-100">
            <h3 className="font-bold text-lg text-warning flex items-center gap-2">
              <span className="text-xl">⚠️</span> Pending Investigations Found
            </h3>
            <button onClick={() => setShowPendingModal(false)} className="btn btn-ghost btn-sm btn-circle">
              <FaTimes />
            </button>
          </div>
          
          <div className="p-5 overflow-y-auto">
            <p className="text-sm text-base-content/80 mb-4">
              This patient still has the following pending or in-progress investigations requested today. Are you sure you want to send them back to the doctor now?
            </p>
            
            <div className="space-y-3 mb-2">
              {pendingInvestigationsList.map(inv => (
                <div key={inv._id || inv.id} className="p-3 bg-base-200/50 rounded-lg border border-base-200">
                  <div className="flex justify-between items-start mb-2">
                    <span className="badge badge-primary badge-sm uppercase text-[10px] font-bold">
                      {inv.type || 'Unknown Type'}
                    </span>
                    <span className="text-xs text-base-content/50">
                      {inv.createdAt ? formatNigeriaDateTime(inv.createdAt) : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(inv.tests || []).map((t, idx) => (
                      <span key={idx} className="badge badge-ghost badge-sm bg-base-100">
                        {typeof t === 'object' ? (t.name || t.code) : t}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between items-center">
                     <span className="text-xs font-medium text-base-content/70">
                       Status: <span className="uppercase text-[10px] font-bold text-warning">{String(inv.status || '').replace(/_/g, ' ')}</span>
                     </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 border-t border-base-200 bg-base-50 flex flex-wrap justify-end gap-3">
            <button 
              onClick={() => setShowPendingModal(false)} 
              className="btn btn-ghost"
            >
              Cancel
            </button>
            <button 
              onClick={() => proceedSendPatient(PATIENT_STATUS.AWAITING_LAB)} 
              className="btn btn-primary"
            >
              Send to Lab
            </button>
            <button 
              onClick={() => proceedSendPatient(PATIENT_STATUS.SONOGRAPHY)} 
              className="btn btn-info"
            >
              Send to Doctor
            </button>
          </div>
        </div>
      </div>
    )}
        <WhatChanged
          patientId={patientType === 'opd' ? undefined : patientId}
          dependantId={dependantId}
          opdPatientId={patientType === 'opd' ? opdPatientId || patientId : undefined}
        />
      </div>
    </SonographerLayout>
  );
};

export default SonographerIncomingDetails;
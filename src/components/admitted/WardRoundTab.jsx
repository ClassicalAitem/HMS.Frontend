import React, { useState, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import DOMPurify from 'dompurify'
import wardRoundApi from '@/services/api/wardRoundApi'
import { dischargeAdmission } from '@/services/api/admissionApi'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import PrescribeDrugsModal from '@/components/modals/PrescribeDrugsModal'
import OrderInvestigationModal from '@/pages/doctor/incoming/modals/OrderInvestigationModal'
import {
  createPrescriptionByWardRound,
  getPrescriptionsByWardRound,
  updatePrescription,
} from '@/services/api/prescriptionsAPI'
import { getMedicationDispenseSlots } from '@/services/api/dispensesAPI'
import {
  createInvestigationRequestByWardRound,
  getInvestigationRequestsByWardRound,
} from '@/services/api/investigationRequestAPI'
import { getLabResults } from '@/services/api/labResultsAPI'
import { LabResultDetailsModal } from '@/components/modals'
import {
  FaNotesMedical,
  FaPrescriptionBottleAlt,
  FaFlask,
  FaSignOutAlt,
  FaHistory,
  FaUserMd,
  FaUserNurse,
  FaCheckCircle,
  FaExclamationTriangle,
  FaTrashAlt,
  FaXRay,
  FaChevronDown,
  FaChevronUp,
  FaBed,
  FaClinicMedical,
  FaFilePrescription,
  FaVial,
  FaInfoCircle,
  FaEye,
  FaTimes,
  FaDownload,
  FaFileWord,
  FaEdit,
  FaSave,
} from 'react-icons/fa'
import mammoth from 'mammoth'

const WARD_ROUND_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000

const toDataUrl = (file) => {
  if (!file?.data) return null;
  if (typeof file.data === "string") {
    return file.data.startsWith("data:") || file.data.startsWith("http") ? file.data : `data:${file.mimetype};base64,${file.data}`;
  }
  if (file.data instanceof Uint8Array || file.data instanceof ArrayBuffer) {
    const arr = file.data instanceof ArrayBuffer ? new Uint8Array(file.data) : file.data;
    const binary = Array.from(arr).map((b) => String.fromCharCode(b)).join("");
    return `data:${file.mimetype};base64,${btoa(binary)}`;
  }
  if (file.data?.type === "Buffer" && Array.isArray(file.data.data)) {
    const binary = file.data.data.map((b) => String.fromCharCode(b)).join("");
    return `data:${file.mimetype};base64,${btoa(binary)}`;
  }
  return null;
};

const downloadFile = (file, fallbackName) => {
  const url = toDataUrl(file);
  if (!url) return;
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name || file.filename || fallbackName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};

const getId = (value) => {
  if (!value) return ''
  if (typeof value === 'string') return value
  return value._id || value.id || ''
}

const WardRoundTab = ({
  patientId,
  dependantId,
  admission,
  consultationId,
  isDoctor = false,
  isNurse = false,
  canEditWardRound = false,
  onRoundSaved,
}) => {
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({
    note: '',
    dischargeNote: '',
    isDischargeRound: false,
  })
  const [saving, setSaving] = useState(false)
  const [showDischargeConfirm, setShowDischargeConfirm] = useState(false)

  // Modals and queue state
  const [isPrescribeOpen, setIsPrescribeOpen] = useState(false)
  const [isOrderLabsOpen, setIsOrderLabsOpen] = useState(false)
  const [inlineMedications, setInlineMedications] = useState([])
  const [inlineInvestigationOrders, setInlineInvestigationOrders] = useState([])

  // Related data (prescriptions, investigations, ward rounds)
  const [relatedData, setRelatedData] = useState({
    prescriptions: [],
    investigations: [],
    prescriptionsMap: {},
    investigationsMap: {},
    wardRounds: [],
  })
  const [loadingRelated, setLoadingRelated] = useState(false)

  const [selectedRound, setSelectedRound] = useState(null)
  const [medicationDispenseSlots, setMedicationDispenseSlots] = useState([])
  const [dispenseLookupFailed, setDispenseLookupFailed] = useState(false)
  const [editingRoundId, setEditingRoundId] = useState(null)
  const [editNote, setEditNote] = useState('')
  const [editDischargeNote, setEditDischargeNote] = useState('')
  const [editIsDischargeRound, setEditIsDischargeRound] = useState(false)
  const [editPrescriptions, setEditPrescriptions] = useState([])
  const [savingRoundEdit, setSavingRoundEdit] = useState(false)

  // Test Results Modal State
  const [showResultsModal, setShowResultsModal] = useState(false)
  const [selectedResultFiles, setSelectedResultFiles] = useState([])
  const [selectedLabResultId, setSelectedLabResultId] = useState(null)
  const [resultLoading, setResultLoading] = useState(false)
  const [previewFile, setPreviewFile] = useState(null)
  const [showPreview, setShowPreview] = useState(false)
  const [docPreviewHtml, setDocPreviewHtml] = useState(null)
  const [docPreviewLoading, setDocPreviewLoading] = useState(false)

  const handleViewResult = async (inv) => {
    try {
      const invId = inv._id || inv.id;
      setResultLoading(true)
      const res = await getLabResults({ investigationRequestId: invId })
      const results = Array.isArray(res?.data) ? res.data : (res?.data ? [res.data] : [])
      const existing = results.find(lr => lr.investigationRequestId === invId || lr.investigationId === invId)
      
      if (existing) {
        const labResultId = existing._id || existing.id
        const isMedicalDirector = location.pathname.startsWith('/dashboard/medical-director/')
        const isDoctor = location.pathname.startsWith('/dashboard/doctor/')
        const isNurse = location.pathname.startsWith('/dashboard/nurse/')
        const hasFullDetailsRoute = isMedicalDirector || isDoctor || isNurse

        if (hasFullDetailsRoute && labResultId) {
          const route = isMedicalDirector
            ? '/dashboard/medical-director/labResults'
            : isNurse
              ? '/dashboard/nurse/labResults'
              : '/dashboard/doctor/labResults'
          navigate(`${route}/${labResultId}`)
        } else if (String(inv.type || '').toLowerCase() === 'radiology' || String(inv.type || '').toLowerCase() === 'scan') {
          if (existing.form?.attachments?.length > 0) {
            setSelectedResultFiles(existing.form.attachments)
            setShowResultsModal(true)
          } else {
            toast.error("No uploaded scans found for this request.")
          }
        } else {
          setSelectedLabResultId(existing._id || existing.id)
        }
      } else {
        toast.error("No results found for this request.")
      }
    } catch (e) {
      console.error(e)
      toast.error("Failed to load result.")
    } finally {
      setResultLoading(false)
    }
  }

  const openPreview = async (file) => {
    setPreviewFile(file);
    setShowPreview(true);
    setDocPreviewHtml(null);

    const isWord = (file.name || file.filename || '').toLowerCase().endsWith(".docx") || (file.name || file.filename || '').toLowerCase().endsWith(".doc");
    if (isWord) {
      setDocPreviewLoading(true);
      try {
        const dataUrl = toDataUrl(file);
        if (dataUrl) {
           const base64 = dataUrl.split(',')[1];
           const binaryStr = atob(base64);
           const len = binaryStr.length;
           const bytes = new Uint8Array(len);
           for (let i = 0; i < len; i++) {
             bytes[i] = binaryStr.charCodeAt(i);
           }
           const result = await mammoth.convertToHtml({ arrayBuffer: bytes.buffer });
           setDocPreviewHtml(result.value);
        }
      } catch (err) {
        console.error("Word preview failed:", err);
      } finally {
        setDocPreviewLoading(false);
      }
    }
  };

  // Ensure effective consultation ID is always a string, never an object
  const effectiveConsultationId = useMemo(() => {
    const fromProps = typeof consultationId === 'object'
      ? consultationId?._id || consultationId?.id
      : consultationId
    const fromAdmConsultationId = typeof admission?.consultationId === 'object'
      ? admission?.consultationId?._id || admission?.consultationId?.id
      : admission?.consultationId
    const fromAdmConsultation = typeof admission?.consultation === 'object'
      ? admission?.consultation?._id || admission?.consultation?.id
      : admission?.consultation
    return fromProps || fromAdmConsultationId || fromAdmConsultation || null
  }, [consultationId, admission])

  const admissionId = admission?._id || admission?.id || null

  const fetchRelated = async () => {
    if (!effectiveConsultationId && !admissionId && !patientId) return
    try {
      setLoadingRelated(true)
      setRelatedData({
        prescriptions: [],
        investigations: [],
        prescriptionsMap: {},
        investigationsMap: {},
        wardRounds: [],
      })
      setSelectedRound(null)
      setDispenseLookupFailed(false)
      if (admissionId) {
        try {
          const dispenseRes = await getMedicationDispenseSlots(admissionId)
          const dispenseData = dispenseRes?.data?.data ?? dispenseRes?.data ?? dispenseRes ?? []
          setMedicationDispenseSlots(Array.isArray(dispenseData) ? dispenseData : [])
        } catch (dispenseError) {
          console.error('Failed to check ward-round medication dispensing:', dispenseError)
          setMedicationDispenseSlots([])
          setDispenseLookupFailed(true)
        }
      } else {
        setMedicationDispenseSlots([])
        setDispenseLookupFailed(true)
      }

      let rounds = []
      let relatedPrescriptions = []
      let relatedInvestigations = []
      const belongsToSubject = (record) => {
        const recordDependantId = getId(record?.dependantId || record?.dependant)
        return dependantId
          ? recordDependantId === String(dependantId)
          : !recordDependantId
      }

      if (effectiveConsultationId) {
        try {
          const res = await wardRoundApi.getWardRoundRelatedByConsultation(
            effectiveConsultationId,
            admissionId ? { admissionId } : {}
          )
          const data = res?.data ?? res ?? {}
          if (Array.isArray(data.wardRounds) && data.wardRounds.length > 0) {
            rounds = data.wardRounds.filter(belongsToSubject)
          }
          if (Array.isArray(data.prescriptions)) {
            relatedPrescriptions = data.prescriptions.filter(belongsToSubject)
          }
          if (Array.isArray(data.investigations)) {
            relatedInvestigations = data.investigations.filter(belongsToSubject)
          }
        } catch (cErr) {
          console.warn('Consultation related fetch fallback', cErr)
        }
      }

      if (rounds.length === 0 && patientId) {
        try {
          const res = await wardRoundApi.getWardRoundsByPatient(
            patientId,
            dependantId ? { dependantId } : {}
          )
          const data = res?.data ?? res ?? []
          rounds = Array.isArray(data) ? data.filter(belongsToSubject) : []
        } catch (pErr) {
          console.warn('Patient rounds fetch error', pErr)
        }
      }

      // Sort rounds newest first
      const sorted = [...rounds].sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      )

      // Fetch prescriptions and investigations for each ward round one by one!
      const prescriptionsMap = {}
      const investigationsMap = {}

      await Promise.all(
        sorted.map(async (round) => {
          const rId = String(round.id || round._id)
          if (!rId) return
          try {
            const [rxRes, invRes] = await Promise.all([
              getPrescriptionsByWardRound(rId).catch(() => null),
              getInvestigationRequestsByWardRound(rId).catch(() => null),
            ])
            const rxData = rxRes?.data?.data ?? rxRes?.data ?? rxRes ?? []
            const invData = invRes?.data?.data ?? invRes?.data ?? invRes ?? []
            prescriptionsMap[rId] = Array.isArray(rxData) ? rxData : []
            investigationsMap[rId] = Array.isArray(invData) ? invData : []
          } catch (roundErr) {
            console.warn(`Error loading orders for round ${rId}`, roundErr)
          }
        })
      )

      setRelatedData({
        prescriptions: relatedPrescriptions,
        investigations: relatedInvestigations,
        prescriptionsMap,
        investigationsMap,
        wardRounds: sorted,
      })

      // By default, do not select any round
      if (sorted.length > 0) {
        // const newestId = String(sorted[0]?.id || sorted[0]?._id)
      }
    } catch (err) {
      console.warn('Failed to load related records', err)
    } finally {
      setLoadingRelated(false)
    }
  }

  useEffect(() => {
    fetchRelated()
  }, [effectiveConsultationId, admissionId, patientId, dependantId])

  const handleChange = (e) => {
    const { name, type, checked, value } = e.target
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const handleRoundClick = (round) => {
    setSelectedRound(round)
  }

  const handlePreSubmit = (e) => {
    e.preventDefault()
    const totalMedications = inlineMedications.length
    const totalOrders = inlineInvestigationOrders.length
    const hasContent = form.note.trim() || totalMedications > 0 || totalOrders > 0
    if (!hasContent) {
      return toast.error('Add a clinical note, prescribe drugs, or order investigations before saving')
    }
    if (form.isDischargeRound) {
      setShowDischargeConfirm(true)
    } else {
      executeSubmit()
    }
  }

  const executeSubmit = async () => {
    setSaving(true)
    setShowDischargeConfirm(false)
    try {
    
      const resolvedWardId =
        typeof admission?.wardId === 'object'
          ? admission.wardId?._id || admission.wardId?.id
          : admission?.wardId

      // Step 1: Create the Ward Round note
      const roundPayload = {
        ...(patientId ? { patientId } : {}),
        ...(dependantId ? { dependantId } : {}),
        ...(effectiveConsultationId ? { consultationId: effectiveConsultationId } : {}),
        ...(admissionId ? { admissionId } : {}),
        ...(resolvedWardId ? { wardId: resolvedWardId } : {}),
        note: form.note.trim(),
        ...(form.dischargeNote?.trim() ? { dischargeNote: form.dischargeNote.trim() } : {}),
        isDischargeRound: Boolean(form.isDischargeRound),
      }

      const res = await wardRoundApi.createWardRound(roundPayload)
      const createdRound = res?.data ?? res
      const roundId = createdRound?.id || createdRound?._id

      if (!roundId) {
        throw new Error('Ward round was created but no ID was returned.')
      }

      // Step 2: Create queued prescriptions using createPrescriptionByWardRound with that roundId
      if (inlineMedications.length > 0) {
        try {
          await createPrescriptionByWardRound(roundId, {
            patientId,
            ...(dependantId ? { dependantId } : {}),
            consultationId: effectiveConsultationId,
            admissionId: admissionId || undefined,
            medications: inlineMedications,
            status: 'pending',
          })
        } catch (rxErr) {
          console.error('Failed to create prescription by ward round:', rxErr)
          toast.error('Ward round created, but prescription creation failed.')
        }
      }

      // Step 3: Create queued lab/radiology orders using createInvestigationRequestByWardRound with that roundId
      if (inlineInvestigationOrders.length > 0) {
        for (const order of inlineInvestigationOrders) {
          try {
            await createInvestigationRequestByWardRound(roundId, {
              patientId,
              ...(dependantId ? { dependantId } : {}),
              consultationId: effectiveConsultationId,
              admissionId: admissionId || undefined,
              type: order.type || 'lab',
              priority: order.priority || 'normal',
              tests: order.tests,
            })
          } catch (invErr) {
            console.error('Failed to create investigation request by ward round:', invErr)
            toast.error('Ward round created, but lab/radiology order creation failed.')
          }
        }
      }

      toast.success(
        form.isDischargeRound
          ? 'Ward round saved! Patient is cleared for discharge. The nursing team will finalize discharge.'
          : 'Ward round saved with all queued prescriptions and lab orders created'
      )

      setForm({ note: '', dischargeNote: '', isDischargeRound: false })
      setInlineMedications([])
      setInlineInvestigationOrders([])
      await fetchRelated()
      if (onRoundSaved) onRoundSaved()
    } catch (err) {
      console.error('Ward round submission error:', err)
      toast.error(
        err?.response?.data?.error || err?.response?.data?.message || 'Failed to save ward round'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleClearDraft = () => {
    if (form.note.trim() || inlineMedications.length > 0 || inlineInvestigationOrders.length > 0) {
      if (window.confirm('Are you sure you want to discard your draft note and queued orders?')) {
        setForm({ note: '', dischargeNote: '', isDischargeRound: false })
        setInlineMedications([])
        setInlineInvestigationOrders([])
        toast.info('Draft cleared')
      }
    }
  }

  // Sorted list of past rounds (newest first)
  const sortedRounds = useMemo(() => {
    return [...(relatedData.wardRounds || [])].sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    )
  }, [relatedData.wardRounds])

  // Helper to find prescriptions linked to a given round
  const getRoundPrescriptions = (round) => {
    if (!round) return []
    const roundId = String(round.id || round._id || '')
    const fromMap = relatedData.prescriptionsMap?.[roundId]
    if (Array.isArray(fromMap)) return fromMap

    return (relatedData.prescriptions || []).filter(
      (p) => p.wardRoundId && String(p.wardRoundId) === roundId
    )
  }

  // Helper to find investigations linked to a given round
  const getRoundInvestigations = (round) => {
    if (!round) return []
    const roundId = String(round.id || round._id || '')
    const fromMap = relatedData.investigationsMap?.[roundId]
    if (Array.isArray(fromMap)) return fromMap

    return (relatedData.investigations || []).filter(
      (inv) => inv.wardRoundId && String(inv.wardRoundId) === roundId
    )
  }

  const isWardRoundEditable = (round) => {
    const createdAt = new Date(round?.createdAt || '').getTime()
    const now = Date.now()
    return Number.isFinite(createdAt) && now >= createdAt && now - createdAt <= WARD_ROUND_EDIT_WINDOW_MS
  }

  const isPrescriptionDispensed = (prescription) => {
    const prescriptionId = getId(prescription)
    if (!prescriptionId || dispenseLookupFailed) return true

    return (
      medicationDispenseSlots.some((dispense) => getId(dispense.prescriptionId) === prescriptionId) ||
      (prescription.medications || []).some(
        (medication) => String(medication.dispensedStatus || '').toLowerCase() === 'dispensed'
      )
    )
  }

  const startEditingRound = (round) => {
    if (!canEditWardRound) {
      toast.error('Only doctors can edit ward rounds.')
      return
    }
    if (!isWardRoundEditable(round)) {
      toast.error('Ward rounds can only be edited within 24 hours of creation.')
      return
    }

    const roundId = getId(round)
    setEditingRoundId(roundId)
    setEditNote(round.note || '')
    setEditDischargeNote(round.dischargeNote || '')
    setEditIsDischargeRound(Boolean(round.isDischargeRound))
    setEditPrescriptions(
      getRoundPrescriptions(round).map((prescription) => {
        const prescriptionId = getId(prescription)
        const isDispensed = isPrescriptionDispensed(prescription)
        return {
          id: prescriptionId,
          isEditable: !isDispensed,
          isDirty: false,
          lockedReason: dispenseLookupFailed
            ? 'Dispense history could not be verified, so this prescription is read-only.'
            : isDispensed
              ? 'This prescription is read-only because medication has already been dispensed.'
              : '',
          medications: (prescription.medications || []).map((medication) => {
            const dosage = String(medication.dosage || '').trim()
            const parsedDose = dosage.match(/^(\d+(?:\.\d+)?)/)?.[1]
            return {
              ...medication,
              dosageAmount: medication.dosageAmount ?? parsedDose ?? '',
              dosageUnit: medication.dosageUnit ?? dosage.replace(/^\d+(?:\.\d+)?\s*/, ''),
              frequency: medication.frequency || '',
              duration: medication.duration || '',
              instructions: medication.instructions || '',
            }
          }),
        }
      })
    )
  }

  const updateEditedMedication = (prescriptionId, medicationIndex, field, value) => {
    setEditPrescriptions((current) =>
      current.map((prescription) =>
        prescription.id !== prescriptionId
          ? prescription
          : {
              ...prescription,
              isDirty: true,
              medications: prescription.medications.map((medication, index) =>
                index === medicationIndex ? { ...medication, [field]: value } : medication
              ),
            }
      )
    )
  }

  const cancelEditingRound = () => {
    setEditingRoundId(null)
    setEditPrescriptions([])
  }

  const closeSelectedRound = () => {
    if (editingRoundId && !window.confirm('Discard your ward-round edits?')) return
    cancelEditingRound()
    setSelectedRound(null)
  }

  const saveWardRoundEdit = async (round) => {
    const roundId = getId(round)
    if (!roundId || savingRoundEdit) return
    if (!canEditWardRound) {
      toast.error('Only doctors can edit ward rounds.')
      cancelEditingRound()
      return
    }
    if (!isWardRoundEditable(round)) {
      toast.error('This ward round is outside the 24-hour editing window.')
      cancelEditingRound()
      return
    }

    const changedPrescriptions = editPrescriptions.filter(
      (prescription) => prescription.isEditable && prescription.isDirty
    )
    for (const prescription of changedPrescriptions) {
      const hasInvalidMedication = prescription.medications.some(
        (medication) =>
          !String(medication.drugName || '').trim() ||
          !String(medication.frequency || '').trim() ||
          !Number.isFinite(Number(medication.dosageAmount)) ||
          Number(medication.dosageAmount) <= 0
      )
      if (hasInvalidMedication) {
        toast.error('Each medication needs a name, dose, and frequency.')
        return
      }
    }

    setSavingRoundEdit(true)
    try {
      for (const prescription of changedPrescriptions) {
        const medications = prescription.medications.map((medication) => ({
          ...medication,
          dosageAmount: Number(medication.dosageAmount),
          dosage: `${medication.dosageAmount} ${medication.dosageUnit || ''}`.trim(),
        }))
        await updatePrescription(prescription.id, { medications })
      }

      await wardRoundApi.updateWardRound(roundId, {
        note: editNote.trim(),
        dischargeNote: editIsDischargeRound ? editDischargeNote.trim() : '',
        isDischargeRound: editIsDischargeRound,
      })

      setSelectedRound((current) =>
        getId(current) === roundId
          ? {
              ...current,
              note: editNote.trim(),
              dischargeNote: editIsDischargeRound ? editDischargeNote.trim() : '',
              isDischargeRound: editIsDischargeRound,
            }
          : current
      )
      cancelEditingRound()
      await fetchRelated()
      toast.success('Ward round updated successfully.')
      if (onRoundSaved) onRoundSaved()
    } catch (error) {
      console.error('Failed to update ward round:', error)
      toast.error(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          'Failed to update ward round. Reload the details before trying again.'
      )
    } finally {
      setSavingRoundEdit(false)
    }
  }

  const totalInvestigationTests = useMemo(() => {
    return inlineInvestigationOrders.reduce((sum, ord) => sum + (ord.tests?.length || 0), 0)
  }, [inlineInvestigationOrders])

  const canSubmit =
    form.note.trim().length > 0 ||
    inlineMedications.length > 0 ||
    inlineInvestigationOrders.length > 0
  const isSelectedRoundEditing =
    Boolean(selectedRound) && editingRoundId === getId(selectedRound)

  return (
    <div className="space-y-6">
  
 {/* Main Active Ward Round Workspace — doctors only */}
    {isDoctor && (
      <div className="bg-base-100 p-5 sm:p-6 rounded-2xl border border-base-200 shadow-sm space-y-6">
        <form onSubmit={handlePreSubmit} className="space-y-6">
          {/* Section 1: Clinical Progress Note */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <label className="text-xs sm:text-sm font-bold text-base-content flex items-center gap-1.5">
                <FaNotesMedical className="text-primary w-4 h-4" />
                Clinical Progress & Examination Note
                
              </label>
              
            </div>

            <textarea
              name="note"
              value={form.note}
              onChange={handleChange}
              placeholder={
                isNurse
                  ? 'Enter patient current status, nurse observations, treatment tolerance, fluid balance, vitals review, complaints, and nursing care plan...'
                  : 'Enter subjective complaints, physical examination findings, treatment response, fluid balance review, and plan for today...'
              }
              className="textarea textarea-bordered w-full h-32 rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary leading-relaxed"
            />
          </div>

          {/* Section 2: Staged Orders Queue (Dual Card Layout) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Column A: Queued Prescriptions Card */}
            <div className="bg-base-200/30 rounded-2xl border border-base-200 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-base-300/60 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-primary/10 text-primary rounded-lg">
                    <FaPrescriptionBottleAlt className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-base-content flex items-center gap-1.5">
                      Queued Prescriptions
                      <span className="badge badge-primary badge-outline badge-xs font-bold">
                        {inlineMedications.length}
                      </span>
                    </h4>
                    <p className="text-[11px] text-base-content/60">
                      Drugs staged for creation with this ward round
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPrescribeOpen(true)}
                  className="btn btn-xs btn-primary rounded-lg gap-1 shadow-2xs"
                >
                  <FaFilePrescription className="w-3 h-3" /> Prescribe Drugs
                </button>
              </div>

              {/* Prescriptions List or Empty State */}
              {inlineMedications.length === 0 ? (
                <div className="p-6 text-center border border-dashed border-base-300 rounded-xl space-y-2 bg-base-100/50">
                  <div className="w-10 h-10 mx-auto rounded-full bg-primary/10 flex items-center justify-center text-primary">
                    <FaPrescriptionBottleAlt className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-medium text-base-content/70">
                    No medications queued yet
                  </p>
                  <p className="text-[11px] text-base-content/50 max-w-xs mx-auto">
                    Click &quot;Prescribe Drugs&quot; to calculate dosage, check stock, and add medications to this round.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsPrescribeOpen(true)}
                    className="btn btn-xs btn-outline btn-primary rounded-lg text-xs"
                  >
                    + Add Medication to Queue
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {inlineMedications.map((m, i) => (
                    <div
                      key={i}
                      className="bg-base-100 p-3 rounded-xl border border-base-300/80 shadow-2xs flex items-start justify-between gap-2 hover:border-primary/40 transition-all"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-xs text-base-content">
                            {m.drugName}
                          </span>
                          <span className="badge badge-outline badge-xs">
                            {m.dosage}
                          </span>
                          {m.availability === 'unavailable' ? (
                            <span className="badge badge-warning badge-xs">Out of Stock</span>
                          ) : (
                            <span className="badge badge-success badge-xs text-white">In Stock</span>
                          )}
                        </div>

                        <div className="text-[11px] text-base-content/70 space-y-0.5">
                          <div>
                            <span className="font-medium text-base-content/90">Regimen:</span> {m.frequency}
                          </div>
                          {m.instructions && (
                            <div className="italic text-base-content/60">
                              Instructions: {m.instructions}
                            </div>
                          )}
                          {m.lineTotal ? (
                            <div className="font-semibold text-primary text-[11px]">
                              Estimated Total: ₦{Number(m.lineTotal).toLocaleString()}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setInlineMedications((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="btn btn-ghost btn-xs text-error shrink-0 hover:bg-error/10"
                        title="Remove medication from queue"
                      >
                        <FaTrashAlt className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Column B: Queued Investigation Orders Card */}
            <div className="bg-base-200/30 rounded-2xl border border-base-200 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-base-300/60 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-primary/10 text-primary rounded-lg">
                    <FaFlask className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-base-content flex items-center gap-1.5">
                      Queued Investigations
                      <span className="badge badge-primary badge-outline badge-xs font-bold">
                        {inlineInvestigationOrders.length}
                      </span>
                    </h4>
                    <p className="text-[11px] text-base-content/60">
                     Order labs for ward round
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOrderLabsOpen(true)}
                  className="btn btn-xs btn-outline btn-primary rounded-lg gap-1 shadow-2xs"
                >
                  <FaVial className="w-3 h-3" /> Order Labs / Imaging
                </button>
              </div>

              {/* Investigations List or Empty State */}
              {inlineInvestigationOrders.length === 0 ? (
                <div className="p-6 text-center border border-dashed border-base-300 rounded-xl space-y-2 bg-base-100/50">
                  <div className="w-10 h-10 mx-auto rounded-full bg-primary/10 flex items-center justify-center text-primary">
                    <FaFlask className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-medium text-base-content/70">
                    No investigations queued yet
                  </p>
                  <p className="text-[11px] text-base-content/50 max-w-xs mx-auto">
                    Click &quot;Order Labs / Imaging&quot; to pick laboratory tests or radiology requests with priority levels.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsOrderLabsOpen(true)}
                    className="btn btn-xs btn-outline btn-primary rounded-lg text-xs"
                  >
                    + Add Investigation to Queue
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {inlineInvestigationOrders.map((order, orderIdx) => {
                    const isRadiology = order.type === 'radiology'
                    return (
                      <div
                        key={orderIdx}
                        className="bg-base-100 p-3 rounded-xl border border-base-300/80 shadow-2xs space-y-2 hover:border-primary/40 transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="badge badge-outline badge-sm font-semibold gap-1 capitalize">
                              {isRadiology ? (
                                <FaXRay className="w-2.5 h-2.5" />
                              ) : (
                                <FaFlask className="w-2.5 h-2.5" />
                              )}
                              {order.type || 'Laboratory'}
                            </span>
                            <span
                              className={`badge badge-xs uppercase font-bold tracking-wider ${
                                order.priority === 'emergency'
                                  ? 'badge-error text-white animate-pulse'
                                  : order.priority === 'urgent'
                                  ? 'badge-warning'
                                  : 'badge-ghost'
                              }`}
                            >
                              {order.priority || 'Normal'} Priority
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setInlineInvestigationOrders((prev) =>
                                prev.filter((_, i) => i !== orderIdx)
                              )
                            }
                            className="btn btn-ghost btn-xs text-error hover:bg-error/10"
                            title="Remove this order"
                          >
                            <FaTrashAlt className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {(order.tests || []).map((t, tIdx) => (
                            <span
                              key={tIdx}
                              className="badge badge-outline badge-sm text-xs gap-1 bg-base-200/50"
                            >
                              {typeof t === 'string' ? t : t.name}
                              {t.isCustom && (
                                <span className="text-warning text-[10px]" title="Custom Test">
                                  *
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Doctor Discharge Order Designation */}
          <div className="p-4 bg-base-200/40 rounded-xl border border-base-200 space-y-3">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                name="isDischargeRound"
                checked={form.isDischargeRound}
                onChange={handleChange}
                className="checkbox checkbox-warning checkbox-sm rounded-lg"
              />
              <div>
                <span className="font-bold text-xs sm:text-sm text-base-content flex items-center gap-2">
                  Clear Patient for Discharge (Doctor Discharge Recommendation)
                </span>
                <p className="text-[11px] text-base-content/60">
                  Checking this indicates to the nursing team that the patient is medically cleared for discharge. The nurse will review bills, compile reports, and finalize discharge.
                </p>
              </div>
            </label>

            {form.isDischargeRound && (
              <div className="pt-2 animate-fadeIn">
                <label className="block text-xs font-semibold text-base-content/70 mb-1">
                  Doctor's Discharge Instructions & Follow-up Plan*
                </label>
                <textarea
                  name="dischargeNote"
                  value={form.dischargeNote}
                  onChange={handleChange}
                  placeholder="Discharge condition, take-home medication regimen, wound care instructions, follow-up clinic appointment date..."
                  className="textarea textarea-bordered textarea-warning w-full h-24 rounded-xl text-xs leading-relaxed"
                  required={form.isDischargeRound}
                />
              </div>
            )}
          </div>

          {/* Section 4: Live Summary Bar & Action Controls */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-base-200">
          

            <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
              {(form.note.trim() || inlineMedications.length > 0 || inlineInvestigationOrders.length > 0) && (
                <button
                  type="button"
                  onClick={handleClearDraft}
                  disabled={saving}
                  className="btn btn-sm btn-ghost rounded-xl text-xs text-base-content/60"
                >
                  Clear Draft
                </button>
              )}

              <button
                type="submit"
                disabled={saving || !canSubmit}
                className={`btn btn-sm rounded-xl font-semibold gap-2 shadow-xs transition-all ${
                  form.isDischargeRound
                    ? 'btn-warning text-warning-content'
                    : 'btn-primary'
                }`}
              >
                {saving ? (
                  <>
                    <span className="loading loading-spinner loading-xs"></span>
                    Saving Ward Round & Orders...
                  </>
                ) : form.isDischargeRound ? (
                  <>
                    <FaSignOutAlt className="w-3.5 h-3.5" /> Save Round & Clear for Discharge
                  </>
                ) : (
                  <>
                    <FaCheckCircle className="w-3.5 h-3.5" /> Save Ward Round Notes & Orders
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
        )}

      {/* Section 5: Historical Ward Rounds Timeline & Embedded Review */}
      <div className="bg-base-100 rounded-2xl border border-base-200 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-base-200 pb-3">
          <div>
            <h3 className="font-bold text-base text-base-content flex items-center gap-2">
              <FaHistory className="text-primary w-4 h-4" />
              Ward Round Entries & Progress Log ({sortedRounds.length})
            </h3>
            <p className="text-xs text-base-content/60">
              Complete chronological record of ward assessments, prescribed medications, and ordered tests throughout this admission.
            </p>
          </div>

          {sortedRounds.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedRound(null)}
                className="btn btn-ghost btn-xs text-primary font-medium"
              >
                {selectedRound ? 'Close Details' : ''}
              </button>
            </div>
          )}
        </div>

        {loadingRelated ? (
          <div className="p-8 text-center space-y-2">
            <span className="loading loading-spinner loading-md text-primary"></span>
            <p className="text-xs text-base-content/50">Loading admission ward rounds and orders...</p>
          </div>
        ) : sortedRounds.length === 0 ? (
          <div className="p-8 text-center text-xs text-base-content/50 bg-base-200/20 rounded-xl">
            No ward round notes have been logged for this admission yet.
          </div>
        ) : (
          <div className="space-y-3">
            {sortedRounds.map((round, idx) => {
              const roundId = String(round.id || round._id || idx)
              const isNurseAuthor = round.doctor?.accountType === 'nurse'
              const clinicianName = round.doctor
                ? `${isNurseAuthor ? 'Nurse' : 'Dr.'} ${round.doctor.firstName || ''} ${
                    round.doctor.lastName || ''
                  }`.trim()
                : 'Attending Clinician'
              const roundPrescriptions = getRoundPrescriptions(round)
              const roundInvestigations = getRoundInvestigations(round)

              return (
                <div
                  key={roundId}
                  onClick={() => handleRoundClick(round)}
                  className={`rounded-xl border transition-all duration-200 cursor-pointer select-none ${
                    round.isDischargeRound
                      ? 'bg-warning/5 border-warning/30 hover:border-warning'
                      : 'bg-base-200/20 border-base-200 hover:border-primary/40'
                  }`}
                >
                  {/* Round Card Header */}
                  <div
                    className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 ${
                          isNurseAuthor
                            ? 'bg-info/10 text-info'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {isNurseAuthor ? (
                          <FaUserNurse className="w-4 h-4" />
                        ) : (
                          <FaUserMd className="w-4 h-4" />
                        )}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-base-content">
                            {clinicianName}
                          </span>
                          {Boolean(round.isDischargeRound) && (
                            <span className="badge badge-warning badge-xs font-bold gap-1">
                              <FaSignOutAlt className="w-2.5 h-2.5" /> Discharge Round
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-base-content/60">
                          {formatNigeriaDateTimeShort(round.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <div className="flex items-center gap-1.5">
                        {roundPrescriptions.length > 0 && (
                          <span className="badge badge-outline badge-xs font-semibold gap-1 text-primary border-primary/30">
                            <FaPrescriptionBottleAlt className="w-2.5 h-2.5" />
                            {roundPrescriptions.length}{' '}
                            {roundPrescriptions.length === 1 ? 'Prescription' : 'Prescriptions'}
                          </span>
                        )}
                        {roundInvestigations.length > 0 && (
                          <span className="badge badge-outline badge-xs font-semibold gap-1 text-primary border-primary/30">
                            <FaFlask className="w-2.5 h-2.5" />
                            {roundInvestigations.length} Lab(s)
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        className="btn btn-ghost btn-xs text-primary hover:bg-primary/10"
                      >
                        View Full Details
                      </button>
                    </div>
                  </div>

                  {/* Expanded Body removed in favor of side drawer */}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Side Drawer for Selected Ward Round Details */}
      {selectedRound && (
        <div className="fixed inset-0 z-[100] flex justify-end bg-black/40 backdrop-blur-sm transition-opacity" onClick={closeSelectedRound}>
          <div className="w-full max-w-lg h-full bg-base-100 shadow-2xl flex flex-col animate-slideInRight" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 sm:p-6 border-b border-base-200 flex items-center justify-between bg-base-200/50">
              <div>
                <h3 className="font-bold text-lg text-base-content flex items-center gap-2">
                  <FaNotesMedical className="text-primary w-5 h-5" />
                  Ward Round Details
                </h3>
                <p className="text-xs text-base-content/60 mt-1">
                  {formatNigeriaDateTimeShort(selectedRound.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!isSelectedRoundEditing && canEditWardRound && isWardRoundEditable(selectedRound) && (
                  <button
                    type="button"
                    onClick={() => startEditingRound(selectedRound)}
                    className="btn btn-sm btn-outline btn-primary gap-1"
                  >
                    <FaEdit className="w-3 h-3" />
                    Edit
                  </button>
                )}
                <button
                  onClick={closeSelectedRound}
                  className="btn btn-circle btn-ghost btn-sm"
                  aria-label="Close ward-round details"
                >
                  ✕
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {(() => {
                const roundPrescriptions = getRoundPrescriptions(selectedRound)
                const roundInvestigations = getRoundInvestigations(selectedRound)
                return (
                  <>
                    <div className="space-y-2">
                      <span className="text-xs uppercase tracking-wider font-bold text-base-content/60">
                        Clinical Progress Note
                      </span>
                      {isSelectedRoundEditing ? (
                        <textarea
                          value={editNote}
                          onChange={(event) => setEditNote(event.target.value)}
                          className="textarea textarea-bordered w-full min-h-32 text-sm leading-relaxed"
                          aria-label="Edit clinical progress note"
                        />
                      ) : (
                        <p className="text-sm text-base-content leading-relaxed whitespace-pre-wrap bg-base-200/30 p-4 rounded-xl border border-base-200">
                          {selectedRound.note}
                        </p>
                      )}
                    </div>

                    {(selectedRound.dischargeNote || isSelectedRoundEditing) && (
                      <div className="bg-warning/10 p-4 rounded-xl border border-warning/20 space-y-2">
                        <span className="text-sm font-bold text-warning flex items-center gap-1.5">
                          <FaSignOutAlt className="w-4 h-4" /> Discharge Instructions
                        </span>
                        {isSelectedRoundEditing ? (
                          <>
                            <label className="flex items-center gap-2 text-xs font-medium">
                              <input
                                type="checkbox"
                                className="checkbox checkbox-warning checkbox-xs"
                                checked={editIsDischargeRound}
                                onChange={(event) => setEditIsDischargeRound(event.target.checked)}
                              />
                              This is a discharge round
                            </label>
                            <textarea
                              value={editDischargeNote}
                              onChange={(event) => setEditDischargeNote(event.target.value)}
                              className="textarea textarea-bordered textarea-warning w-full min-h-24 text-sm"
                              aria-label="Edit discharge instructions"
                            />
                          </>
                        ) : (
                          <p className="text-sm text-base-content/90 whitespace-pre-wrap leading-relaxed">
                            {selectedRound.dischargeNote}
                          </p>
                        )}
                      </div>
                    )}

                    {roundPrescriptions.length > 0 && (
                      <div className="space-y-3">
                        <span className="text-sm font-bold text-primary flex items-center gap-1.5 border-b border-base-200 pb-2">
                          <FaPrescriptionBottleAlt className="w-4 h-4" />
                          Prescribed Medications ({roundPrescriptions.length})
                        </span>
                        <div className="space-y-2">
                          {roundPrescriptions.map((rx, rxIdx) => {
                            const rxId = getId(rx)
                            const editablePrescription = editPrescriptions.find((item) => item.id === rxId)
                            const canEditPrescription =
                              isSelectedRoundEditing && Boolean(editablePrescription?.isEditable)

                            return (
                              <div key={rxId || rxIdx} className="bg-base-100 p-4 rounded-xl border border-base-200 shadow-sm space-y-2">
                                <div className="flex justify-between font-bold text-sm border-b border-base-200/60 pb-2">
                                  <span>Prescription #{String(rx._id || rx.id).slice(-6)}</span>
                                  <span className="badge badge-outline badge-sm capitalize">{rx.status || 'Pending'}</span>
                                </div>

                                {canEditPrescription ? (
                                  <div className="space-y-3 pt-1">
                                    {editablePrescription.medications.map((medication, medicationIndex) => (
                                      <div
                                        key={getId(medication) || medicationIndex}
                                        className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border border-base-200 p-3"
                                      >
                                        <label className="form-control">
                                          <span className="label-text text-xs">Medication</span>
                                          <input
                                            value={medication.drugName || ''}
                                            onChange={(event) => updateEditedMedication(rxId, medicationIndex, 'drugName', event.target.value)}
                                            className="input input-bordered input-sm w-full"
                                          />
                                        </label>
                                        <div className="form-control">
                                          <span className="label-text text-xs">Dose</span>
                                          <div className="flex gap-2">
                                            <input
                                              type="number"
                                              min="0.01"
                                              step="any"
                                              value={medication.dosageAmount}
                                              onChange={(event) => updateEditedMedication(rxId, medicationIndex, 'dosageAmount', event.target.value)}
                                              className="input input-bordered input-sm w-full"
                                            />
                                            <input
                                              value={medication.dosageUnit || ''}
                                              onChange={(event) => updateEditedMedication(rxId, medicationIndex, 'dosageUnit', event.target.value)}
                                              className="input input-bordered input-sm w-24"
                                              aria-label="Dose unit"
                                            />
                                          </div>
                                        </div>
                                        <label className="form-control">
                                          <span className="label-text text-xs">Frequency</span>
                                          <input
                                            value={medication.frequency || ''}
                                            onChange={(event) => updateEditedMedication(rxId, medicationIndex, 'frequency', event.target.value)}
                                            className="input input-bordered input-sm w-full"
                                          />
                                        </label>
                                        <label className="form-control">
                                          <span className="label-text text-xs">Duration</span>
                                          <input
                                            value={medication.duration || ''}
                                            onChange={(event) => updateEditedMedication(rxId, medicationIndex, 'duration', event.target.value)}
                                            className="input input-bordered input-sm w-full"
                                          />
                                        </label>
                                        <label className="form-control sm:col-span-2">
                                          <span className="label-text text-xs">Instructions</span>
                                          <textarea
                                            value={medication.instructions || ''}
                                            onChange={(event) => updateEditedMedication(rxId, medicationIndex, 'instructions', event.target.value)}
                                            className="textarea textarea-bordered textarea-sm w-full"
                                          />
                                        </label>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <>
                                    {isSelectedRoundEditing && editablePrescription && (
                                      <div className="alert alert-warning py-2 text-xs">
                                        {editablePrescription.lockedReason}
                                      </div>
                                    )}
                                    <div className="space-y-2 pt-1 text-sm">
                                      {(rx.medications || []).map((med, mIdx) => (
                                        <div key={getId(med) || mIdx} className="flex flex-col sm:flex-row sm:items-center justify-between text-base-content/90 font-medium gap-1">
                                          <div>
                                            • <span className="font-bold">{med.drugName}</span> -{' '}
                                            <span className="badge badge-ghost badge-sm">{med.dosage}</span> ({med.frequency})
                                            {med.instructions && <span className="text-base-content/60 italic ml-1">— {med.instructions}</span>}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {roundInvestigations.length > 0 && (
                      <div className="space-y-3 pt-2">
                        <span className="text-sm font-bold text-primary flex items-center gap-1.5 border-b border-base-200 pb-2">
                          <FaFlask className="w-4 h-4" />
                          Ordered Investigations ({roundInvestigations.length})
                        </span>
                        <div className="space-y-2">
                          {roundInvestigations.map((inv, invIdx) => (
                            <div key={invIdx} className="bg-base-100 p-4 rounded-xl border border-base-200 shadow-sm space-y-2">
                              <div className="flex justify-between font-bold text-sm border-b border-base-200/60 pb-2">
                                <div className="flex items-center gap-2">
                                  <span className="badge badge-outline badge-sm capitalize">{inv.type === 'radiology' ? 'Radiology' : 'Lab'}</span>
                                  <span>Order #{String(inv._id || inv.id).slice(-6)}</span>
                                </div>
                                <span className={`badge badge-outline badge-sm capitalize ${String(inv.status || '').toLowerCase() === 'completed' ? 'badge-success' : ''}`}>{inv.status || 'Requested'}</span>
                              </div>
                              <div className="flex flex-wrap gap-2 pt-1">
                                {(inv.tests || []).map((t, tIdx) => (
                                  <span key={tIdx} className="badge badge-ghost badge-sm gap-1 bg-base-200">
                                    {t.name || t}
                                  </span>
                                ))}
                              </div>
                              {String(inv.status || '').toLowerCase() === 'completed' && (
                                <div className="pt-2 border-t border-base-200/50 flex justify-end">
                                  <button
                                    onClick={() => handleViewResult(inv)}
                                    disabled={resultLoading}
                                    className="btn btn-sm btn-outline btn-primary gap-1"
                                  >
                                    <FaEye className="w-3.5 h-3.5" />
                                    View Result
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )
              })()}
            </div>
            <div className="p-4 sm:p-6 border-t border-base-200 bg-base-200/50">
              {isSelectedRoundEditing ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={cancelEditingRound}
                    disabled={savingRoundEdit}
                    className="btn btn-ghost flex-1 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => saveWardRoundEdit(selectedRound)}
                    disabled={savingRoundEdit}
                    className="btn btn-primary flex-1 rounded-xl gap-2"
                  >
                    {savingRoundEdit ? (
                      <span className="loading loading-spinner loading-xs" />
                    ) : (
                      <FaSave className="w-3 h-3" />
                    )}
                    {savingRoundEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              ) : (
                <button onClick={closeSelectedRound} className="btn btn-primary w-full rounded-xl">
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Discharge Confirmation Modal */}
      {showDischargeConfirm && (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
          <div className="bg-base-100 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-base-300 space-y-4 animate-scaleUp">
            <div className="flex items-center gap-3 text-warning">
              <div className="p-3 bg-warning/10 rounded-xl">
                <FaExclamationTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-base-content">Authorize Patient Discharge</h3>
                <p className="text-xs text-base-content/60">
                  Clear patient for discharge in this ward round
                </p>
              </div>
            </div>

            <p className="text-sm text-base-content/80 leading-relaxed">
              Are you sure you want to record this ward round with a <strong>Doctor Discharge Order</strong>? This flags to the nursing team that the patient is medically cleared for discharge. The nurse will review care, finalize billing, and execute the final discharge.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDischargeConfirm(false)}
                className="btn btn-sm btn-ghost rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeSubmit}
                disabled={saving}
                className="btn btn-sm btn-warning rounded-xl font-semibold gap-2"
              >
                {saving ? 'Saving...' : 'Authorize Discharge'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prescribe Drugs Modal (Queue-First Mode) */}
      <PrescribeDrugsModal
        isOpen={isPrescribeOpen}
        onClose={() => setIsPrescribeOpen(false)}
        onQueue={(meds) => {
          setInlineMedications((prev) => [...prev, ...meds])
          toast.success(`Queued ${meds.length} medication(s) for this round`)
        }}
      />

      {/* Order Investigation Modal (Queue-First Mode) */}
      <OrderInvestigationModal
        isOpen={isOrderLabsOpen}
        onClose={() => setIsOrderLabsOpen(false)}
        patientId={patientId}
        dependantId={dependantId}
        consultationId={effectiveConsultationId}
        onQueue={(order) => {
          setInlineInvestigationOrders((prev) => [...prev, order])
          toast.success(
            `Queued ${order.type === 'radiology' ? 'Radiology' : 'Lab'} order with ${
              order.tests?.length || 0
            } test(s)`
          )
        }}
      />

      {/* Test Results Modal */}
      {showResultsModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
          <div className="bg-base-100 rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-base-200 flex justify-between items-center bg-base-100">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <FaFlask className="text-primary" /> Test Results
              </h3>
              <button onClick={() => setShowResultsModal(false)} className="btn btn-ghost btn-sm btn-circle">
                <FaTimes />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 bg-base-200/30">
              {selectedResultFiles.map((file, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-base-100 rounded-xl border border-base-200 shadow-sm">
                  <div className="min-w-0 flex-1 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      {/^image\//i.test(file?.mimetype || "") || /\.(jpg|jpeg|png|gif|webp)$/i.test(file?.name || file?.filename || "") ? (
                        <FaEye className="w-4 h-4 text-primary" />
                      ) : (
                        <FaFileWord className="w-4 h-4 text-primary" />
                      )}
                    </div>
                    <div>
                      <p className="font-medium text-base-content truncate">{file.name || file.filename || `Document ${idx + 1}`}</p>
                      <p className="text-xs text-base-content/60 capitalize">{file.mimetype || 'Unknown Type'}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => openPreview(file)} className="btn btn-outline btn-sm bg-base-100 gap-1.5">
                      <FaEye className="w-3.5 h-3.5" /> View
                    </button>
                    <button type="button" onClick={() => downloadFile(file, `result-${idx + 1}`)} className="btn btn-primary btn-sm gap-1.5">
                      <FaDownload className="w-3.5 h-3.5" /> Save
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 bg-base-100 border-t border-base-200 flex justify-end">
              <button className="btn btn-ghost" onClick={() => setShowResultsModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {showPreview && previewFile && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
          <div className="bg-base-100 rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-base-200 flex items-center justify-between bg-base-100">
              <h3 className="text-lg font-semibold truncate flex-1 pr-4">{previewFile.name || previewFile.filename || 'Preview'}</h3>
              <div className="flex items-center gap-2">
                 <button onClick={() => downloadFile(previewFile, previewFile.name || previewFile.filename || 'download')} className="btn btn-ghost btn-sm gap-1" title="Download current file">
                   <FaDownload className="w-4 h-4" />
                 </button>
                 <button onClick={() => setShowPreview(false)} className="btn btn-ghost btn-sm btn-circle">
                   <FaTimes className="w-4 h-4" />
                 </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-6 flex justify-center bg-base-200/50">
              {(() => {
                const isImage = previewFile instanceof File 
                  ? previewFile.type.startsWith('image/')
                  : (/^image\//i.test(previewFile?.mimetype || "") || /\.(jpg|jpeg|png|gif|webp)$/i.test(previewFile?.name || previewFile?.filename || ""));
                  
                const src = previewFile instanceof File ? URL.createObjectURL(previewFile) : toDataUrl(previewFile);
                
                if (isImage && src) {
                  return <img src={src} alt="Preview" className="max-w-full h-auto rounded-lg shadow-sm" />;
                }
                
                if (docPreviewLoading) {
                  return (
                    <div className="py-10 flex flex-col items-center gap-3">
                      <span className="loading loading-spinner loading-lg text-primary" />
                      <p className="text-base font-medium text-base-content/70">Rendering document…</p>
                    </div>
                  );
                }
                
                if (docPreviewHtml) {
                  return (
                    <div
                      className="prose prose-sm md:prose-base max-w-none w-full bg-base-100 p-6 rounded-lg shadow-sm"
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(docPreviewHtml) }}
                    />
                  );
                }
                
                return (
                  <div className="text-center py-16 flex flex-col items-center">
                    <div className="w-20 h-20 rounded-full bg-base-300 flex items-center justify-center mb-4">
                      <FaFileWord className="w-10 h-10 text-base-content/40" />
                    </div>
                    <p className="text-lg font-semibold mb-2">Preview Not Available</p>
                    <p className="text-sm text-base-content/60 mb-6 max-w-sm">This file format cannot be previewed in the browser. You can download it to view it on your device.</p>
                    <button className="btn btn-primary px-8" onClick={() => downloadFile(previewFile, previewFile.name || previewFile.filename)}>
                       <FaDownload className="w-4 h-4 mr-2" /> Download File
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Lab Result Details Modal (Dynamic form results) */}
      <LabResultDetailsModal
        isOpen={!!selectedLabResultId}
        labResultId={selectedLabResultId}
        onClose={() => setSelectedLabResultId(null)}
      />
    </div>
  )
}

export default WardRoundTab

import { pregnancyOf } from '@/utils/presentPregnancy';
import { activeCardOf } from '@/constants/cardTypes';
import React, { useEffect, useMemo, useState } from 'react'
import WhatChanged from '@/components/patient-details/WhatChanged';
import { useAppSelector } from '@/store/hooks'
import { PharmacistLayout } from '@/layouts/pharmacist'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { getPrescriptionByPatientId, updatePrescription } from '@/services/api/prescriptionsAPI'
import AdmissionLockGate from '@/components/admitted/AdmissionLockGate'
import { getPrescriptionsForConsultation } from '@/services/api/prescriptionsAPI'
import { getConsultations } from '@/services/api/consultationAPI'
import { getAnteNatalRecordByPatientId, unwrapAnteNatalRecords } from '@/services/api/anteNatalAPI'
import { getPatientById, updatePatientStatus } from '@/services/api/patientsAPI'
import { getAllBillings } from '@/services/api/billingAPI'
import { updateDependantStatus } from '@/services/api/dependantAPI'
import { getInventories, updateInventory } from '@/services/api/inventoryAPI'
import { computeInventorySellingPriceFromUnitPrice } from '@/utils/prescriptionsCalculator'
import { getErrorMessage } from '@/utils/errorHandler'
import { AddDrugModal, DispenseConfirmModal, ConsultationDetailModal, AntenatalDetailModal } from '@/components/modals'
import VerifyPrescriptionModal from '@/components/modals/VerifyPrescriptionModal'
import { PATIENT_STATUS } from '@/constants/patientStatus'
import toast from 'react-hot-toast'
import { formatNigeriaDate, formatNigeriaDateTime } from '@/utils/formatDateTimeUtils'
import SendPatientModal from '@/components/modals/SendPatientModal'
import PatientDetailsCard from '@/components/common/PatientDetailsCard'
import KolakLoader from '@/components/common/KolakLoader'
import { useNotifications } from '@/contexts/NotificationContext'
import { calculatePrescriptionLine, hasOldIuQuantity } from '@/utils/prescriptionsCalculator'
import dispensesAPI from '@/services/api/dispensesAPI'
import { usersAPI } from '@/services/api/usersAPI'
import { PRESCRIPTION_STATUS } from '@/constants/prescriptionStatus'
import {
  getVitalsByPatient,
  getLatestVital,
  normalizeVitalsResponse,
} from '@/services/api/vitalsAPI'
import CurrentVitalsCard from '@/components/doctor/patient/CurrentVitalsCard'
import { isMaleGender } from '@/utils/gender';
import { isLineForMedicine } from '@/utils/medicineLine';
import { formatContainers, formatStock } from '@/utils/stockLabel';

const IncomingDetails = () => {
  const { patientId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const incomingDependantId = location?.state?.dependantId || null
  const incomingDependantSnapshot = location?.state?.dependantSnapshot || null
  const isViewingDependant = !!incomingDependantId
  const dependantId = location?.state?.dependantId || null

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [prescriptions, setPrescriptions] = useState({ active: [], history: [], cancelled: [] })
  const [expandedIds, setExpandedIds] = useState(new Set())
  const [patient, setPatient] = useState(null)
  const [inventory, setInventory] = useState([])
  const [isSelectModalOpen, setIsSelectModalOpen] = useState(false)
  const [dispenseModalRows, setDispenseModalRows] = useState(null)
  const [dispenseSubmitting, setDispenseSubmitting] = useState(false)
  const [editingPrescription, setEditingPrescription] = useState(null)
  const [openingVerifyId, setOpeningVerifyId] = useState(null)
  const [verifyingSaving, setVerifyingSaving] = useState(false)
  const [sendingToCashier, setSendingToCashier] = useState(false)
  const [sendingToHmo, setSendingToHmo] = useState(false)
  const [pendingAction, setPendingAction] = useState(null)
  const [doctors, setDoctors] = useState({}) 
  const [dependants, setDependants] = useState([])
  const [billings, setBillings] = useState([])
  const [consultations, setConsultations] = useState([])
  const [consultationsLoading, setConsultationsLoading] = useState(true)
  const [selectedConsultation, setSelectedConsultation] = useState(null)
  const [antenatalRecords, setAntenatalRecords] = useState([])
  const [antenatalLoading, setAntenatalLoading] = useState(true)
  const [selectedAntenatal, setSelectedAntenatal] = useState(null)
  const [latestVital, setLatestVital] = useState(null)
  const [vitalsLoading, setVitalsLoading] = useState(true)
  const { refreshQueueCount } = useNotifications()
  const currentUser = useAppSelector((state) => state.auth.user)
  const isSuperAdmin = ['super-admin', 'developer'].includes(currentUser?.role)

  const pharmacistId = currentUser?.id || currentUser?._id
  const pharmacistName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim()

  useEffect(() => {
    let mounted = true

    const loadConsultations = async () => {
      if (!patientId) {
        setConsultations([])
        setConsultationsLoading(false)
        return
      }

      setConsultationsLoading(true)
      try {
        const response = await getConsultations({ patientId })
        const raw = response?.data?.data ?? response?.data ?? response ?? []
        const list = Array.isArray(raw) ? raw : raw?.consultations ?? []
        const scoped = list.filter((consultation) => (
          isViewingDependant
            ? String(consultation.dependantId) === String(incomingDependantId)
            : !consultation.dependantId
        ))
        const withPrescriptions = await Promise.all(scoped.map(async (consultation) => {
          const consultationId = consultation.id || consultation._id
          try {
            const prescriptionResponse = await getPrescriptionsForConsultation(consultationId)
            const prescriptionData = prescriptionResponse?.data ?? prescriptionResponse ?? []
            return {
              ...consultation,
              prescriptions: Array.isArray(prescriptionData)
                ? prescriptionData
                : prescriptionData ? [prescriptionData] : [],
            }
          } catch {
            return { ...consultation, prescriptions: [] }
          }
        }))

        if (mounted) {
          setConsultations(withPrescriptions.sort(
            (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
          ))
        }
      } catch (error) {
        console.error('Failed to load consultations:', error)
        if (mounted) setConsultations([])
      } finally {
        if (mounted) setConsultationsLoading(false)
      }
    }

    loadConsultations()
    return () => {
      mounted = false
    }
  }, [patientId, incomingDependantId, isViewingDependant])

  useEffect(() => {
    let mounted = true
    const loadAntenatal = async () => {
      if (!patientId) {
        setAntenatalRecords([])
        setAntenatalLoading(false)
        return
      }
      setAntenatalLoading(true)
      try {
        const res = await getAnteNatalRecordByPatientId(patientId)
        const scoped = unwrapAnteNatalRecords(res, { isViewingDependant, dependantId: incomingDependantId })
        if (mounted) setAntenatalRecords(scoped)
      } catch (err) {
        console.error('Failed to load antenatal records:', err)
        if (mounted) setAntenatalRecords([])
      } finally {
        if (mounted) setAntenatalLoading(false)
      }
    }
    loadAntenatal()
    return () => {
      mounted = false
    }
  }, [patientId, incomingDependantId, isViewingDependant])

  useEffect(() => {
    let mounted = true
    const loadVitals = async () => {
      if (!patientId) {
        setLatestVital(null)
        setVitalsLoading(false)
        return
      }
      setVitalsLoading(true)
      try {
        const vitalResult = await getVitalsByPatient(patientId)
        const vitals = normalizeVitalsResponse(vitalResult).filter((item) =>
          isViewingDependant ? item.dependantId === incomingDependantId : !item.dependantId
        )
        if (mounted) setLatestVital(getLatestVital(vitals))
      } catch (err) {
        if (mounted) setLatestVital(null)
      } finally {
        if (mounted) setVitalsLoading(false)
      }
    }
    loadVitals()
    return () => {
      mounted = false
    }
  }, [patientId, incomingDependantId, isViewingDependant])

  useEffect(() => {
    let mounted = true

    const fetch = async () => {
      setLoading(true)
      setError(null)

      try {
        const [invRes, presRes, pRes] = await Promise.allSettled([
          getInventories(),
          getPrescriptionByPatientId(patientId),
          getPatientById(patientId),
        ])

        if (mounted && invRes.status === 'fulfilled') {
          setInventory(invRes.value?.data ?? [])
        }

        if (mounted && presRes.status === 'fulfilled') {
          const presData = presRes.value?.data ?? presRes.value
          const list = Array.isArray(presData) ? presData : presData ? [presData] : []

          const filtered = isViewingDependant
            ? list.filter((p) => p.dependantId === incomingDependantId)
            : list.filter((p) => !p.dependantId)

          const active = filtered.filter(
            (p) => ![PRESCRIPTION_STATUS.COMPLETED, PRESCRIPTION_STATUS.CANCELLED].includes(String(p.status).toLowerCase())
          )
          const history = filtered
            .filter((p) => String(p.status).toLowerCase() === PRESCRIPTION_STATUS.COMPLETED)
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
          const cancelled = filtered
            .filter((p) => String(p.status).toLowerCase() === PRESCRIPTION_STATUS.CANCELLED)
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))

          setPrescriptions({ active, history, cancelled })
        }

        if (mounted && pRes.status === 'fulfilled') {
          const pData = pRes.value?.data ?? pRes.value
          setPatient(pData)
          setDependants(pData?.dependants || pData?.dependant || [])
        }
      } catch (err) {
        console.error(err)
        if (mounted) setError(err)
      } finally {
        if (mounted) setLoading(false)
      }
    }

    fetch()
    return () => {
      mounted = false
    }
  }, [patientId, incomingDependantId, isViewingDependant])

  useEffect(() => {
    let mounted = true

    const loadBillings = async () => {
      if (!patientId) {
        setBillings([])
        return
      }

      try {
        const res = await getAllBillings({ patientId })
        const raw = res?.data?.data ?? res?.data ?? res ?? []
        const list = Array.isArray(raw) ? raw : []
        if (mounted) setBillings(list)
      } catch (err) {
        console.error('Failed to load billings', err)
        if (mounted) setBillings([])
      }
    }

    loadBillings()
    return () => {
      mounted = false
    }
  }, [patientId])

  // Doctors are now enriched by the backend (doc.doctorName)
  useEffect(() => {
    let mounted = true
    const allPrescriptions = [...prescriptions.active, ...prescriptions.history]
    const docs = {}
    allPrescriptions.forEach(p => {
      if (p.doctorId) {
        docs[p.doctorId] = p.doctorName || (p.doctor ? `${p.doctor.firstName || ''} ${p.doctor.lastName || ''}`.trim() : 'Unknown Doctor');
      }
    });
    if (mounted) setDoctors(docs);
    return () => { mounted = false }
  }, [prescriptions])

const formatQty = (n) => {
  const num = Number(n) || 0
  return Number.isInteger(num) ? num : num.toFixed(2)
}

  const findInventoryMatch = (med) => {
    if (med.inventoryId) {
      const matchById = inventory.find((item) => (item._id || item.id) === med.inventoryId)
      if (matchById) return matchById
    }
    const medicationName = String(med.drugName || '').toLowerCase()
    return inventory.find((item) => String(item.name || '').toLowerCase() === medicationName)
  }

const getDispenseInfo = (med) => {
  const inv = findInventoryMatch(med)
  if (!inv) return { inv: null, quantity: 0, unit: null, convertible: true, prescribedQty: 0, bottlesNeeded: null, displayUnit: null, unitPrice: 0, lineTotal: 0, isSingleUnit: false }

  const line = calculatePrescriptionLine({
    medicationType: med.medicationType,
    dosageAmount: med.dosageAmount,
    dosageUnit: med.dosageUnit,
    frequency: med.frequency,
    duration: med.duration,
    inventory: inv,
  })

  return {
    inv,
    quantity: line.convertible === false ? 0 : (line.stockDeductionQty ?? line.billedQuantity ?? 0),
    billedQty: line.convertible === false ? 0 : (line.billedQuantity ?? 0),
    unit: line.unit,
    convertible: line.convertible !== false,
    prescribedQty: line.convertible === false ? 0 : (line.prescribedQuantity ?? 0),
    bottlesNeeded: line.bottlesNeeded ?? null,
    displayUnit: line.displayUnit ?? null,
    unitPrice: line.unitPrice ?? 0,
    lineTotal: line.lineTotal ?? 0,
    isSingleUnit: line.isSingleUnit,
  }
}

  // Determine stock & billing availability state
  const getDrugAvailabilityStatus = (med, dispenseInfo) => {
  // 1. Not Stocked by Hospital (missing from inventory)
  if (!dispenseInfo.inv) {
    return {
      label: 'Not Stocked by Hospital',
      badgeClass: 'badge-warning',
      inStock: false,
      isBilled: false,
      stockQty: 0,
    }
  }

  const { inv, quantity, convertible } = dispenseInfo

  if (!convertible) {
    return {
      label: 'Cannot determine quantity — check dosage unit',
      badgeClass: 'badge-error',
      inStock: false,
      stockQty: 0,
      isBilled: false,
    }
  }

  const stockQty = Number(inv?.stock ?? 0)

  // 2. Out of Stock (Hospital stocks it, but available quantity is 0 or less than prescribed quantity)
  if (!inv || stockQty < quantity) {
    return {
      label: stockQty === 0
        ? 'Out of Stock'
        : `Insufficient Stock (${formatStock(inv)} left)`,
      badgeClass: 'badge-error',
      inStock: false,
      stockQty,
      inv,
      isBilled: false,
    }
  }

  // 3. In Stock (Sufficient stock available)
  return {
    label: `In Stock (${formatStock(inv)} available)`,
    badgeClass: 'badge-success',
    inStock: true,
    stockQty,
    isBilled: true,
  }
}

  const getBillingStatusForMed = (prescription, medicine) => {
    const prescriptionId = prescription._id
    // The procedure fee pays for it, so there is no separate bill to wait for.
    if (prescription.procedureCoverage === 'paid') {
      return { hmoStatus: null, isPaid: true, procedureCoverage: 'paid' }
    }
    const notBilled = { hmoStatus: null, isPaid: false, procedureCoverage: prescription.procedureCoverage }
    if (!billings.length) return notBilled

    for (const bill of billings) {
      const matchesSubject = isViewingDependant
        ? bill.dependantId === incomingDependantId
        : !bill.dependantId
      if (!matchesSubject) continue

      const match = (bill.itemDetails || []).find(
        (item) =>
          item.prescriptionId === prescriptionId &&
          isLineForMedicine(item, medicine, prescription.medications)
      )
      if (match) {
        const isHmoApproved = match.hmoStatus === 'approved'
        const isPaidCash = match.paymentStatus === 'paid'
        const isCleared = match.hmoStatus !== 'rejected' && (match.isCleared || bill.isCleared)
        const isPaid = isHmoApproved || isPaidCash || isCleared
        return { hmoStatus: match.hmoStatus || 'pending', isPaid, procedureCoverage: isPaid ? null : prescription.procedureCoverage }
      }
    }

    return notBilled
  }

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const renderMedCard = (m, isHistory = false) => {
    const matchedInv = m.inventoryItem || findInventoryMatch(m)

    return (
      <div
        key={`${m._id || m.drugName}-${m.drugName}`}
        className={`p-3 rounded-lg border ${isHistory ? 'bg-base-200 opacity-70' : 'bg-base-100'}`}
      >
        <div className="flex items-center justify-between mb-2 pb-2 border-b border-base-200">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`badge badge-sm font-medium ${m.availabilityInfo.badgeClass}`}>
              {m.availabilityInfo.label}
            </span>
            {m.hmoStatus === 'approved' ? (
              <span className="badge badge-sm badge-success font-medium">Covered by HMO</span>
            ) : m.hmoStatus === 'partial' ? (
              <span className="badge badge-sm badge-warning font-medium">Partially Covered by HMO</span>
            ) : m.hmoStatus === 'rejected' ? (
              <span className="badge badge-sm badge-error font-medium">Rejected by HMO</span>
            ) : m.procedureCoverage === 'paid' ? (
              <span className="badge badge-sm badge-success font-medium">Covered by procedure</span>
            ) : m.procedureCoverage === 'unpaid' ? (
              <span className="badge badge-sm badge-warning font-medium">Procedure not paid yet</span>
            ) : m.isPaid ? (
              <span className="badge badge-sm badge-success text-white font-medium">Paid</span>
            ) : (
              <span className="badge badge-sm badge-warning font-medium">Unpaid</span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
          <div>
            <div className="font-semibold text-base">{m.drugName}</div>
            <div className="text-sm text-base-content/70">
              {m.form || ''} {m.strength ? `• ${m.strength}` : ''}
            </div>
            <div className="text-sm mt-1">Dosage: {m.dosage}</div>
            <div className="text-sm">Frequency: {m.frequency}</div>
            <div className="text-sm">Duration: {m.duration}</div>
            <div className="text-sm font-medium text-primary mt-1">
              Prescribed: {m.bottlesNeeded && m.inventoryItem
                ? formatContainers(m.inventoryItem, m.bottlesNeeded)
                : `${formatQty(m.prescribedQty)} ${m.suggestedUnit || 'unit(s)'}`}
            </div>
            {m.bottlesNeeded > 0 && m.inventoryItem && m.availability !== 'unavailable' && Number(m.billedQty) !== Number(m.bottlesNeeded) && (
              <div className="text-sm font-medium text-error">
                Billed: {formatContainers(m.inventoryItem, m.billedQty)} (does not match)
              </div>
            )}
          </div>
          <div className="text-sm sm:text-right space-y-2 w-full sm:w-auto flex-shrink-0">
            <div className="bg-base-200/70 p-2.5 rounded-lg border border-base-300 min-w-[150px] text-left sm:text-right">
              <div className="text-[11px] uppercase tracking-wide text-base-content/60 font-semibold">
                {m.isSingleUnit ? 'Item Price' : 'Unit Price'}
              </div>
              <div className="text-sm font-medium text-base-content">
                ₦{Number(m.unitPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] uppercase tracking-wide text-base-content/60 font-semibold mt-1">
                Amount
              </div>
              <div className="text-base font-bold text-primary">
                ₦{Number(m.lineTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>

            {m.instructions && (
              <div className="text-xs bg-base-200 p-1.5 rounded text-left sm:text-right">
                Instruction: {m.instructions}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const computeMedRows = (p) => {
    const isForDependant = !!p.dependantId
    const dependant = isForDependant
      ? dependants.find((d) => d.id === p.dependantId || d._id === p.dependantId)
      : null

    const forName = isForDependant
      ? dependant ? `${dependant.firstName || ''} ${dependant.lastName || ''}`.trim() : 'Dependant'
      : `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim()

    return (p.medications || []).map((m) => {
      const dispenseInfo = getDispenseInfo(m)
      const availabilityInfo = getDrugAvailabilityStatus(m, dispenseInfo)
      const billingStatus = getBillingStatusForMed(p, m)

      const hasStaleInfusionBilling =
        String(m.medicationType || '').toLowerCase() === 'infusion' &&
        Number(m.billedQuantity) > 0 &&
        Number(m.billedQuantity) !== Number(dispenseInfo.billedQty)
      const isVerified =
        !!p.pharmacistId &&
        !hasStaleInfusionBilling &&
        !hasOldIuQuantity(m, dispenseInfo.inv, { convertible: dispenseInfo.convertible, billedQuantity: dispenseInfo.billedQty })
      const verifiedBilledQty = isVerified && Number(m.billedQuantity) > 0 ? Number(m.billedQuantity) : (dispenseInfo.billedQty ?? dispenseInfo.quantity)
      const verifiedUnitPrice = isVerified && m.unitPrice !== undefined && m.unitPrice !== null ? Number(m.unitPrice) : Number(dispenseInfo.unitPrice || m.unitPrice || 0)
      const isUnavailable = m.availability === 'unavailable'
      const computedLineTotal = isUnavailable
        ? 0
        : verifiedBilledQty * verifiedUnitPrice

      return {
        ...m,
        inventoryItem: dispenseInfo.inv,
        form: dispenseInfo.inv?.form,
        strength: dispenseInfo.inv?.strength,
        status: p.status,
        pharmacistName: p.pharmacistName,
        doctorName: doctors[p.doctorId] || null,
        _id: p._id,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        isForDependant,
        dependantId: p.dependantId,
        patientId: p.patientId,
        forName,
        suggestedQty: isVerified && Number(m.billedQuantity) > 0 && !dispenseInfo.isSingleUnit ? Number(m.billedQuantity) : dispenseInfo.quantity,
        billedQty: verifiedBilledQty,
        suggestedUnit: dispenseInfo.unit,
        prescribedQty: isVerified && Number(m.billedQuantity) > 0 && String(m.medicationType || '').toLowerCase() !== 'infusion' ? Number(m.billedQuantity) : dispenseInfo.prescribedQty,
        bottlesNeeded: dispenseInfo.bottlesNeeded,
        displayUnit: dispenseInfo.displayUnit,
        unitPrice: isUnavailable ? 0 : verifiedUnitPrice,
        lineTotal: computedLineTotal,
        isSingleUnit: dispenseInfo.isSingleUnit,
        availabilityInfo,
        hmoStatus: billingStatus.hmoStatus,
        isPaid: billingStatus.isPaid,
        procedureCoverage: billingStatus.procedureCoverage,
      }
    })
  }

  const buildDispenseRowsForPrescriptions = (list = []) => {
    return list.flatMap((p) => {
      const isForDependant = !!p.dependantId
      const dependant = isForDependant
        ? dependants.find((d) => d.id === p.dependantId || d._id === p.dependantId)
        : null

      const forName = isForDependant
        ? dependant ? `${dependant.firstName || ''} ${dependant.lastName || ''}`.trim() : 'Dependant'
        : `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim()

      return (p.medications || []).flatMap((m, index) => {
        // Already handed out: sending it again would stop the rest from being dispensed.
        if (m.dispensedStatus === 'dispensed') return []
        const dispenseInfo = getDispenseInfo(m)
        const availabilityInfo = getDrugAvailabilityStatus(m, dispenseInfo)
        const billingStatus = getBillingStatusForMed(p, m)

        return {
          key: `${p._id}-${index}`,
          prescriptionId: p._id,
          medicationId: m._id || m.id,
          inventoryId: m.inventoryId || dispenseInfo.inv?._id || dispenseInfo.inv?.id,
          inventoryItem: dispenseInfo.inv,
          drugName: m.drugName,
          dosage: m.dosage,
          frequency: m.frequency,
          duration: m.duration,
          forName,
          doctorName: doctors[p.doctorId] || null,
          suggestedQty: dispenseInfo.quantity,
          suggestedUnit: dispenseInfo.unit,
          prescribedQty: dispenseInfo.prescribedQty,
          bottlesNeeded: dispenseInfo.bottlesNeeded,
          displayUnit: dispenseInfo.displayUnit,
          unitPrice: Number(dispenseInfo.unitPrice || m.unitPrice || 0),
          lineTotal: Number(dispenseInfo.lineTotal || m.lineTotal || (Number(dispenseInfo.prescribedQty || 1) * Number(dispenseInfo.unitPrice || 0))),
          isSingleUnit: dispenseInfo.isSingleUnit,
          formStrength: dispenseInfo.inv ? `${dispenseInfo.inv.form || ''} ${dispenseInfo.inv.strength ? '• ' + dispenseInfo.inv.strength : ''}`.trim() : '',
          availabilityInfo,
          hmoStatus: billingStatus.hmoStatus,
          isPaid: billingStatus.isPaid,
          procedureCoverage: billingStatus.procedureCoverage,
        }
      })
    })
  }

  const handlePrescriptionAction = (p) => {
    setPendingAction({ prescriptionIds: [p._id] })
    setDispenseModalRows(buildDispenseRowsForPrescriptions([p]))
  }

  // Stock settings may have been corrected since this page loaded, so read them again first.
  const openVerification = async (p) => {
    setOpeningVerifyId(p._id)
    try {
      const invRes = await getInventories()
      if (Array.isArray(invRes?.data)) setInventory(invRes.data)
      setEditingPrescription(p)
    } catch (err) {
      console.error('Failed to refresh inventory before verifying:', err)
      toast.error(getErrorMessage(err, 'Could not load the latest inventory. Please try again.'))
    } finally {
      setOpeningVerifyId(null)
    }
  }

  const handleSaveVerification = async (updatedMeds) => {
    if (!editingPrescription) return
    setVerifyingSaving(true)
    try {
      const res = await updatePrescription(editingPrescription._id, {
        medications: updatedMeds,
        pharmacistId,
        pharmacistName,
      })
      const saved = res?.data ?? res
      setPrescriptions((prev) => ({
        ...prev,
        active: prev.active.map((item) =>
          item._id === editingPrescription._id
            ? { ...item, ...(saved && saved.medications ? saved : {}), medications: updatedMeds, pharmacistId, pharmacistName }
            : item
        ),
      }))

      // Sync any changed unit prices back to hospital inventory sellingPrice
      const inventoryPriceUpdates = new Map()
      updatedMeds.forEach((med) => {
        if (med.availability === 'unavailable' || !med.inventoryId) return
        const inv = inventory.find((i) => String(i._id || i.id) === String(med.inventoryId))
        if (!inv) return
        const rawSellingPrice = computeInventorySellingPriceFromUnitPrice(med, inv, med.unitPrice)
        if (rawSellingPrice === null) return
        const nextSellingPrice = Math.round(rawSellingPrice * 100) / 100
        if (Math.abs(nextSellingPrice - Number(inv.sellingPrice || 0)) >= 0.01) {
          inventoryPriceUpdates.set(String(inv._id || inv.id), nextSellingPrice)
        }
      })

      if (inventoryPriceUpdates.size > 0) {
        await Promise.all(
          Array.from(inventoryPriceUpdates.entries()).map(([id, sellingPrice]) =>
            updateInventory(id, { sellingPrice })
          )
        )
        setInventory((prev) =>
          prev.map((item) => {
            const id = String(item._id || item.id)
            return inventoryPriceUpdates.has(id)
              ? { ...item, sellingPrice: inventoryPriceUpdates.get(id) }
              : item
          })
        )
        toast.success('Prescription verified and inventory price updated')
      } else {
        toast.success('Prescription verified and updated')
      }
      setEditingPrescription(null)
      if (saved?.patientWaitingAt) {
        toast.success(`The ${saved.patientWaitingAt === 'hmo' ? 'HMO' : 'cashier'} can continue. The patient kept their place.`)
        refreshQueueCount()
        navigate('/dashboard/pharmacist/incoming')
      }
    } catch (err) {
      console.error('Failed to save prescription verification:', err)
      toast.error(getErrorMessage(err, 'Failed to update prescription'))
    } finally {
      setVerifyingSaving(false)
    }
  }

  const handleSendToCashier = async () => {
    const pid = patient?.id || patient?._id || patientId
    if (!pid) return
    setSendingToCashier(true)
    try {
      if (isViewingDependant && incomingDependantId) {
        await updateDependantStatus(incomingDependantId, { status: PATIENT_STATUS.AWAITING_CASHIER })
      } else {
        await updatePatientStatus(pid, { status: PATIENT_STATUS.AWAITING_CASHIER })
      }
      toast.success('Patient sent to cashier for billing')
      refreshQueueCount()
      navigate('/dashboard/pharmacist/incoming')
    } catch (err) {
      console.error('Failed to send to cashier:', err)
      toast.error(getErrorMessage(err, 'Failed to send to cashier'))
    } finally {
      setSendingToCashier(false)
    }
  }

  const handleSendToHmo = async () => {
    const pid = patient?.id || patient?._id || patientId
    if (!pid) return
    setSendingToHmo(true)
    try {
      if (isViewingDependant && incomingDependantId) {
        await updateDependantStatus(incomingDependantId, { status: PATIENT_STATUS.AWAITING_HMO })
      } else {
        await updatePatientStatus(pid, { status: PATIENT_STATUS.AWAITING_HMO })
      }
      toast.success('Patient sent to HMO for approval')
      refreshQueueCount()
      navigate('/dashboard/pharmacist/incoming')
    } catch (err) {
      console.error('Failed to send to HMO:', err)
      toast.error(getErrorMessage(err, 'Failed to send to HMO'))
    } finally {
      setSendingToHmo(false)
    }
  }

  const handleCancelPrescription = async (p) => {
    if (!window.confirm('Cancel this prescription? This cannot be undone.')) return

    const promise = updatePrescription(p._id, {
      status: PRESCRIPTION_STATUS.CANCELLED,
      pharmacistId,
      pharmacistName,
    })

    toast.promise(promise, {
      loading: 'Cancelling prescription...',
      success: 'Prescription cancelled',
      error: 'Failed to cancel prescription',
    })

    try {
      await promise
      setPrescriptions((prev) => {
        const stillActive = prev.active.filter((item) => item._id !== p._id)
        const cancelledEntry = { ...p, status: PRESCRIPTION_STATUS.CANCELLED, pharmacistId, pharmacistName }
        return { ...prev, active: stillActive, cancelled: [cancelledEntry, ...prev.cancelled] }
      })
    } catch (err) {
      console.error('Cancel failed:', err)
    }
  }

  const submitDispense = async (finalRows, pendingActionValue) => {
    const { prescriptionIds } = pendingActionValue || {}
    setDispenseSubmitting(true)

    const targetPrescriptions = prescriptions.active.filter((p) => prescriptionIds.includes(p._id))
    const pid = patient?.id || patient?._id || patient?.patientId

    const unavailableRows = (finalRows || []).filter((row) => !row?.availabilityInfo?.inStock)
    unavailableRows.forEach((row) => {
      const requestedQty = Number(row.suggestedQty) || 0
      const stockQty = Number(row.availabilityInfo?.stockQty) || 0
      const shortage = Math.max(requestedQty - stockQty, 0)

      if (row.availabilityInfo?.label === 'Not Stocked by Hospital') {
        toast.error(`${row.drugName} is not available in the hospital inventory.`)
      } else if (shortage > 0) {
        toast.error(`Insufficient stock for ${row.drugName}, short by ${row.availabilityInfo?.inv ? formatStock(row.availabilityInfo.inv, shortage) : `${shortage} unit(s)`}.`)
      }
    })

    const dispensableRows = (finalRows || []).filter(
      (row) =>
        row?.availabilityInfo?.inStock &&
        Number(row.suggestedQty) > 0 &&
        row.hmoStatus !== 'rejected' &&
        (row.isPaid || row.hmoStatus === 'approved')
    )

    if (dispensableRows.length === 0) {
      toast.error('No approved or paid items available to dispense.')
      setDispenseSubmitting(false)
      return
    }

    const byPrescription = dispensableRows.reduce((acc, row) => {
      if (!acc[row.prescriptionId]) acc[row.prescriptionId] = []
      acc[row.prescriptionId].push({
        medicationId: row.medicationId,
        inventoryId: row.inventoryId,
        drugName: row.drugName,
        quantity: Number(row.suggestedQty) || 0,
      })
      return acc
    }, {})

    const isPrescriptionFullyFulfilled = (prescription) => {
      const meds = (prescription.medications || []).map((m, index) => ({ m, key: `${prescription._id}-${index}` }))
      // Exclude HMO-rejected items as they are not eligible for dispensing
      const activeMeds = meds.filter(({ m }) => {
        const billingStatus = getBillingStatusForMed(prescription, m)
        return billingStatus.hmoStatus !== 'rejected'
      })

      if (activeMeds.length === 0) return true

      return activeMeds.every(
        ({ m, key }) => m.dispensedStatus === 'dispensed' || dispensableRows.some((r) => r.key === key)
      )
    }

    const allFulfilled = targetPrescriptions.every(isPrescriptionFullyFulfilled)

    const hasInjection = targetPrescriptions.some((p) =>
      (p.medications || []).some((m) => m.medicationType === 'injection')
    )

    try {
      const dispenseCalls = Object.entries(byPrescription).map(([prescriptionId, items]) =>
        dispensesAPI.createDispense(prescriptionId, {
          items,
          pharmacistId,
          pharmacistName,
          status: PRESCRIPTION_STATUS.DISPENSED,
        })
      )

      await toast.promise(Promise.all(dispenseCalls), {
        loading: 'Dispensing medication...',
        success: 'Medication dispensed successfully',
        error: (err) => err?.response?.data?.message || err?.message || 'Failed to dispense',
      })

      if (allFulfilled) {
        if (hasInjection) {
          if (isViewingDependant) {
            await updateDependantStatus(incomingDependantId, { status: PATIENT_STATUS.AWAITING_INJECTION })
          } else {
            await updatePatientStatus(pid, { status: PATIENT_STATUS.AWAITING_INJECTION })
          }
          toast.success('Sent to nurse for injection')
        } else {
          if (isViewingDependant) {
            await updateDependantStatus(incomingDependantId, { status: PATIENT_STATUS.PHARMACY_COMPLETED })
          } else {
            await updatePatientStatus(pid, { status: PATIENT_STATUS.PHARMACY_COMPLETED })
          }
        }
      } else {
        toast('Prescription partially dispensed. Remaining items kept in queue.', { icon: 'ℹ️' })
      }

      const invRes = await getInventories()
      setInventory(invRes?.data ?? [])

      const presRes = await getPrescriptionByPatientId(patientId)
      const presData = presRes?.data ?? presRes
      const list = Array.isArray(presData) ? presData : presData ? [presData] : []

      const filtered = isViewingDependant
        ? list.filter((p) => p.dependantId === incomingDependantId)
        : list.filter((p) => !p.dependantId)

      const active = filtered.filter(
        (p) => ![PRESCRIPTION_STATUS.COMPLETED, PRESCRIPTION_STATUS.CANCELLED].includes(String(p.status).toLowerCase())
      )
      const history = filtered
        .filter((p) => String(p.status).toLowerCase() === PRESCRIPTION_STATUS.COMPLETED)
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      const cancelled = filtered
        .filter((p) => String(p.status).toLowerCase() === PRESCRIPTION_STATUS.CANCELLED)
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))

      setPrescriptions({ active, history, cancelled })

      setPatient((prev) =>
        isViewingDependant
          ? prev
          : {
              ...(prev || {}),
              status: allFulfilled
                ? (hasInjection ? PATIENT_STATUS.AWAITING_INJECTION : PATIENT_STATUS.PHARMACY_COMPLETED)
                : prev?.status,
            }
      )

      setDispenseModalRows(null)
    } catch (err) {
      console.error('Submission failed:', err)
    } finally {
      setDispenseSubmitting(false)
    }
  }

  const renderPrescriptionCard = (p, isHistory = false) => {
    const isForDependant = !!p.dependantId
    const dependant = isForDependant
      ? dependants.find((d) => d.id === p.dependantId || d._id === p.dependantId)
      : null
    const forName = isForDependant
      ? dependant ? `${dependant.firstName || ''} ${dependant.lastName || ''}`.trim() : 'Dependant'
      : `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim()
    const medRows = computeMedRows(p)
    const isOpen = isHistory || expandedIds.has(p._id)
    const totalPrescriptionAmount = medRows.reduce((sum, m) => sum + (Number(m.lineTotal) || 0), 0)

    return (
      <div key={p._id} className="border border-base-300 rounded-lg mb-3 overflow-hidden">
        <button
          type="button"
          onClick={() => !isHistory && toggleExpand(p._id)}
          className={`w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 text-left ${isHistory ? 'bg-base-200 opacity-70 cursor-default' : 'bg-base-100 hover:bg-base-200'}`}
        >
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm">{forName || 'Unknown'}</span>
              <span className={`badge badge-sm ${isForDependant ? 'badge-secondary' : 'badge-primary'} font-medium`}>
                {isForDependant ? 'Dependant' : 'Main Patient'}
              </span>
              <span className="capitalize badge badge-sm badge-ghost font-medium">{p.status}</span>
              <span className="badge badge-sm badge-outline text-primary font-bold">
                Total: ₦{totalPrescriptionAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="text-xs text-base-content/60">
              {p.createdAt ? formatNigeriaDateTime(p.createdAt) : '—'}
              {doctors[p.doctorId] && <> · Dr. {doctors[p.doctorId]}</>}
              {p.pharmacistName && <> · Pharmacist: {p.pharmacistName}</>}
              {' · '}{(p.medications || []).length} drug{(p.medications || []).length === 1 ? '' : 's'}
            </div>
          </div>
          {!isHistory && (
            <span className="text-xs text-base-content/50">{isOpen ? '▲ Collapse' : '▼ Expand'}</span>
          )}
        </button>

        {isOpen && (
          <div className="p-3 space-y-3 border-t border-base-200">
            {p.safetyOverride?.warnings?.length > 0 && (
              <div role="note" className="rounded-lg border border-warning px-4 py-3 text-sm">
                <p className="font-semibold">Prescribed despite a warning</p>
                {p.safetyOverride.warnings.map((w) => (
                  <p key={w.key}>
                    {w.drug}{w.against ? (w.type === 'allergy' ? `, allergy to ${w.against}` : ` with ${w.against}`) : ''}. {w.reason}
                  </p>
                ))}
                <p className="mt-1">
                  Reason{p.safetyOverride.byName ? ` from ${p.safetyOverride.byName}` : ''}: <strong>{p.safetyOverride.reason}</strong>
                </p>
              </div>
            )}
            {medRows.map((m) => renderMedCard(m, isHistory))}

            <div className="flex items-center justify-between p-3 bg-base-200/80 rounded-lg border border-base-300 font-semibold">
              <span className="text-sm text-base-content/80">Total Amount:</span>
              <span className="text-primary text-lg font-bold">
                ₦{totalPrescriptionAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>

            {!isHistory && (
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  className="btn btn-outline btn-primary btn-sm"
                  disabled={dispenseSubmitting || verifyingSaving || sendingToCashier || sendingToHmo || openingVerifyId !== null}
                  onClick={() => openVerification(p)}
                >
                  Verify & Edit
                </button>
                {p.procedureCoverage !== 'paid' && (<>
                <button
                  type="button"
                  className="btn btn-success btn-sm text-white"
                  disabled={dispenseSubmitting || verifyingSaving || sendingToCashier || sendingToHmo}
                  onClick={handleSendToCashier}
                >
                  {sendingToCashier ? <span className="loading loading-spinner loading-xs" /> : 'Send to Cashier'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm text-white"
                  disabled={dispenseSubmitting || verifyingSaving || sendingToCashier || sendingToHmo}
                  onClick={handleSendToHmo}
                >
                  {sendingToHmo ? <span className="loading loading-spinner loading-xs" /> : 'Send to HMO'}
                </button>
                </>)}
                <button
                  className="btn btn-primary btn-sm"
                  disabled={dispenseSubmitting}
                  onClick={() => handlePrescriptionAction(p)}
                >
                  Dispense
                </button>
                {/* Medicines can still be collected after discharge, but the prescription can no longer be cancelled */}
                <AdmissionLockGate
                  admissionId={p.admissionId}
                  fallback={<p className="self-center text-sm">Discharged over 5 hours ago. You can still dispense this, but not cancel it.</p>}
                >
                <button
                  className="btn btn-outline btn-error btn-sm"
                  disabled={dispenseSubmitting}
                  onClick={() => handleCancelPrescription(p)}
                >
                  Cancel Prescription
                </button>
                </AdmissionLockGate>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  const summarySubject = useMemo(() => {
    if (!isViewingDependant) {
      const guardian = patient || {}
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
      }
    }

    const dep = patient?.dependants?.find((d) => d.id === dependantId || d._id === dependantId) || incomingDependantSnapshot || {}
    const guardian = dep.patient || patient || {}
    const ownHmos = Array.isArray(guardian.hmos)
      ? guardian.hmos.filter((h) => h.dependantId === dep.id)
      : []

    return {
      id: dep.id || dependantId,
      fullName: `${dep.firstName || ''} ${dep.lastName || ''}`.trim() || dep.fullName || 'Dependant',
      gender: dep.gender || '—',
      dob: dep.dob || dep.dateOfBirth || dep.birthDate,
      phone: dep.phone || guardian.phone || guardian.phoneNumber,
      hospitalId: guardian.hospitalId,
      cardType: activeCardOf(dep, guardian),
      status: dep.status || incomingDependantSnapshot?.status || 'Unknown',
      statusSenderName: dep.statusSenderName || incomingDependantSnapshot?.statusSenderName,
      statusUser: dep.statusUser || incomingDependantSnapshot?.statusUser,
      updatedAt: dep.updatedAt || incomingDependantSnapshot?.updatedAt,
      hmos: ownHmos,
      relationshipType: dep.relationshipType,
      isDependant: true,
    }
  }, [isViewingDependant, patient, incomingDependantSnapshot, dependantId])

  return (
    <PharmacistLayout>
      {loading && <KolakLoader fullscreen />}

      <div className="p-0 sm:p-2 lg:p-6">
        <div className="mb-4 justify-between">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-2xl font-semibold text-primary">Prescription Details</h1>
            <button className="btn btn-primary btn-sm w-fit" onClick={() => navigate(-1)}>
              Back To Incoming
            </button>
          </div>

          <PatientDetailsCard
            patientId={patientId}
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

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-base-content">Consultations</h2>
            {consultationsLoading ? (
              <div className="py-8 flex justify-center">
                <KolakLoader />
              </div>
            ) : consultations.length === 0 ? (
              <div className="rounded-lg border border-dashed border-base-300 py-8 text-center text-sm text-base-content/50">
                No consultations found.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {consultations.map((consultation) => {
                  const consultationId = consultation.id || consultation._id
                  return (
                    <button
                      key={consultationId}
                      type="button"
                      onClick={() => setSelectedConsultation(consultation)}
                      className="rounded-lg border border-base-300 bg-base-100 p-4 text-left transition-colors hover:border-primary/50 hover:bg-base-200/60"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="badge badge-primary badge-sm">Consultation</span>
                        <span className="text-xs text-base-content/40">
                          {consultation.createdAt ? formatNigeriaDateTime(consultation.createdAt) : '—'}
                        </span>
                      </div>
                      <p className="line-clamp-1 text-sm font-medium">
                        {consultation.diagnosis || 'Pending diagnosis'}
                      </p>
                      {consultation.visitReason && (
                        <span className="badge badge-ghost badge-xs mt-2 capitalize">
                          {consultation.visitReason}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {/* Antenatal records are for women only: hidden for male patients and dependants */}
          {!isMaleGender(summarySubject?.gender) && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-base-content">Antenatal</h2>
              {antenatalLoading ? (
                <div className="py-8 flex justify-center">
                  <KolakLoader />
                </div>
              ) : antenatalRecords.length === 0 ? (
                <div className="rounded-lg border border-dashed border-base-300 py-8 text-center text-sm text-base-content/50">
                  No antenatal records found.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {antenatalRecords.map((rec, idx) => {
                    const present = pregnancyOf(rec)
                    return (
                      <button
                        key={rec.id || rec._id || idx}
                        type="button"
                        onClick={() => setSelectedAntenatal(rec)}
                        className="rounded-lg border border-base-300 bg-base-100 p-4 text-left transition-colors hover:border-accent/50 hover:bg-base-200/60"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="badge badge-accent badge-sm">Antenatal</span>
                          <span className="text-xs text-base-content/40">
                            {rec.createdAt ? formatNigeriaDateTime(rec.createdAt) : '—'}
                          </span>
                        </div>
                        <p className="line-clamp-1 text-sm font-medium">
                          {present?.EDD ? `EDD: ${formatNigeriaDate(present.EDD)}` : `Antenatal Record #${antenatalRecords.length - idx}`}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {present?.durationOfPregnancyInWeek != null && (
                            <span className="badge badge-ghost badge-xs">{present.durationOfPregnancyInWeek} wks</span>
                          )}
                          {(rec.createdByName || rec.doctorName || rec.nurseName) && (
                            <span className="badge badge-outline badge-xs">{rec.createdByName || rec.doctorName || rec.nurseName}</span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {isViewingDependant && incomingDependantSnapshot && (
            <div className="text-sm text-base-content/70 mb-3">
              Viewing prescriptions for <strong>{`${incomingDependantSnapshot.firstName || ''} ${incomingDependantSnapshot.lastName || ''}`.trim()}</strong>
              {incomingDependantSnapshot.relationshipType ? ` (${incomingDependantSnapshot.relationshipType})` : ''}
              {' '}· dependant of <strong>{patient?.firstName} {patient?.lastName}</strong>
            </div>
          )}

          <div>
            <SendPatientModal
              patientId={patientId}
              patient={patient}
              defaultDependantId={dependantId}
              defaultDependantLabel={summarySubject?.fullName}
              lockSubject
              onUpdated={() => {
                refreshQueueCount()
                navigate('/dashboard/pharmacist/incoming')
              }}
              allowedRoles={['nurse', 'medical-laboratory', 'labtechnician', 'pharmacist', 'cashier', 'hmo', 'doctor', 'medical-director']}
            />
          </div>
        </div>

        <div className="p-6 border rounded-xl bg-base-100">
          {loading ? (
            <div className="py-8 flex justify-center">
              <KolakLoader />
            </div>
          ) : error ? (
            <div className="text-error">Error loading prescriptions</div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 pb-2 border-b border-base-200 gap-2">
                <h3 className="font-semibold text-lg text-primary">Active Prescriptions</h3>
                <div className="badge badge-lg badge-primary/10 text-primary border-primary/20 font-bold px-3 py-3">
                  Total Amount: ₦{prescriptions.active.reduce((acc, p) => acc + computeMedRows(p).reduce((sum, m) => sum + (Number(m.lineTotal) || 0), 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
              {prescriptions.active.length ? (
                prescriptions.active.map((p) => renderPrescriptionCard(p, false))
              ) : (
                <div className="text-sm text-base-content/60">No data.</div>
              )}

              <h3 className="font-medium mt-6 mb-3">History</h3>
              {prescriptions.history.length ? (
                prescriptions.history.map((p) => renderPrescriptionCard(p, true))
              ) : (
                <div className="text-sm text-base-content/60">No data.</div>
              )}

              <h3 className="font-medium mt-6 mb-3">Cancelled</h3>
              {prescriptions.cancelled.length ? (
                prescriptions.cancelled.map((p) => renderPrescriptionCard(p, true))
              ) : (
                <div className="text-sm text-base-content/60">No data.</div>
              )}
            </>
          )}
        </div>

        <WhatChanged patientId={patientId} dependantId={dependantId} />

        {isSelectModalOpen && (
          <AddDrugModal
            setIsSelectModalOpen={setIsSelectModalOpen}
            prescriptionPatient={prescriptions.active[0]}
          />
        )}

        {dispenseModalRows && (
          <DispenseConfirmModal
            rows={dispenseModalRows}
            submitting={dispenseSubmitting}
            isSuperAdmin={isSuperAdmin}
            onCancel={() => setDispenseModalRows(null)}
            onConfirm={(finalRows) => submitDispense(finalRows, pendingAction)}
          />
        )}

        {selectedConsultation && (
          <ConsultationDetailModal
            consultation={selectedConsultation}
            prescriptions={selectedConsultation.prescriptions || []}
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

        <VerifyPrescriptionModal
          isOpen={!!editingPrescription}
          onClose={() => setEditingPrescription(null)}
          prescription={editingPrescription}
          inventory={inventory}
          onSave={handleSaveVerification}
          submitting={verifyingSaving}
        />
      </div>
    </PharmacistLayout>
  )
}

export default IncomingDetails
import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { NurseLayout } from '@/layouts/nurse'
import { getPatientById } from '@/services/api/patientsAPI'
import { getAdmissions } from '@/services/api/admissionApi'
import { getAllWards } from '@/services/api/wardAPI'
import { getAllBillings, getAllReceipts } from '@/services/api/billingAPI'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import ConfirmAdmissionModal from '@/pages/nurse/admitted/modal/ConfirmAdmissionModal'
import AdmissionHistoryTab from '@/components/admitted/AdmissionHistoryTab'
import WardBedBoard from '@/components/admitted/WardBedBoard'
import MedicationDoseScheduleTab from '@/components/admitted/MedicationDoseScheduleTab'
import KolakLoader from '@/components/common/KolakLoader'
import { isAdmissionPaymentCleared } from '@/utils/admissionBilling'
import toast from 'react-hot-toast'
import { FaBed, FaSearch } from 'react-icons/fa'
import { normalizeFloor, getSavedNurseFloor, saveNurseFloor } from '@/utils/nurseFloor'

const formatNaira = (value) => `₦${(Number(value) || 0).toLocaleString()}`

// Tabs that show one floor at a time. "Waiting for a bed" and "History" cover every floor.
const FLOOR_TABS = new Set(['admitted', 'bed-board', 'medication-schedule'])

// What a pending admission is waiting for, in ward language, plus the button the nurse needs.
const getPendingStep = (item) => {
  const { paymentInfo = {} } = item
  const isPaid = paymentInfo.status === 'paid'
  if (paymentInfo.isProcedureCovered && isPaid) {
    return { tone: 'success', status: 'Procedure paid', action: 'Admit patient', primary: true }
  }
  if (!item.hasPlacement) {
    return {
      tone: 'neutral',
      status: paymentInfo.isProcedureCovered ? 'Needs a bed' : 'Needs services & bed',
      action: paymentInfo.isProcedureCovered ? 'Choose bed' : 'Start',
      primary: true,
    }
  }
  if (isPaid) {
    return {
      tone: 'success',
      status: paymentInfo.totalAmount > 0 ? `Paid · ${formatNaira(paymentInfo.totalAmount)}` : 'Paid',
      action: 'Admit patient',
      primary: true,
    }
  }
  const waiverStatus = item.admission?.paymentWaiver?.status
  if (waiverStatus === 'approved') {
    return { tone: 'success', status: 'Approved without payment', action: 'Admit patient', primary: true }
  }
  if (item.admission?.pharmacyCheckStatus === 'pending') {
    return { tone: 'warning', status: 'With pharmacist · checking prices', action: 'View', primary: false }
  }
  if (paymentInfo.status === 'partial') {
    return {
      tone: 'warning',
      status: `Part paid · ${formatNaira(paymentInfo.paidAmount)} of ${formatNaira(paymentInfo.totalAmount)}`,
      action: 'View',
      primary: false,
    }
  }
  if (paymentInfo.status === 'unpaid') {
    return {
      tone: 'warning',
      status: paymentInfo.totalAmount > 0 ? `Waiting for payment · ${formatNaira(paymentInfo.totalAmount)}` : 'Waiting for payment',
      action: 'View',
      primary: false,
    }
  }
  return { tone: 'warning', status: 'With cashier · not billed yet', action: 'View', primary: false }
}

const TONE_DOT = {
  success: 'bg-success',
  warning: 'bg-warning',
  neutral: 'bg-base-content/30',
}

const StatusText = ({ tone, children }) => (
  <span className="inline-flex items-center gap-2 text-sm text-base-content/80">
    <span className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT[tone] || TONE_DOT.neutral}`} />
    {children}
  </span>
)

const SubjectLine = ({ item }) => {
  const parts = []
  if (item.displayId && item.displayId !== '—') parts.push(`ID ${item.displayId}`)
  if (item.type === 'dependant') {
    const owner = item.parentPatient
      ? `${item.parentPatient.firstName || ''} ${item.parentPatient.lastName || ''}`.trim()
      : ''
    parts.push(owner ? `${item.relationshipType || 'Dependant'} of ${owner}` : item.relationshipType || 'Dependant')
  }
  if (!parts.length) return null
  return <div className="text-xs text-base-content/60">{parts.join(' · ')}</div>
}

const AdmittedList = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [search, setSearch] = useState(location.state?.search || '')
  const [activeTab, setActiveTab] = useState(
    location.state?.activeTab === 'pending' ? 'pending' : 'admitted'
  )
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 8

  const [pending, setPending] = useState([])
  const [admitted, setAdmitted] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [confirmTarget, setConfirmTarget] = useState(null)
  const [availableWards, setAvailableWards] = useState([])
  const [allAdmissionsList, setAllAdmissionsList] = useState([])
  // Nurses usually work one floor, so remember the last one they picked.
  const [selectedFloor, setSelectedFloor] = useState(getSavedNurseFloor)

  const floorOptions = useMemo(() => {
    const floors = new Map()
    availableWards.forEach((ward) => {
      const label = String(ward.floorLocation || '').trim() || 'Main Wing'
      const key = normalizeFloor(label)
      if (!floors.has(key)) floors.set(key, label)
    })
    return Array.from(floors, ([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [availableWards])

  const selectedFloorWards = useMemo(
    () => availableWards.filter((ward) => normalizeFloor(ward.floorLocation) === selectedFloor),
    [availableWards, selectedFloor]
  )

  useEffect(() => {
    // Wait for the wards to load before judging the remembered floor.
    if (!floorOptions.length) return
    if (selectedFloor && !floorOptions.some((floor) => floor.key === selectedFloor)) {
      setSelectedFloor('')
    } else if (!selectedFloor && floorOptions.length === 1) {
      setSelectedFloor(floorOptions[0].key)
    }
  }, [floorOptions, selectedFloor])

  // Saving also tells the medication-due pop-up which floor to watch.
  useEffect(() => {
    if (selectedFloor !== getSavedNurseFloor()) saveNurseFloor(selectedFloor)
  }, [selectedFloor])

  const loadData = async () => {
    try {
      setLoading(true)
      setError(null)

      const [admissionsRes, wardsRes] = await Promise.allSettled([
        getAdmissions(),
        getAllWards(),
      ])

      const rawWards = wardsRes.status === 'fulfilled' ? (wardsRes.value?.data ?? wardsRes.value ?? []) : []
      const wardList = Array.isArray(rawWards) ? rawWards : (rawWards?.wards ?? [])
      const wardMap = new Map(wardList.map(w => [String(w._id || w.id), w.name]))
      const wardFloorMap = new Map()
      wardList.forEach((ward) => {
        const floorKey = normalizeFloor(ward.floorLocation)
        const keys = [ward._id, ward.id, ward.name]
        keys.filter(Boolean).forEach((key) => wardFloorMap.set(String(key).trim().toLowerCase(), floorKey))
      })

      const allAdmissions = admissionsRes.status === 'fulfilled'
        ? (() => {
            const raw = admissionsRes.value?.data ?? admissionsRes.value ?? []
            return Array.isArray(raw) ? raw : []
          })()
        : []

      setAvailableWards(wardList)
      setAllAdmissionsList(allAdmissions)

      if (admissionsRes.status === 'rejected') console.error('AdmittedList: getAdmissions failed', admissionsRes.reason)
      const activeAdmissions = allAdmissions.filter(
        (a) => !['discharged', 'cancelled'].includes(String(a.status || '').toLowerCase())
      )
      const admittedPatientIds = Array.from(new Set(
        activeAdmissions.map((admission) => String(admission.patientId || '')).filter(Boolean)
      ))
      let allBillings = []
      if (admittedPatientIds.length > 0) {
        try {
          const billingsRes = await getAllBillings({
            patientId: admittedPatientIds.join(','),
            skipErrorToast: true,
          })
          const raw = billingsRes?.data?.data ?? billingsRes?.data ?? billingsRes
          allBillings = Array.isArray(raw) ? raw : (raw?.billings ?? [])
        } catch (billingError) {
          console.error('AdmittedList: failed to load billing for admitted patients', billingError)
          toast.error('Admission billing information could not be loaded')
        }
      }

      const billingIds = Array.from(new Set(
        allBillings.map((bill) => String(bill.id || bill._id || '')).filter(Boolean)
      ))
      let allReceipts = []
      if (billingIds.length > 0) {
        try {
          const receiptsRes = await getAllReceipts({
            billingId: billingIds.join(','),
            skipErrorToast: true,
          })
          const raw = receiptsRes?.data?.data ?? receiptsRes?.data ?? receiptsRes
          allReceipts = Array.isArray(raw) ? raw : (raw?.receipts ?? [])
        } catch (receiptError) {
          console.error('AdmittedList: failed to load admission receipts', receiptError)
          toast.error('Admission payment receipts could not be loaded')
        }
      }

      // Resolve missing parent patients for dependants so their Patient ID is always available
      const missingPatientIds = Array.from(new Set(
        activeAdmissions
          .filter(a => a.dependantId && (!a.patient?.hospitalId && !a.dependant?.patient?.hospitalId))
          .map(a => a.patientId)
          .filter(Boolean)
      ))
      const patientMap = new Map()
      if (missingPatientIds.length > 0) {
        const fetched = await Promise.allSettled(missingPatientIds.map(id => getPatientById(id)))
        fetched.forEach(res => {
          if (res.status === 'fulfilled') {
            const p = res.value?.data?.data ?? res.value?.data
            if (p && (p.id || p._id)) patientMap.set(String(p.id || p._id), p)
          }
        })
      }

      const buildItem = (admission) => {
        const isDependant = !!admission.dependantId
        const source = isDependant ? admission.dependant : admission.patient
        const parentPatient = isDependant ? (admission.patient || admission.dependant?.patient || patientMap.get(String(admission.patientId))) : null
        const parentHospitalId = isDependant
          ? (parentPatient?.hospitalId || admission.patient?.hospitalId || admission.dependant?.patient?.hospitalId || patientMap.get(String(admission.patientId))?.hospitalId)
          : (source?.hospitalId || admission.patient?.hospitalId || patientMap.get(String(admission.patientId))?.hospitalId)
        const displayId = parentHospitalId || '—'

        // Normalize bed number: avoid "Bed Bed X"
        const cleanBed = String(admission.bedNumber || '').trim().replace(/^bed\s*/i, '')
        const hasValidBed = cleanBed && !cleanBed.toLowerCase().includes('unassigned')
        const isConfirmedByNurse = !!(admission.confirmedAt && hasValidBed)
        const placementBed = String(admission.placementBedNumber || '').trim().replace(/^bed\s*/i, '')
        const hasPlacement = !!(
          admission.placementConfirmedAt &&
          admission.placementWardId &&
          placementBed &&
          !placementBed.toLowerCase().includes('unassigned')
        )

        // Resolve ward name (translates raw UUID to proper human-readable ward name)
        // Any admission that the nurses have not assigned bed or ward to yet should be blank
        const rawWardKey = String(
          isConfirmedByNurse
            ? admission.wardId || admission.ward || ''
            : admission.placementWardId || ''
        )
        const resolvedWard = isConfirmedByNurse || hasPlacement
          ? (wardMap.get(rawWardKey) || admission.wardName || (rawWardKey && !rawWardKey.includes('-') ? rawWardKey : null) || '')
          : ''
        const floorKey =
          wardFloorMap.get(String(isConfirmedByNurse ? admission.wardId : admission.placementWardId || '').trim().toLowerCase()) ||
          wardFloorMap.get(String(isConfirmedByNurse ? admission.wardName || admission.ward : resolvedWard).trim().toLowerCase()) ||
          ''
        const finalBed = isConfirmedByNurse ? cleanBed : hasPlacement ? placementBed : ''

        // Resolve linked billing & payment info for admission
        const admissionIdStr = String(admission._id || admission.id || '')
        const patientIdStr = String(admission.patientId || '')
        const dependantIdStr = admission.dependantId ? String(admission.dependantId) : null

        const matchedBillsById = new Map()
        const addMatchedBill = (bill) => {
          const billId = String(bill?.id || bill?._id || '')
          if (billId) matchedBillsById.set(billId, bill)
        }
        if (admission.billId) {
          const bDirect = allBillings.find(b => String(b.id || b._id) === String(admission.billId))
          if (bDirect) addMatchedBill(bDirect)
        }
        const itemMatched = allBillings.filter(b =>
          Array.isArray(b.itemDetails) && b.itemDetails.some(it => String(it.admissionId || '') === admissionIdStr)
        )
        itemMatched.forEach(addMatchedBill)
        if (matchedBillsById.size === 0 && admission.consultationId) {
          const consultBills = allBillings.filter(b => {
            const bPatient = String(b.patientId || b.patient?.id || b.patient?._id || '')
            const bDep = b.dependantId ? String(b.dependantId) : null
            const sameSubject = dependantIdStr ? bDep === dependantIdStr : bPatient === patientIdStr
            return sameSubject && Array.isArray(b.itemDetails) && b.itemDetails.some(it =>
              it.code === 'admission' || it.code === 'bed' || String(it.admissionId || '') === admissionIdStr
            )
          })
          consultBills.forEach(addMatchedBill)
        }

        // Match bills covering this procedure for procedure-linked admissions
        const isProcedureLinked = !!(admission.isProcedureLinked || admission.coveredByProcedure || admission.surgeryId || admission.appointmentId)
        const apptId = admission.appointmentId ? String(admission.appointmentId) : null
        const surgId = admission.surgeryId ? String(admission.surgeryId) : null
        const procedureChargeId = admission.serviceChargeId ? String(admission.serviceChargeId) : null
        const procName = admission.procedureName ? String(admission.procedureName).toLowerCase().trim() : null

        if (isProcedureLinked) {
          const procBills = allBillings.filter(b => {
            const bPatient = String(b.patientId || b.patient?.id || b.patient?._id || '')
            const bDep = b.dependantId ? String(b.dependantId) : null
            const sameSubject = dependantIdStr ? bDep === dependantIdStr : bPatient === patientIdStr
            if (!sameSubject) return false

            return Array.isArray(b.itemDetails) && b.itemDetails.some(it => {
              if (apptId && String(it.appointmentId || '') === apptId) return true
              if (surgId && String(it.surgeryId || '') === surgId) return true
              if (procedureChargeId && String(it.serviceChargeId || '') === procedureChargeId) return true
              if (String(it.code || '').toUpperCase() === 'SURGERY') {
                if (!procName) return true
                const itDesc = String(it.description || '').toLowerCase()
                return itDesc.includes(procName) || procName.includes(itDesc)
              }
              return false
            })
          })

          procBills.forEach(addMatchedBill)
        }

        const matchedBills = Array.from(matchedBillsById.values())
        let totalAmount = 0
        let totalPaid = 0

        if (matchedBills.length > 0) {
          matchedBills.forEach(bill => {
            const billIdStr = String(bill.id || bill._id || '')
            const billItems = Array.isArray(bill.itemDetails) ? bill.itemDetails : []
            let relatedItems = billItems.filter(it =>
              String(it.admissionId || '') === admissionIdStr ||
              (isProcedureLinked && (
                (apptId && String(it.appointmentId || '') === apptId) ||
                (surgId && String(it.surgeryId || '') === surgId) ||
                (procedureChargeId && String(it.serviceChargeId || '') === procedureChargeId)
              ))
            )
            const directBill = String(admission.billId || '') === billIdStr
            if (
              relatedItems.length === 0 &&
              directBill &&
              !billItems.some(it => it.admissionId || it.appointmentId || it.surgeryId)
            ) {
              relatedItems = billItems
            }
            if (relatedItems.length === 0 && admission.consultationId) {
              relatedItems = billItems.filter(it =>
                it.code === 'admission' || it.code === 'bed'
              )
            }

            const lineTotal = (line) => {
              const storedTotal = Number(line.total)
              if (Number.isFinite(storedTotal)) return Math.max(0, storedTotal)
              return Math.max(
                0,
                (Number(line.quantity) || 1) * (Number(line.unitPrice ?? line.price) || 0)
              )
            }
            const billItemSubtotal = billItems.reduce((sum, line) => sum + lineTotal(line), 0)
            const relatedSubtotal = relatedItems.reduce((sum, line) => sum + lineTotal(line), 0)
            const billTotal = Math.max(0, Number(bill.totalAmount) || 0)
            const relatedShare = billItemSubtotal > 0
              ? Math.min(1, relatedSubtotal / billItemSubtotal)
              : directBill
                ? 1
                : 0
            const admissionBillTotal = Math.round(billTotal * relatedShare)
            totalAmount += admissionBillTotal

            const receipts = allReceipts.filter(r =>
              String(r.billingId || r.billing?.id || r.billing?._id || '') === billIdStr &&
              String(r.status || '').toLowerCase() === 'paid'
            )
            const billPaid = receipts.reduce((sum, receipt) => sum + (Number(receipt.amountPaid) || 0), 0)
            totalPaid += Math.min(admissionBillTotal, Math.round(billPaid * relatedShare))
          })
        }

        // If no matched bills found by items/id, check if admission has estimated fee in admission.admissions
        if (totalAmount === 0 && Array.isArray(admission.admissions) && admission.admissions.length > 0) {
          const estimated = admission.admissions.reduce(
            (sum, it) => sum + (Number(it.amount) || 0) * Math.max(1, Number(it.billingDays) || 1),
            0
          )
          if (estimated > 0 && !admission.isBilled) totalAmount = estimated
        }

        // If procedure-linked and no bills yet, track estimated procedure price
        if (totalAmount === 0 && isProcedureLinked && Number(admission.procedurePrice) > 0) {
          totalAmount = Number(admission.procedurePrice)
        }

        let status = 'unbilled'
        if (
          (totalAmount > 0 && totalPaid >= totalAmount) ||
          isAdmissionPaymentCleared(admission, matchedBills)
        ) {
          status = 'paid'
        } else if (totalPaid > 0) {
          status = 'partial'
        } else if (totalAmount > 0 || admission.isBilled || (admission.billId && matchedBills.length > 0)) {
          status = 'unpaid'
        } else {
          status = 'unbilled'
        }

        const outstandingAmount = Math.max(0, totalAmount - totalPaid)
        const paymentInfo = {
          status,
          totalAmount,
          paidAmount: totalPaid,
          outstandingAmount,
          isCleared: status === 'paid',
          isProcedureCovered: isProcedureLinked,
          procedureName: admission.procedureName || null,
          procedurePrice: Number(admission.procedurePrice) || 0,
        }

        return {
          type: isDependant ? 'dependant' : 'patient',
          key: `admission-${admission._id || admission.id}`,
          patientId: admission.patientId,
          dependantId: admission.dependantId || null,
          displayId,
          name: `${source?.firstName || ''} ${source?.lastName || ''}`.trim() || 'Unknown',
          ward: resolvedWard,
          floorKey,
          bedNumber: finalBed,
          isConfirmed: isConfirmedByNurse,
          hasPlacement,
          admittedAt: admission.confirmedAt || admission.admittedAt || admission.createdAt,
          relationshipType: isDependant ? source?.relationshipType : null,
          parentPatient,
          admission,
          paymentInfo,
          raw: source,
        }
      }

      // Only final nurse confirmation makes an admission active in a ward.
      const pendingItems = activeAdmissions.filter(a => {
        const b = String(a.bedNumber || '').trim().replace(/^bed\s*/i, '')
        return !a.confirmedAt || !b || b.toLowerCase().includes('unassigned')
      }).map(buildItem)

      const admittedItems = activeAdmissions.filter(a => {
        const b = String(a.bedNumber || '').trim().replace(/^bed\s*/i, '')
        return !!a.confirmedAt && !!b && !b.toLowerCase().includes('unassigned')
      }).map(buildItem)

      setPending(pendingItems)
      setAdmitted(admittedItems)
    } catch (err) {
      console.error('Failed to load admissions', err)
      setError('Failed to load admitted patients directory')
      toast.error('Failed to load admissions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData() }, [])

  const floorAdmitted = useMemo(
    () => admitted.filter((item) => item.floorKey === selectedFloor),
    [admitted, selectedFloor]
  )
  const list = activeTab === 'pending' ? pending : floorAdmitted

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(item =>
      item.name.toLowerCase().includes(q) ||
      String(item.ward).toLowerCase().includes(q) ||
      String(item.bedNumber).toLowerCase().includes(q) ||
      String(item.displayId || '').toLowerCase().includes(q)
    )
  }, [list, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filtered.slice(start, start + itemsPerPage)
  }, [filtered, currentPage])

  useEffect(() => { setCurrentPage(1) }, [activeTab, search, selectedFloor])

  const openAdmission = (item, targetTab) => {
    const admissionId = item.admission?._id || item.admission?.id
    const patientPath = item.dependantId
      ? `/dashboard/nurse/admitted/${item.patientId}/dependant/${item.dependantId}`
      : `/dashboard/nurse/admitted/${item.patientId}`
    const admissionPath = admissionId
      ? `${patientPath}?admissionId=${encodeURIComponent(admissionId)}`
      : patientPath

    navigate(admissionPath, {
      state: {
        admission: item.admission,
        dependantId: item.dependantId,
        dependantSnapshot: item.type === 'dependant' ? item.raw : null,
        patientSnapshot: item.parentPatient || (item.type === 'patient' ? item.raw : null),
        activeTab: targetTab || (activeTab === 'medication-schedule' ? 'treatment' : undefined),
        from: 'admitted',
      }
    })
  }

  const handleConfirmAdmit = (item) => {
    setConfirmTarget(item)
  }

  if (loading) {
    return (
      <NurseLayout>
        <KolakLoader fullscreen />
      </NurseLayout>
    )
  }

  if (error) {
    return (
      <NurseLayout>
        <div className="flex items-center justify-center flex-1 px-4 py-16">
          <div className="text-center bg-base-100 p-8 rounded-2xl shadow-sm border border-base-200 max-w-md">
            <p className="text-sm font-semibold text-error mb-4">{error}</p>
            <button
              onClick={loadData}
              className="btn btn-primary btn-sm rounded-xl font-medium"
            >
              Try Again
            </button>
          </div>
        </div>
      </NurseLayout>
    )
  }

  const tabs = [
    { key: 'pending', label: 'Waiting for a bed', count: pending.length },
    { key: 'admitted', label: 'On the ward', count: selectedFloor ? floorAdmitted.length : admitted.length },
    { key: 'bed-board', label: 'Bed board' },
    { key: 'medication-schedule', label: 'Medication doses' },
    { key: 'history', label: 'History' },
  ]
  const needsFloor = FLOOR_TABS.has(activeTab)
  const showSearch = activeTab === 'pending' || activeTab === 'admitted'
  const tabClass = (selected) =>
    `-mb-px flex shrink-0 items-center whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
      selected
        ? 'border-primary text-primary'
        : 'border-transparent text-base-content/60 hover:text-base-content'
    }`

  return (
    <NurseLayout>
      <section className="min-w-0 space-y-4">
        <h1 className="text-xl font-semibold text-base-content sm:text-2xl">Ward admissions</h1>

        <div className="rounded-2xl border border-base-200 bg-base-100">
          <div className="flex overflow-x-auto overflow-y-hidden border-b border-base-200 px-2" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={tabClass(activeTab === tab.key)}
              >
                {tab.label}
                {Number.isFinite(tab.count) && (
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                      tab.key === 'pending' && tab.count > 0
                        ? 'bg-warning/25 text-base-content'
                        : 'bg-base-200 text-base-content/70'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {(needsFloor || showSearch) && (
            <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
              {needsFloor && (
                <select
                  aria-label="Floor"
                  value={selectedFloor}
                  onChange={(event) => {
                    setSelectedFloor(event.target.value)
                    setSearch('')
                  }}
                  className="select select-bordered select-sm w-full sm:w-56"
                >
                  <option value="">Choose floor</option>
                  {floorOptions.map((floor) => (
                    <option key={floor.key} value={floor.key}>{floor.label}</option>
                  ))}
                </select>
              )}
              {showSearch && (
                <label className="input input-bordered input-sm flex w-full items-center gap-2 sm:ml-auto sm:w-72">
                  <FaSearch className="h-3.5 w-3.5 text-base-content/40" />
                  <input
                    type="text"
                    className="grow"
                    placeholder="Search name, ward or bed"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              )}
            </div>
          )}
        </div>

        {activeTab === 'history' ? (
          <AdmissionHistoryTab userRole="nurse" />
        ) : needsFloor && !selectedFloor ? (
          <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 p-10 text-center">
            <FaBed className="mx-auto mb-3 h-10 w-10 text-base-content/20" />
            <p className="font-semibold text-base-content">Choose your floor above</p>
          </div>
        ) : activeTab === 'bed-board' ? (
          <WardBedBoard
            userRole="nurse"
            floorWardIds={selectedFloorWards.map((ward) => ward.id || ward._id).filter(Boolean)}
          />
        ) : activeTab === 'medication-schedule' ? (
          <MedicationDoseScheduleTab
            userRole="nurse"
            wardIds={selectedFloorWards.map((ward) => ward.id || ward._id).filter(Boolean)}
            onNavigateToAdmission={(item) => openAdmission(item)}
          />
        ) : (
          <>
            {/* Phones and tablets */}
            <div className="flex flex-col gap-3 lg:hidden">
              {paginated.map((item) => (
                activeTab === 'pending' ? (
                  <PendingCard key={item.key} item={item} onConfirm={() => handleConfirmAdmit(item)} />
                ) : (
                  <AdmittedCard key={item.key} item={item} onOpen={() => openAdmission(item)} />
                )
              ))}
            </div>

            {/* Desktop */}
            {paginated.length > 0 && (
              <div className="hidden overflow-hidden rounded-2xl border border-base-200 bg-base-100 lg:block">
                <table className="table w-full">
                  <thead className="text-xs text-base-content/60">
                    <tr>
                      <th className="px-4 py-3 font-medium">Patient</th>
                      <th className="px-4 py-3 font-medium">Ward & bed</th>
                      <th className="px-4 py-3 font-medium">{activeTab === 'pending' ? 'Status' : 'Admitted'}</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {paginated.map((item) => {
                      const step = activeTab === 'pending' ? getPendingStep(item) : null
                      return (
                        <tr key={item.key} className="hover:bg-base-200/40">
                          <td className="px-4 py-3">
                            <div className="font-medium text-base-content">{item.name}</div>
                            <SubjectLine item={item} />
                          </td>
                          <td className="px-4 py-3 text-base-content/80">
                            {item.ward || item.bedNumber ? (
                              <>
                                {[item.ward, item.bedNumber ? `Bed ${item.bedNumber}` : null].filter(Boolean).join(' · ')}
                                {item.hasPlacement && !item.isConfirmed && (
                                  <span className="text-base-content/50"> (planned)</span>
                                )}
                              </>
                            ) : (
                              <span className="text-base-content/40">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {step ? (
                              <StatusText tone={step.tone}>{step.status}</StatusText>
                            ) : (
                              <div className="space-y-1">
                                <div className="text-base-content/80">{formatNigeriaDateTimeShort(item.admittedAt)}</div>
                                {item.admission?.dischargeReady && (
                                  <StatusText tone="warning">Ready to go home</StatusText>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {step ? (
                              <button
                                onClick={() => handleConfirmAdmit(item)}
                                className={`btn btn-sm ${step.primary ? 'btn-primary' : 'btn-outline'}`}
                              >
                                {step.action}
                              </button>
                            ) : (
                              <button onClick={() => openAdmission(item)} className="btn btn-sm btn-outline">
                                Open
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex justify-center">
                <div className="join border border-base-200 bg-base-100">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="join-item btn btn-sm"
                  >
                    Prev
                  </button>
                  {getPageNumbers(currentPage, totalPages).map((page, idx) =>
                    page === '...' ? (
                      <button key={`ellipsis-${idx}`} className="join-item btn btn-sm btn-disabled">…</button>
                    ) : (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        className={`join-item btn btn-sm ${page === currentPage ? 'btn-primary' : ''}`}
                      >
                        {page}
                      </button>
                    )
                  )}
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="join-item btn btn-sm"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

            {paginated.length === 0 && (
              <div className="rounded-2xl border border-base-200 bg-base-100 p-10 text-center">
                <FaBed className="mx-auto mb-3 h-10 w-10 text-base-content/20" />
                <p className="font-semibold text-base-content">
                  {search
                    ? `No patients match "${search}"`
                    : activeTab === 'pending'
                      ? 'No one is waiting for a bed'
                      : 'No patients on this floor'}
                </p>
              </div>
            )}
          </>
        )}
      </section>

      <ConfirmAdmissionModal
        isOpen={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        item={confirmTarget}
        onConfirmed={loadData}
        availableWards={availableWards}
        existingAdmissions={allAdmissionsList}
      />
    </NurseLayout>
  )
}

const getPageNumbers = (current, total) => {
  const delta = 1
  const pages = []
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || (i >= current - delta && i <= current + delta)) {
      pages.push(i)
    }
  }
  const withEllipsis = []
  let prev = null
  for (const p of pages) {
    if (prev !== null && p - prev > 1) withEllipsis.push('...')
    withEllipsis.push(p)
    prev = p
  }
  return withEllipsis
}

const PendingCard = ({ item, onConfirm }) => {
  const step = getPendingStep(item)
  return (
    <div className="space-y-3 rounded-2xl border border-base-200 bg-base-100 p-4">
      <div className="min-w-0">
        <p className="truncate font-semibold text-base-content">{item.name}</p>
        <SubjectLine item={item} />
      </div>
      {(item.ward || item.bedNumber) && (
        <p className="text-sm text-base-content/80">
          {[item.ward, item.bedNumber ? `Bed ${item.bedNumber}` : null].filter(Boolean).join(' · ')}
          {item.hasPlacement && !item.isConfirmed && <span className="text-base-content/50"> (planned)</span>}
        </p>
      )}
      <StatusText tone={step.tone}>{step.status}</StatusText>
      <button
        onClick={onConfirm}
        className={`btn btn-sm w-full ${step.primary ? 'btn-primary' : 'btn-outline'}`}
      >
        {step.action}
      </button>
    </div>
  )
}

const AdmittedCard = ({ item, onOpen }) => (
  <div className="space-y-3 rounded-2xl border border-base-200 bg-base-100 p-4">
    <div className="min-w-0">
      <p className="truncate font-semibold text-base-content">{item.name}</p>
      <SubjectLine item={item} />
    </div>
    <div className="space-y-1 text-sm text-base-content/80">
      <p>{[item.ward, item.bedNumber ? `Bed ${item.bedNumber}` : null].filter(Boolean).join(' · ')}</p>
      <p className="text-base-content/60">Admitted {formatNigeriaDateTimeShort(item.admittedAt)}</p>
      {item.admission?.dischargeReady && <StatusText tone="warning">Ready to go home</StatusText>}
    </div>
    <button onClick={onOpen} className="btn btn-sm btn-outline w-full">
      Open
    </button>
  </div>
)

export default AdmittedList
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
import AdmissionListTabs from '@/components/admitted/AdmissionListTabs'
import WardBedBoard from '@/components/admitted/WardBedBoard'
import MedicationDoseScheduleTab from '@/components/admitted/MedicationDoseScheduleTab'
import KolakLoader from '@/components/common/KolakLoader'
import { isAdmissionPaymentCleared } from '@/utils/admissionBilling'
import toast from 'react-hot-toast'
import { FaBed, FaSearch, FaNotesMedical, FaCheckCircle, FaExclamationTriangle, FaCoins, FaClock, FaTh, FaPills } from 'react-icons/fa'

const normalizeFloor = (floor) => String(floor || 'Main Wing').trim().toLowerCase()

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
  const [selectedFloor, setSelectedFloor] = useState('')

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
    if (selectedFloor && !floorOptions.some((floor) => floor.key === selectedFloor)) {
      setSelectedFloor('')
    }
  }, [floorOptions, selectedFloor])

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

  return (
    <NurseLayout>
      <section className="space-y-4 sm:space-y-6 min-w-0">
        {/* Header Title */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
                    <FaBed className="w-6 h-6" />
                  </div>
                  <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-base-content">Admitted Patients</h1>
                    <p className="text-xs sm:text-sm text-base-content/60">
                      Inpatient admission verification, bed assignment, and continuous nursing care
                    </p>
                  </div>
                </div>
              </div>
            </div>

                <AdmissionListTabs
                  selectedTab={activeTab === 'history' ? 'history' : 'admitted'}
                  onSelect={(tab) => setActiveTab(tab)}
                  currentKey="admitted"
                  currentLabel="Ward Admissions"
                  currentCount={admitted.length}
                />

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-base-100 p-4 rounded-2xl border border-base-200 shadow-sm">
              <div>
                <label htmlFor="nurse-floor-filter" className="text-sm font-bold text-base-content">
                  Select floor
                </label>
                <p className="text-xs text-base-content/60">
                  {activeTab === 'history'
                    ? 'Admission history includes all floors.'
                    : activeTab === 'pending'
                    ? 'Pending admissions are available across all floors.'
                    : 'Patient lists and medication doses are limited to the selected floor.'}
                </p>
              </div>
              <select
                id="nurse-floor-filter"
                value={selectedFloor}
                onChange={(event) => {
                  setSelectedFloor(event.target.value)
                  setSearch('')
                }}
                className="select select-bordered w-full sm:max-w-xs sm:ml-auto"
              >
                <option value="">Choose a floor to continue</option>
                {floorOptions.map((floor) => (
                  <option key={floor.key} value={floor.key}>{floor.label}</option>
                ))}
              </select>
            </div>

            {activeTab === 'history' ? (
              <AdmissionHistoryTab userRole="nurse" />
            ) : activeTab === 'pending' || selectedFloor ? (
            <>
            {/* Segmented Filter Pills & Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-base-100 p-2.5 sm:p-3 rounded-2xl border border-base-200 shadow-sm">
              <div className="inline-flex p-1 bg-base-200 rounded-xl gap-1 w-full sm:w-auto overflow-x-auto">
                <button
                  onClick={() => setActiveTab('admitted')}
                  className={`px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 flex-1 sm:flex-none whitespace-nowrap ${
                    activeTab === 'admitted'
                      ? 'bg-primary text-primary-content shadow-sm'
                      : 'text-base-content/70 hover:text-base-content'
                  }`}
                >
                  <FaBed className="w-3.5 h-3.5" />
                  Currently Admitted ({floorAdmitted.length})
                </button>
                <button
                  onClick={() => setActiveTab('pending')}
                  className={`px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 flex-1 sm:flex-none whitespace-nowrap ${
                    activeTab === 'pending'
                      ? 'bg-primary text-primary-content shadow-sm'
                      : 'text-base-content/70 hover:text-base-content'
                  }`}
                >
                  Pending Admission ({pending.length})
                </button>
                <button
                  onClick={() => setActiveTab('bed-board')}
                  className={`px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 flex-1 sm:flex-none whitespace-nowrap ${
                    activeTab === 'bed-board'
                      ? 'bg-primary text-primary-content shadow-sm'
                      : 'text-base-content/70 hover:text-base-content'
                  }`}
                >
                  <FaTh className="w-3.5 h-3.5" />
                  Ward Bed Board
                </button>
                <button
                  onClick={() => setActiveTab('medication-schedule')}
                  className={`px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 flex-1 sm:flex-none whitespace-nowrap ${
                    activeTab === 'medication-schedule'
                      ? 'bg-primary text-primary-content shadow-sm'
                      : 'text-base-content/70 hover:text-base-content'
                  }`}
                >
                  <FaPills className="w-3.5 h-3.5" />
                  Next Medication Doses
                </button>
              </div>

              <div className="relative w-full sm:w-80">
                <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base-content/40 text-sm" />
                <input
                  type="text"
                  placeholder="Search by patient, ward, bed..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="input input-sm sm:input-md input-bordered w-full pl-9 rounded-xl text-xs sm:text-sm"
                />
              </div>
            </div>

            {activeTab === 'bed-board' ? (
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
            {/* Mobile Card List (< lg) */}
            <div className="flex flex-col gap-3 lg:hidden">
              {paginated.map((item) => (
                activeTab === 'pending' ? (
                  <PendingCard
                    key={item.key}
                    item={item}
                    onConfirm={() => handleConfirmAdmit(item)}
                  />
                ) : (
                  <AdmittedCard key={item.key} item={item} onOpen={() => openAdmission(item)} />
                )
              ))}
            </div>

            {/* Desktop DataTable (>= lg) */}
            <div className="hidden lg:block bg-base-100 rounded-2xl shadow-sm border border-base-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="table w-full">
                  <thead className="bg-base-200/60 text-xs uppercase tracking-wider text-base-content/70">
                    <tr>
                      <th className="py-3.5 px-4">Patient Profile</th>
                      <th className="py-3.5 px-4">Record Type</th>
                      <th className="py-3.5 px-4">Ward & Bed Number</th>
                      {activeTab === 'pending' ? (
                        <th className="py-3.5 px-4">Billing / Payment</th>
                      ) : (
                        <>
                          <th className="py-3.5 px-4">Admitted Timestamp</th>
                        </>
                      )}
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-base-200 text-sm">
                    {paginated.map((item) => (
                      <tr key={item.key} className="hover:bg-base-200/40 transition-colors">
                        <td className="py-3.5 px-4 font-medium">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                              {item.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-base-content">{item.name}</span>
                                {item.admission?.dischargeReady && (
                                  <span className="badge badge-warning badge-xs font-bold animate-pulse">
                                    Ready for Discharge
                                  </span>
                                )}
                              </div>
                              {item.displayId && item.displayId !== '—' && (
                                <div className="text-xs text-base-content/60 font-mono">
                                  ID: {item.displayId}
                                </div>
                              )}
                              {item.parentPatient && (
                                <div className="text-xs text-base-content/50">
                                  Beneficiary of {item.parentPatient.firstName} {item.parentPatient.lastName}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 max-w-[190px]">
                          {item.type === 'dependant' ? (
                            <span className="badge badge-info badge-sm inline-flex h-auto max-w-full whitespace-normal break-words leading-tight text-center">
                              Dependant ({item.relationshipType || 'Family'})
                            </span>
                          ) : (
                            <span className="badge badge-ghost badge-sm font-medium">Patient</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {item.ward || item.bedNumber ? (
                            <div className="flex items-center gap-2">
                              {item.ward && <span className="font-medium text-base-content">{item.ward}</span>}
                              {item.bedNumber && (
                                <span className="badge badge-outline badge-sm text-xs">
                                  Bed {item.bedNumber}
                                </span>
                              )}
                              {item.hasPlacement && !item.isConfirmed && (
                                <span className="badge badge-info badge-xs">Proposed · not reserved</span>
                              )}
                            </div>
                          ) : null}
                        </td>
                        {activeTab === 'pending' ? (
                          <td className="py-3.5 px-4 min-w-0 max-w-[220px]">
                            {item.paymentInfo?.isProcedureCovered && (
                              <div className="mb-1 min-w-0">
                                <span className="badge badge-primary badge-xs inline-flex h-auto max-w-full whitespace-normal break-words leading-tight" title={item.paymentInfo.procedureName || 'Procedure Package'}>
                                  🏥 {item.paymentInfo.procedureName || 'Procedure Package'}
                                </span>
                              </div>
                            )}
                            {item.paymentInfo?.status === 'paid' && (
                              <div className="flex min-w-0 flex-col items-start gap-0.5">
                                <span className="badge badge-success badge-sm max-w-full whitespace-normal break-words leading-tight">
                                  <FaCheckCircle className="w-3 h-3" /> Fully Paid
                                </span>
                                {item.paymentInfo.totalAmount > 0 && (
                                  <span className="text-[11px] font-medium text-success/90">
                                    ₦{item.paymentInfo.totalAmount.toLocaleString()}
                                  </span>
                                )}
                              </div>
                            )}
                            {item.paymentInfo?.status === 'partial' && (
                              <div className="flex min-w-0 flex-col items-start gap-0.5">
                                <span className="badge badge-warning badge-sm max-w-full whitespace-normal break-words leading-tight">
                                  <FaCoins className="w-3 h-3" /> Partial Payment
                                </span>
                                <span className="text-[11px] font-medium text-warning-content/90">
                                  ₦{item.paymentInfo.paidAmount.toLocaleString()} / ₦{item.paymentInfo.totalAmount.toLocaleString()}
                                </span>
                              </div>
                            )}
                            {item.paymentInfo?.status === 'unpaid' && (
                              <div className="flex min-w-0 flex-col items-start gap-0.5">
                                <span className="badge badge-error badge-sm max-w-full whitespace-normal break-words leading-tight">
                                  <FaExclamationTriangle className="w-3 h-3" /> Unpaid Bill
                                </span>
                                {item.paymentInfo.totalAmount > 0 && (
                                  <span className="text-[11px] font-medium text-error/90">
                                    ₦{item.paymentInfo.totalAmount.toLocaleString()} due
                                  </span>
                                )}
                              </div>
                            )}
                            {item.paymentInfo?.status === 'unbilled' && (
                              <div className="flex flex-col gap-0.5">
                                <span className="badge badge-ghost badge-sm font-semibold text-base-content/60 gap-1">
                                  <FaClock className="w-3 h-3" /> Not Yet Billed
                                </span>
                              </div>
                            )}
                          </td>
                        ) : (
                          <>
                            <td className="py-3.5 px-4 text-xs font-medium text-base-content/80">
                              <div className="flex flex-col gap-1">
                                <span>{formatNigeriaDateTimeShort(item.admittedAt)}</span>
                                {item.admission?.dischargeReady && (
                                  <span className="badge badge-warning badge-xs font-bold w-fit">
                                    Doctor Cleared
                                  </span>
                                )}
                              </div>
                            </td>
                            
                          </>
                        )}
                        <td className="py-3.5 px-4 text-right">
                          {activeTab === 'pending' ? (
                            <button
                              onClick={() => handleConfirmAdmit(item)}
                              className="btn btn-sm btn-primary rounded-xl gap-1.5 font-medium shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all"
                            >
                              <FaBed className="w-3.5 h-3.5" />
                              {item.hasPlacement
                                ? item.paymentInfo?.status === 'paid'
                                  ? 'Finalize Admission'
                                  : 'Review Placement'
                                : 'Review & Set Placement'}
                            </button>
                          ) : (
                            <button
                              onClick={() => openAdmission(item)}
                              className="btn btn-sm btn-primary rounded-xl gap-2 font-medium"
                            >
                              <FaNotesMedical className="w-3.5 h-3.5" />
                              Open Record
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex justify-center mt-6">
                <div className="join bg-base-100 shadow-sm border border-base-200">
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

            {/* Empty State */}
            {paginated.length === 0 && (
              <div className="bg-base-100 rounded-2xl border border-base-200 p-12 text-center shadow-sm">
                <FaBed className="w-12 h-12 mx-auto text-base-content/20 mb-3" />
                <h3 className="text-base font-bold text-base-content">No Admitted Patients Found</h3>
                <p className="text-xs text-base-content/60 mt-1 max-w-sm mx-auto">
                  {search
                    ? `No admitted records match "${search}". Try searching by another patient name or ward.`
                    : activeTab === 'pending'
                    ? 'There are currently no patients pending admission.'
                    : 'There are currently no patients admitted to any hospital ward.'}
                </p>
              </div>
            )}
            </>
            )}
            </>
            ) : (
              <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 p-10 text-center">
                <FaBed className="w-10 h-10 mx-auto text-base-content/20 mb-3" />
                <h2 className="font-bold text-base-content">Choose a floor to view ward activity</h2>
                <p className="text-sm text-base-content/60 mt-1">
                  Pending admissions will remain available across all floors after you select one.
                </p>
              </div>
            )}
          </section>

          {/* Confirmation Modal */}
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
  const { paymentInfo } = item
  return (
    <div className="bg-base-100 rounded-2xl shadow-sm border border-base-200 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-sm text-base-content truncate">{item.name}</p>
          {item.displayId && item.displayId !== '—' && (
            <p className="text-[11px] text-base-content/60 font-mono">ID: {item.displayId}</p>
          )}
          {item.type === 'dependant' && (
            <span className="badge badge-info badge-xs mt-1 capitalize">
              {item.relationshipType || 'Dependant'}
            </span>
          )}
        </div>
        {paymentInfo?.status === 'paid' && (
          <div className="text-right shrink-0">
            <span className="badge badge-success badge-xs sm:badge-sm font-semibold gap-1">
              <FaCheckCircle className="w-2.5 h-2.5" /> Fully Paid
            </span>
            {paymentInfo.totalAmount > 0 && (
              <p className="text-[10px] text-success font-medium mt-0.5">₦{paymentInfo.totalAmount.toLocaleString()}</p>
            )}
          </div>
        )}
        {paymentInfo?.status === 'partial' && (
          <div className="text-right shrink-0">
            <span className="badge badge-warning badge-xs sm:badge-sm font-semibold gap-1">
              <FaCoins className="w-2.5 h-2.5" /> Partial
            </span>
            <p className="text-[10px] text-warning font-medium mt-0.5">
              ₦{paymentInfo.paidAmount.toLocaleString()} / ₦{paymentInfo.totalAmount.toLocaleString()}
            </p>
          </div>
        )}
        {paymentInfo?.status === 'unpaid' && (
          <div className="text-right shrink-0">
            <span className="badge badge-error badge-xs sm:badge-sm font-semibold gap-1">
              <FaExclamationTriangle className="w-2.5 h-2.5" /> Unpaid
            </span>
            {paymentInfo.totalAmount > 0 && (
              <p className="text-[10px] text-error font-medium mt-0.5">₦{paymentInfo.totalAmount.toLocaleString()}</p>
            )}
          </div>
        )}
        {paymentInfo?.status === 'unbilled' && (
          <span className="badge badge-ghost badge-xs sm:badge-sm font-semibold text-base-content/60 gap-1 shrink-0">
            <FaClock className="w-2.5 h-2.5" /> Unbilled
          </span>
        )}
      </div>
      <div className="text-xs text-base-content/70 space-y-1">
        {paymentInfo?.isProcedureCovered && (
          <div className="flex min-w-0 items-start gap-1.5 text-primary font-medium text-[11px] bg-primary/10 px-2 py-1 rounded-lg">
            <span>🏥</span>
            <span className="min-w-0 whitespace-normal break-words">Procedure: {paymentInfo.procedureName || 'Surgical Procedure'} (Covered)</span>
          </div>
        )}
        {item.ward && <p><span className="font-semibold text-base-content">Ward:</span> {item.ward}</p>}
        {item.bedNumber && <p><span className="font-semibold text-base-content">Bed:</span> {item.bedNumber}</p>}
        {item.hasPlacement && !item.isConfirmed && (
          <span className="badge badge-info badge-xs">Proposed · not reserved</span>
        )}
      </div>
      <button
        onClick={onConfirm}
        className="btn btn-primary btn-sm w-full rounded-xl gap-2 font-medium shadow-sm hover:scale-[1.01] active:scale-[0.99] transition-all"
      >
        <FaBed className="w-3.5 h-3.5" />
        {item.hasPlacement
          ? item.paymentInfo?.status === 'paid'
            ? 'Finalize Admission'
            : 'Review Placement'
          : 'Review & Set Placement'}
      </button>
    </div>
  )
}

const AdmittedCard = ({ item, onOpen }) => (
  <div className="bg-base-100 rounded-2xl shadow-sm border border-base-200 p-4 space-y-3">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="font-bold text-sm text-base-content truncate">{item.name}</p>
        {item.displayId && item.displayId !== '—' && (
          <p className="text-[11px] text-base-content/60 font-mono">ID: {item.displayId}</p>
        )}
        <div className="flex items-center gap-1 mt-1">
          <span className="badge badge-primary badge-xs">{item.ward}</span>
          {item.bedNumber && <span className="badge badge-outline badge-xs">Bed {item.bedNumber}</span>}
          {item.admission?.dischargeReady && (
            <span className="badge badge-warning badge-xs font-bold animate-pulse">
              Ready for Discharge
            </span>
          )}
        </div>
      </div>
      <span className="badge badge-success badge-xs gap-1">Admitted</span>
    </div>

    <div className="text-xs text-base-content/70 space-y-1 bg-base-200/50 p-2.5 rounded-xl">
      <div className="flex justify-between">
        <span className="text-base-content/60">Admitted:</span>
        <span className="font-medium text-base-content">{formatNigeriaDateTimeShort(item.admittedAt)}</span>
      </div>
    </div>

    <button
      onClick={onOpen}
      className="btn btn-primary btn-sm w-full rounded-xl gap-2 font-medium"
    >
      <FaNotesMedical className="w-3.5 h-3.5" />
      Open Admission Record
    </button>
  </div>
)

export default AdmittedList
import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CashierLayout } from '@/layouts/cashier'
import { getAdmissions, getDischargedOwing } from '@/services/api/admissionApi'
import { getAllBillings, getAllReceipts } from '@/services/api/billingAPI'
import { getAllWards } from '@/services/api/wardAPI'
import { getPatientById } from '@/services/api/patientsAPI'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import { isAdmissionPaymentCleared } from '@/utils/admissionBilling'
import AdmissionHistoryTab from '@/components/admitted/AdmissionHistoryTab'
import toast from 'react-hot-toast'
import { FaSearch } from 'react-icons/fa'
import KolakLoader from '@/components/common/KolakLoader'

const hasPlacementReview = (admission) => {
  const bedNumber = String(admission?.placementBedNumber || admission?.bedNumber || '').trim()
  const hasWard = admission?.placementWardId || admission?.wardId || admission?.wardName || admission?.ward
  return Boolean(
    (admission?.placementConfirmedAt || admission?.confirmedAt) &&
    hasWard &&
    bedNumber &&
    !bedNumber.toLowerCase().includes('unassigned')
  )
}

const isProcedureLinkedAdmission = (admission) =>
  Boolean(admission?.surgeryId || admission?.isProcedureLinked || admission?.coveredByProcedure)

const naira = (value) => `₦${(Number(value) || 0).toLocaleString()}`

// One plain-words status per patient, built only from the amounts worked out in loadData.
// tone: 'due' (cashier must act), 'ready', 'wait' (someone else must act), 'done'
const getRowStatus = (item) => {
  const { paymentInfo = {}, admission = {} } = item
  const waiverApproved = admission?.paymentWaiver?.status === 'approved'
  if (!item.billingReady) {
    return { tone: 'wait', label: 'Nurse is still choosing the bed', rank: 4 }
  }
  if (paymentInfo.status === 'unpaid') {
    return {
      tone: 'due',
      label: paymentInfo.totalAmount > 0 ? `To pay ${naira(paymentInfo.outstandingAmount)}` : 'Bill not paid',
      note: waiverApproved ? 'Approved to admit without payment' : null,
      rank: 0,
    }
  }
  if (paymentInfo.status === 'partial') {
    return {
      tone: 'due',
      label: `Balance ${naira(paymentInfo.outstandingAmount)}`,
      note: `Paid ${naira(paymentInfo.paidAmount)} of ${naira(paymentInfo.totalAmount)}`,
      rank: 0,
    }
  }
  if (paymentInfo.status === 'paid') {
    return item.isFinalAdmission
      ? { tone: 'done', label: 'Paid', rank: 5 }
      : { tone: 'done', label: 'Paid · waiting for the nurse to admit', rank: 3 }
  }
  // Not billed yet
  if (item.isFinalAdmission) {
    return { tone: 'done', label: 'No bill yet', note: waiverApproved ? 'Admitted without payment' : null, rank: 5 }
  }
  return { tone: 'ready', label: 'Ready to bill', note: waiverApproved ? 'Approved to admit without payment' : null, rank: 1 }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const buildOwingItem = (admission) => {
  const isDependant = Boolean(admission.dependantId)
  const person = (isDependant ? admission.dependant : admission.patient) || {}
  const ward = typeof admission.ward === 'string' && !UUID.test(admission.ward.trim()) ? admission.ward.trim() : ''
  return {
    type: isDependant ? 'dependant' : 'patient',
    key: `owing-${admission._id || admission.id}`,
    displayId: admission.patient?.hospitalId || person.hospitalId || '—',
    name: `${person.firstName || ''} ${person.lastName || ''}`.trim() || 'Unknown',
    ward,
    bedNumber: String(admission.bedNumber || '').replace(/^bed\s*/i, '').trim(),
    dischargedAt: admission.dischargedAt,
    admission,
    isProcedureLinked: isProcedureLinkedAdmission(admission),
    placementReviewed: true,
    billingReady: true,
    balance: admission.balance || {},
  }
}

const getOwingStatus = ({ balance }) => ({
  tone: 'due',
  label: `Owes ${naira(balance.outstanding)}`,
  note: balance.isEstimate
    ? 'Amount at discharge. Open to check it.'
    : balance.unbilledTotal > 0
      ? `${naira(balance.unbilledTotal)} not billed yet`
      : null,
})

const TONE_CLASS = {
  due: 'text-error font-semibold',
  ready: 'text-primary font-semibold',
  wait: 'text-base-content/60',
  done: 'text-success font-medium',
}

const CashierAdmissions = () => {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState(null)
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  const [admitted, setAdmitted] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [owing, setOwing] = useState([])
  const [owingState, setOwingState] = useState('loading') // 'loading' | 'ready' | 'failed'

  // Loaded on its own, so it never holds up the patients still in the hospital
  const loadOwing = async () => {
    setOwingState('loading')
    try {
      const data = await getDischargedOwing()
      setOwing((Array.isArray(data) ? data : []).map(buildOwingItem))
      setOwingState('ready')
    } catch (err) {
      console.error('CashierAdmissions: getDischargedOwing failed', err)
      setOwingState('failed')
    }
  }

  const loadData = async () => {
    try {
      setLoading(true)
      setError(null)

      const [admissionsRes, billingsRes, receiptsRes, wardsRes] = await Promise.allSettled([
        getAdmissions(),
        getAllBillings({ skipErrorToast: true }),
        getAllReceipts({ skipErrorToast: true }),
        getAllWards(),
      ])

      const rawWards = wardsRes.status === 'fulfilled'
        ? (wardsRes.value?.data?.data ?? wardsRes.value?.data ?? wardsRes.value ?? [])
        : []
      const wardList = Array.isArray(rawWards) ? rawWards : (rawWards?.wards ?? rawWards?.rows ?? [])
      const wardMap = new Map()
      wardList.forEach(w => {
        if (!w) return
        const wId = String(w.id || w._id || '').trim()
        const wName = String(w.name || w.wardName || '').trim()
        if (wId) {
          wardMap.set(wId, wName || wId)
          wardMap.set(wId.toLowerCase(), wName || wId)
        }
        if (wName) {
          wardMap.set(wName.toLowerCase(), wName)
        }
      })

      const allAdmissions = admissionsRes.status === 'fulfilled'
        ? (() => {
            const raw = admissionsRes.value?.data ?? admissionsRes.value ?? []
            return Array.isArray(raw) ? raw : []
          })()
        : []

      const allBillings = billingsRes.status === 'fulfilled'
        ? (() => {
            const raw = billingsRes.value?.data?.data ?? billingsRes.value?.data ?? []
            return Array.isArray(raw) ? raw : (raw?.billings ?? [])
          })()
        : []

      const allReceipts = receiptsRes.status === 'fulfilled'
        ? (() => {
            const raw = receiptsRes.value?.data?.data ?? receiptsRes.value?.data ?? []
            return Array.isArray(raw) ? raw : (raw?.receipts ?? [])
          })()
        : []

      if (admissionsRes.status === 'rejected') console.error('CashierAdmissions: getAdmissions failed', admissionsRes.reason)
      
      // Active admissions (non-discharged patients)
      const activeAdmissions = allAdmissions.filter(a => {
        if (!a) return false
        const status = String(a.status || '').toLowerCase()
        return status !== 'discharged' && !a.dischargedAt
      })

      // Resolve missing parent patients for dependants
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

      const resolveWardName = (admission) => {
        if (!admission) return 'General Ward'
        const placementWardId = admission.placementConfirmedAt ? admission.placementWardId : null
        if (placementWardId) {
          const placementWardName = wardMap.get(String(placementWardId)) || wardMap.get(String(placementWardId).toLowerCase())
          if (placementWardName) return placementWardName
        }
        
        // 1. Direct object on admission.ward
        if (admission.ward && typeof admission.ward === 'object') {
          const objName = admission.ward.name || admission.ward.wardName
          if (objName && typeof objName === 'string' && objName.trim()) {
            return objName.trim()
          }
          const objId = String(admission.ward.id || admission.ward._id || '').trim()
          if (objId && wardMap.has(objId)) return wardMap.get(objId)
          if (objId && wardMap.has(objId.toLowerCase())) return wardMap.get(objId.toLowerCase())
        }

        // 2. Direct string on admission.wardName
        if (typeof admission.wardName === 'string' && admission.wardName.trim()) {
          return admission.wardName.trim()
        }

        // 3. admission.wardId lookup
        if (admission.wardId) {
          const wId = String(admission.wardId).trim()
          if (wardMap.has(wId)) return wardMap.get(wId)
          if (wardMap.has(wId.toLowerCase())) return wardMap.get(wId.toLowerCase())
        }

        // 4. admission.ward lookup / fallback
        if (typeof admission.ward === 'string' && admission.ward.trim()) {
          const raw = admission.ward.trim()
          if (wardMap.has(raw)) return wardMap.get(raw)
          if (wardMap.has(raw.toLowerCase())) return wardMap.get(raw.toLowerCase())
          // If not a UUID string, it is already a human-readable ward name
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)
          if (!isUuid) return raw
        }

        return 'General Ward'
      }

      const resolveBedNumber = (admission) => {
        if (!admission) return ''
        let raw = ''
        if (admission.placementConfirmedAt && admission.placementBedNumber !== undefined && admission.placementBedNumber !== null) {
          raw = String(admission.placementBedNumber)
        } else if (admission.bedNumber !== undefined && admission.bedNumber !== null) {
          raw = String(admission.bedNumber)
        } else if (admission.bed && typeof admission.bed === 'object') {
          raw = String(admission.bed.number || admission.bed.bedNumber || admission.bed.name || '')
        } else if (typeof admission.bed === 'string') {
          raw = admission.bed
        }

        const trimmed = raw.trim()
        if (!trimmed || /^(unassigned|none|null|undefined|-)$/i.test(trimmed)) {
          return ''
        }

        // Remove redundant prefixes: e.g. "Bed 04" -> "04", "Bed-2" -> "2"
        return trimmed.replace(/^bed\s*[-#:]?\s*/i, '').trim()
      }

      const buildItem = (admission) => {
        const isDependant = !!admission.dependantId
        const source = isDependant ? admission.dependant : admission.patient
        const parentPatient = isDependant ? (admission.patient || admission.dependant?.patient || patientMap.get(String(admission.patientId))) : null
        const parentHospitalId = isDependant
          ? (parentPatient?.hospitalId || admission.patient?.hospitalId || admission.dependant?.patient?.hospitalId || patientMap.get(String(admission.patientId))?.hospitalId)
          : (source?.hospitalId || admission.patient?.hospitalId || patientMap.get(String(admission.patientId))?.hospitalId)
        const displayId = parentHospitalId || '—'

        const cleanBed = resolveBedNumber(admission)
        const placementReviewed = hasPlacementReview(admission)
        const isProcedureLinked = isProcedureLinkedAdmission(admission)
        const resolvedWard = placementReviewed ? resolveWardName(admission) : ''
        const finalBed = placementReviewed ? cleanBed : ''

        // Resolve linked billing & payment info for admission
        const admissionIdStr = String(admission._id || admission.id || '')
        const patientIdStr = String(admission.patientId || '')
        const dependantIdStr = admission.dependantId ? String(admission.dependantId) : null

        let matchedBills = []
        if (admission.billId) {
          const bDirect = allBillings.find(b => String(b.id || b._id) === String(admission.billId))
          if (bDirect) matchedBills.push(bDirect)
        }
        if (matchedBills.length === 0) {
          const itemMatched = allBillings.filter(b =>
            Array.isArray(b.itemDetails) && b.itemDetails.some(it => String(it.admissionId || '') === admissionIdStr)
          )
          if (itemMatched.length > 0) matchedBills.push(...itemMatched)
        }
        if (matchedBills.length === 0 && admission.consultationId) {
          const consultBills = allBillings.filter(b => {
            const bPatient = String(b.patientId || b.patient?.id || b.patient?._id || '')
            const bDep = b.dependantId ? String(b.dependantId) : null
            const sameSubject = dependantIdStr ? bDep === dependantIdStr : bPatient === patientIdStr
            return sameSubject && Array.isArray(b.itemDetails) && b.itemDetails.some(it =>
              it.code === 'admission' || it.code === 'bed' || String(it.admissionId || '') === admissionIdStr
            )
          })
          if (consultBills.length > 0) matchedBills.push(...consultBills)
        }

        let totalAmount = 0
        let totalPaid = 0

        if (matchedBills.length > 0) {
          matchedBills.forEach(bill => {
            const billIdStr = String(bill.id || bill._id || '')
            totalAmount += Number(bill.totalAmount || 0)
            const receipts = allReceipts.filter(r => String(r.billingId || '') === billIdStr)
            totalPaid += receipts.reduce((sum, r) => sum + (Number(r.amountPaid) || 0), 0)
          })
        }

        // If no matched bills found by items/id, check if admission has estimated fee in admission.admissions
        if (totalAmount === 0 && Array.isArray(admission.admissions) && admission.admissions.length > 0) {
          const estimated = admission.admissions.reduce((sum, it) => sum + (Number(it.amount) || 0), 0)
          if (estimated > 0 && !admission.isBilled) totalAmount = estimated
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
        }

        return {
          type: isDependant ? 'dependant' : 'patient',
          key: `admission-${admission._id || admission.id}`,
          patientId: admission.patientId,
          displayId,
          dependantId: admission.dependantId || null,
          name: `${source?.firstName || ''} ${source?.lastName || ''}`.trim() || 'Unknown',
          ward: resolvedWard,
          wardName: resolvedWard,
          bedNumber: finalBed,
          admittedAt:
            admission.confirmedAt ||
            admission.placementConfirmedAt ||
            admission.createdAt ||
            admission.admittedAt,
          relationshipType: isDependant ? source?.relationshipType : null,
          parentPatient,
          admission,
          placementReviewed,
          isProcedureLinked,
          billingReady: placementReviewed || isProcedureLinked,
          isFinalAdmission: Boolean(admission.confirmedAt),
          paymentInfo,
          raw: source,
        }
      }

      const admittedItems = activeAdmissions.map(buildItem)
      setAdmitted(admittedItems)
    } catch (err) {
      console.error('Failed to load admissions', err)
      setError('Failed to load admitted patients directory')
      toast.error('Failed to load admissions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    loadOwing()
  }, [])

  // New admissions = nurse has not admitted yet (deposit stage). On the ward = admitted.
  const newAdmissions = useMemo(() => admitted.filter((item) => !item.isFinalAdmission), [admitted])
  const onWard = useMemo(() => admitted.filter((item) => item.isFinalAdmission), [admitted])
  const tab = activeTab || (newAdmissions.length > 0 || onWard.length === 0 ? 'new' : 'ward')

  const filtered = useMemo(() => {
    const source = tab === 'owing' ? owing : tab === 'ward' ? onWard : newAdmissions
    const q = search.trim().toLowerCase()
    const matches = !q
      ? source
      : source.filter(item =>
          item.name.toLowerCase().includes(q) ||
          String(item.ward || '').toLowerCase().includes(q) ||
          String(item.wardName || '').toLowerCase().includes(q) ||
          String(item.bedNumber || '').toLowerCase().includes(q) ||
          String(item.displayId || '').toLowerCase().includes(q)
        )
    // Already newest discharge first
    if (tab === 'owing') return matches.map((item) => ({ item, status: getOwingStatus(item) }))
    // Patients the cashier must act on come first, then newest first
    return matches
      .map((item) => ({ item, status: getRowStatus(item) }))
      .sort((a, b) =>
        a.status.rank - b.status.rank ||
        new Date(b.item.admittedAt || 0) - new Date(a.item.admittedAt || 0)
      )
  }, [tab, newAdmissions, onWard, owing, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filtered.slice(start, start + itemsPerPage)
  }, [filtered, currentPage])

  useEffect(() => { setCurrentPage(1) }, [search, tab])

  const openPatientDetails = (item) => {
    if (!item.placementReviewed && !item.isProcedureLinked) {
      toast('The nurse has not confirmed the ward and bed yet. Billing opens after that.')
      return
    }
    const targetId = item?.admission?._id || item?.admission?.id || item?.admission || item?.id;
    if (targetId) {
      navigate(`/cashier/admissions/${targetId}`);
    } else {
      toast.error('Missing admission ID');
    }
  }

  if (loading) {
    return (
      <CashierLayout>
        <KolakLoader fullscreen />
      </CashierLayout>
    )
  }

  if (error) {
    return (
      <CashierLayout>
        <div className="flex flex-1 items-center justify-center px-4 py-20">
          <div className="max-w-md rounded-2xl border border-base-200 bg-base-100 p-8 text-center">
            <p className="mb-4 text-sm font-semibold text-error">{error}</p>
            <button onClick={loadData} className="btn btn-primary btn-sm">
              Try again
            </button>
          </div>
        </div>
      </CashierLayout>
    )
  }

  const tabs = [
    { key: 'new', label: 'New admissions', count: newAdmissions.length },
    { key: 'ward', label: 'On the ward', count: onWard.length },
    { key: 'owing', label: 'Discharged, still owing', count: owingState === 'ready' ? owing.length : undefined },
    { key: 'history', label: 'History' },
  ]

  return (
    <CashierLayout>
      <section className="min-w-0 space-y-4">
        <div>
          <h1 className="text-xl font-semibold text-base-content sm:text-2xl">Admissions</h1>
          <p className="text-sm text-base-content/60">Collect the deposit before admission, then bill what is used on the ward.</p>
        </div>

        <div className="rounded-2xl border border-base-200 bg-base-100">
          <div className="flex flex-col gap-2 border-b border-base-200 px-2 sm:flex-row sm:items-end sm:justify-between">
            <div role="tablist" className="flex overflow-x-auto overflow-y-hidden">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => setActiveTab(t.key)}
                  className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                    tab === t.key
                      ? 'border-primary text-primary'
                      : 'border-transparent text-base-content/60 hover:text-base-content'
                  }`}
                >
                  {t.label}{Number.isFinite(t.count) ? ` (${t.count})` : ''}
                </button>
              ))}
            </div>
            {tab !== 'history' && (
              <label className="relative mb-2 block w-full sm:w-72">
                <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-base-content/40" />
                <input
                  type="text"
                  placeholder="Search name, ID, ward or bed"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="input input-sm input-bordered w-full pl-9"
                  aria-label="Search admissions"
                />
              </label>
            )}
          </div>

          {tab === 'history' ? (
            <div className="p-3 sm:p-4">
              <AdmissionHistoryTab userRole="cashier" />
            </div>
          ) : tab === 'owing' && owingState === 'loading' ? (
            <div className="flex justify-center py-12">
              <span className="loading loading-spinner loading-md" />
            </div>
          ) : tab === 'owing' && owingState === 'failed' ? (
            <div className="px-4 py-12 text-center">
              <p className="mb-3 text-sm font-semibold text-error">Could not load discharged patients who still owe.</p>
              <button onClick={loadOwing} className="btn btn-primary btn-sm">Try again</button>
            </div>
          ) : paginated.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-base-content/50">
              {search
                ? `No patient matches "${search}".`
                : tab === 'new'
                  ? 'No new admission is waiting.'
                  : tab === 'owing'
                    ? 'No discharged patient owes money.'
                    : 'No patient is on the ward.'}
            </p>
          ) : (
            <ul className="divide-y divide-base-200">
              {paginated.map(({ item, status }) => (
                <AdmissionRow key={item.key} item={item} status={status} onOpen={() => openPatientDetails(item)} />
              ))}
            </ul>
          )}
        </div>

        {tab !== 'history' && totalPages > 1 && (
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
      </section>
    </CashierLayout>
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

const AdmissionRow = ({ item, status, onOpen }) => {
  const facts = [
    item.displayId && item.displayId !== '—' ? item.displayId : null,
    item.ward || null,
    item.bedNumber ? `Bed ${item.bedNumber}` : null,
    item.admittedAt ? formatNigeriaDateTimeShort(item.admittedAt) : null,
    item.dischargedAt ? `Discharged ${formatNigeriaDateTimeShort(item.dischargedAt)}` : null,
  ].filter(Boolean)

  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate font-medium text-base-content">
          {item.name}
          {item.type === 'dependant' && (
            <span className="ml-2 text-xs font-normal text-base-content/50">Dependant</span>
          )}
          {item.isProcedureLinked && (
            <span className="ml-2 text-xs font-normal text-base-content/50">Surgery</span>
          )}
        </p>
        {facts.length > 0 && <p className="truncate text-sm text-base-content/60">{facts.join(' · ')}</p>}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
        <div className="text-sm sm:text-right">
          <p className={TONE_CLASS[status.tone]}>{status.label}</p>
          {status.note && <p className="text-xs text-base-content/60">{status.note}</p>}
        </div>
        <button
          onClick={onOpen}
          disabled={!item.billingReady}
          className={`btn btn-sm ${status.tone === 'due' || status.tone === 'ready' ? 'btn-primary' : 'btn-outline'}`}
        >
          Open
        </button>
      </div>
    </li>
  )
}

export default CashierAdmissions

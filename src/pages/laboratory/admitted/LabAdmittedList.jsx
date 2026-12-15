import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import LaboratoryLayout from '@/layouts/laboratory'
import KolakLoader from '@/components/common/KolakLoader'
import { getPatientById } from '@/services/api/patientsAPI'
import { getAdmissions } from '@/services/api/admissionApi'
import { getAllWards } from '@/services/api/wardAPI'
import { getVitals } from '@/services/api/vitalsAPI'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import AdmissionHistoryTab from '@/components/admitted/AdmissionHistoryTab'
import AdmissionListTabs from '@/components/admitted/AdmissionListTabs'
import toast from 'react-hot-toast'
import { FaBed, FaSearch, FaNotesMedical, FaHeartbeat } from 'react-icons/fa'

const AdmittedList = () => {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState('current')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 8

  const [admitted, setAdmitted] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadData = async () => {
    try {
      setLoading(true)
      setError(null)

      const [admissionsRes, vitalsRes, wardsRes] = await Promise.allSettled([
        getAdmissions({ limit: 100 }),
        getVitals({ limit: 100 }),
        getAllWards(),
      ])

      const rawWards = wardsRes.status === 'fulfilled' ? (wardsRes.value?.data ?? wardsRes.value ?? []) : []
      const wardList = Array.isArray(rawWards) ? rawWards : (rawWards?.wards ?? [])
      const wardMap = new Map(wardList.map(w => [String(w._id || w.id), w.name]))

      const allAdmissions = admissionsRes.status === 'fulfilled'
        ? (() => {
            const raw = admissionsRes.value?.data ?? admissionsRes.value ?? []
            return Array.isArray(raw) ? raw : []
          })()
        : []

      const allVitals = vitalsRes.status === 'fulfilled'
        ? (() => {
            const raw = vitalsRes.value?.data ?? vitalsRes.value ?? []
            return Array.isArray(raw) ? raw : []
          })()
        : []

      if (admissionsRes.status === 'rejected') console.error('AdmittedList: getAdmissions failed', admissionsRes.reason)
      const activeAdmissions = allAdmissions.filter((admission) => {
        const bed = String(admission.bedNumber || '').trim().replace(/^bed\s*/i, '')
        return String(admission.status || '').toLowerCase() === 'active' &&
          !!admission.confirmedAt &&
          !!bed &&
          !bed.toLowerCase().includes('unassigned')
      })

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

      // Map latest vitals per patient/dependant ID
      const vitalsMap = new Map()
      allVitals.forEach(v => {
        const key = v.dependantId || v.patientId
        if (!key) return
        const vTime = new Date(v.createdAt || 0).getTime()
        const existing = vitalsMap.get(key)
        if (!existing || vTime > existing.time) {
          vitalsMap.set(key, { time: vTime, createdAt: v.createdAt })
        }
      })

      const buildItem = (admission) => {
        const isDependant = !!admission.dependantId
        const source = isDependant ? admission.dependant : admission.patient
        const parentPatient = isDependant ? (admission.patient || admission.dependant?.patient || patientMap.get(String(admission.patientId))) : null
        const parentHospitalId = isDependant
          ? (parentPatient?.hospitalId || admission.patient?.hospitalId || admission.dependant?.patient?.hospitalId || patientMap.get(String(admission.patientId))?.hospitalId)
          : (source?.hospitalId || admission.patient?.hospitalId || patientMap.get(String(admission.patientId))?.hospitalId)
        const displayId = parentHospitalId || '—'

        const targetId = admission.dependantId || admission.patientId
        const latestVitalInfo = vitalsMap.get(targetId)

        // Normalize bed number: avoid "Bed Bed X"
        const cleanBed = String(admission.bedNumber || '').trim().replace(/^bed\s*/i, '')
        const hasValidBed = cleanBed && !cleanBed.toLowerCase().includes('unassigned')
        const isConfirmedByNurse = !!(admission.confirmedAt && hasValidBed)

        // Resolve ward name (translates raw UUID to proper human-readable ward name)
        // Any admission that the nurses have not assigned bed or ward to yet should be blank
        const rawWardKey = String(admission.wardId || admission.ward || '')
        const resolvedWard = isConfirmedByNurse
          ? (wardMap.get(rawWardKey) || admission.wardName || (rawWardKey && !rawWardKey.includes('-') ? rawWardKey : null) || '')
          : ''
        const finalBed = isConfirmedByNurse ? cleanBed : ''

        return {
          key: admission._id || admission.id,
          id: admission._id || admission.id,
          admissionId: admission._id || admission.id,
          patientId: admission.patientId,
          dependantId: admission.dependantId,
          name: source
            ? `${source.firstName || ''} ${source.lastName || ''}`.trim()
            : 'Unknown Patient',
          type: isDependant ? 'dependant' : 'patient',
          relationshipType: admission.dependant?.relationship || null,
          parentPatient: isDependant ? parentPatient : null,
          displayId,
          ward: resolvedWard,
          bedNumber: finalBed,
          isConfirmed: isConfirmedByNurse,
          admittedAt: admission.admissionDate || admission.admittedAt || admission.createdAt,
          lastVitalsTime: latestVitalInfo?.createdAt || null,
          raw: admission,
        }
      }

      setAdmitted(activeAdmissions.map(buildItem))
    } catch (err) {
      console.error('AdmittedList: failed to load admitted patients', err)
      setError('Unable to load admitted patients list. Please check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const currentList = admitted

  const filtered = useMemo(() => {
    if (!search.trim()) return currentList
    const q = search.toLowerCase()
    return currentList.filter(item =>
      item.name.toLowerCase().includes(q) ||
      item.displayId.toLowerCase().includes(q) ||
      item.ward.toLowerCase().includes(q) ||
      (item.bedNumber && item.bedNumber.toLowerCase().includes(q))
    )
  }, [currentList, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filtered.slice(start, start + itemsPerPage)
  }, [filtered, currentPage, itemsPerPage])

  useEffect(() => {
    setCurrentPage(1)
  }, [search])

  const openAdmission = (item) => {
    const targetPatientId = item.parentPatient ? (item.parentPatient.id || item.parentPatient._id) : (item.patientId || item.raw?.patientId)
    const admissionId = item.admissionId || item.raw?._id || item.raw?.id
    const params = new URLSearchParams()
    if (admissionId) params.set('admissionId', admissionId)
    if (item.dependantId) params.set('dependantId', item.dependantId)
    navigate(`/dashboard/laboratory/admitted/${targetPatientId}?${params}`, {
      state: {
        admissionId: item.admissionId,
        admission: item.raw,
        dependantId: item.dependantId,
        dependantSnapshot: item.type === 'dependant' ? item.raw : null,
        patientSnapshot: item.parentPatient || (item.type === 'patient' ? item.raw : null),
        from: 'admitted',
      }
    })
  }

  if (loading && admitted.length === 0) {
    return (
      <LaboratoryLayout>
        <KolakLoader fullscreen text="Loading admitted patients..." />
      </LaboratoryLayout>
    )
  }

  if (error) {
    return (
      <LaboratoryLayout>
        <div className="flex items-center justify-center min-h-[60vh] px-4">
          <div className="text-center bg-base-100 p-8 rounded-2xl shadow-sm border border-base-300 max-w-md">
            <p className="text-sm font-semibold text-error mb-4">{error}</p>
            <button
              onClick={loadData}
              className="btn btn-primary btn-sm rounded-xl"
            >
              Try Again
            </button>
          </div>
        </div>
      </LaboratoryLayout>
    )
  }

  return (
    <LaboratoryLayout>
      <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6">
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
                  Inpatient admission verification, bed assignment, and continuous laboratory
                </p>
              </div>
            </div>
          </div>
        </div>

        <AdmissionListTabs
          selectedTab={activeTab}
          onSelect={setActiveTab}
          currentKey="current"
          currentLabel="Currently Admitted"
          currentCount={admitted.length}
        />

        {activeTab === 'history' ? (
          <AdmissionHistoryTab userRole="laboratory" />
        ) : (
          <>
        {/* Segmented Filter Pills & Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-base-100 p-2.5 sm:p-3 rounded-2xl border border-base-200 shadow-sm">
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

        {/* Mobile Card List (< lg) */}
        <div className="flex flex-col gap-3 lg:hidden">
          {paginated.map((item) => (
            <AdmittedCard key={item.key} item={item} onOpen={() => openAdmission(item)} />
          ))}
        </div>

        {/* Desktop DataTable (>= lg) */}
        <div className="hidden lg:block bg-base-100 rounded-2xl shadow-sm border border-base-200 overflow-hidden">
          <div className="overflow-x-auto max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]">
            <table className="table w-full">
              <thead className="sticky top-0 bg-base-200/90 backdrop-blur-xs z-10 text-xs uppercase tracking-wider text-base-content/70">
                <tr>
                  <th className="py-3.5 px-4">Patient Profile</th>
                  <th className="py-3.5 px-4">Record Type</th>
                  <th className="py-3.5 px-4">Ward & Bed Number</th>
                  <th className="py-3.5 px-4">Admitted Timestamp</th>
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
                          <div className="font-semibold text-base-content">{item.name}</div>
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
                    <td className="py-3.5 px-4">
                      {item.type === 'dependant' ? (
                        <span className="badge badge-info badge-sm gap-1 capitalize font-medium">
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
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs text-base-content/70">
                        {formatNigeriaDateTimeShort(item.admittedAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => openAdmission(item)}
                        className="btn btn-outline btn-primary btn-xs sm:btn-sm rounded-xl gap-1.5 font-medium hover:scale-[1.02] active:scale-[0.98] transition-all"
                      >
                        <FaNotesMedical className="w-3.5 h-3.5" />
                        Open Admission Record
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-base-100 px-4 py-3 rounded-2xl border border-base-200 shadow-sm text-xs sm:text-sm">
            <span className="text-base-content/60">
              Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, filtered.length)} of {filtered.length} entries
            </span>
            <div className="join">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="join-item btn btn-sm"
              >
                Prev
              </button>
              {getPageNumbers(currentPage, totalPages).map((page, idx) =>
                page === '...' ? (
                  <button key={`ellipsis-${idx}`} className="join-item btn btn-sm btn-disabled">...</button>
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
                : 'There are currently no patients admitted to any hospital ward.'}
            </p>
          </div>
        )}
          </>
        )}
      </div>
    </LaboratoryLayout>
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
        </div>
      </div>
      <span className="badge badge-success badge-xs gap-1">Admitted</span>
    </div>

    <div className="text-xs text-base-content/70 space-y-1 bg-base-200/50 p-2.5 rounded-xl">
      <div className="flex justify-between">
        <span className="text-base-content/60">Admitted:</span>
        <span className="font-medium text-base-content">{formatNigeriaDateTimeShort(item.admittedAt)}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-base-content/60">Last Vitals:</span>
        <span className="font-medium text-base-content">
          {item.lastVitalsTime ? formatNigeriaDateTimeShort(item.lastVitalsTime) : 'None logged'}
        </span>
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

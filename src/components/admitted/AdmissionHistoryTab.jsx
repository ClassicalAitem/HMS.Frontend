import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getAdmissionHistory } from '@/services/api/admissionApi'
import NurseReportModal from '@/components/modals/NurseReportModal'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import { FaHistory, FaNotesMedical, FaSearch } from 'react-icons/fa'

const PAGE_SIZE = 50

const unwrapHistory = (response) => {
  const data = response?.data?.data ?? response?.data ?? response
  return {
    admissions: Array.isArray(data?.admissions) ? data.admissions : [],
    total: Number(data?.total) || 0,
    pages: Number(data?.pages) || 0,
  }
}

const getSubject = (admission) =>
  admission.dependantId ? admission.dependant : admission.patient

const getId = (value) => {
  if (typeof value === 'string') return value
  return String(value?._id || value?.id || '')
}

const getWardName = (admission) => {
  if (typeof admission.ward === 'object') {
    return admission.ward?.name || admission.wardName || '—'
  }
  return admission.wardName || admission.ward || '—'
}

const AdmissionHistoryTab = ({ userRole }) => {
  const navigate = useNavigate()
  const [admissions, setAdmissions] = useState([])
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(0)
  const [page, setPage] = useState(1)
  const [retryKey, setRetryKey] = useState(0)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedAdmission, setSelectedAdmission] = useState(null)
  const [expandedAdmissionId, setExpandedAdmissionId] = useState('')
  const isNurse = userRole === 'nurse'

  useEffect(() => {
    let active = true
    const loadHistory = async () => {
      try {
        setLoading(true)
        setError('')
        const response = await getAdmissionHistory({ page, limit: PAGE_SIZE })
        const result = unwrapHistory(response)
        if (active) {
          setAdmissions(result.admissions)
          setTotal(result.total)
          setPages(result.pages)
        }
      } catch (loadError) {
        console.error('Failed to load admission history:', loadError)
        if (active) setError('Unable to load admission history. Please try again.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadHistory()
    return () => {
      active = false
    }
  }, [page, retryKey])

  const filteredAdmissions = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return admissions
    return admissions.filter((admission) => {
      const subject = getSubject(admission) || {}
      const principal = admission.patient || {}
      const patientName = `${subject.firstName || ''} ${subject.lastName || ''}`.toLowerCase()
      const hospitalId = String(subject.hospitalId || principal.hospitalId || '').toLowerCase()
      const ward = getWardName(admission).toLowerCase()
      const reason = String(admission.reason || '').toLowerCase()
      return patientName.includes(query) || hospitalId.includes(query) ||
        ward.includes(query) || reason.includes(query)
    })
  }, [admissions, search])

  const getAdmissionId = (admission) => String(admission._id || admission.id || '')

  const getDetailsPath = (admission) => {
    const admissionId = getAdmissionId(admission)
    const subject = getSubject(admission) || {}
    const patientId =
      getId(admission.patientId) ||
      getId(admission.patient) ||
      getId(subject.patientId)
    const dependantId = getId(admission.dependantId) || getId(admission.dependant)

    if (userRole === 'cashier') {
      return admissionId ? `/cashier/admissions/${admissionId}` : null
    }
    if (userRole === 'hmo') {
      if (!patientId || !admissionId) return null
      const params = new URLSearchParams()
      if (dependantId) params.set('dependantId', dependantId)
      return `/dashboard/hmo/admissions/${patientId}/${admissionId}${params.size ? `?${params}` : ''}`
    }
    if (['superadmin', 'super-admin', 'developer'].includes(userRole)) {
      const route = dependantId && patientId
        ? `/superadmin/admitted/patient/${patientId}/dependant/${dependantId}`
        : patientId
          ? `/superadmin/admitted/patient/${patientId}`
          : null
      return route && admissionId
        ? `${route}?admissionId=${encodeURIComponent(admissionId)}`
        : route
    }

    const rolePaths = {
      nurse: 'nurse',
      doctor: 'doctor',
      'medical-director': 'medical-director',
      pharmacist: 'pharmacist',
      laboratory: 'laboratory',
      sonographer: 'sonographer',
    }
    const routeRole = rolePaths[userRole]
    if (!routeRole || !patientId) return null
    const route = routeRole === 'pharmacist'
      ? `/dashboard/pharmacist/admissions/${patientId}`
      : `/dashboard/${routeRole}/admitted/${patientId}`
    const params = new URLSearchParams({ admissionId })
    if (dependantId) params.set('dependantId', dependantId)
    return `${route}?${params}`
  }

  const openAdmission = (admission) => {
    const path = getDetailsPath(admission)
    if (!path) {
      setExpandedAdmissionId((current) =>
        current === getAdmissionId(admission) ? '' : getAdmissionId(admission)
      )
      return
    }

    const subject = getSubject(admission) || {}
    const patient = admission.patient || null
    const dependantId = getId(admission.dependantId) || getId(admission.dependant)
    const admissionId = getAdmissionId(admission)
    navigate(path, {
      state: {
        admission,
        admissionId,
        dependantId: dependantId || null,
        dependantSnapshot: dependantId ? subject : null,
        patientSnapshot: patient,
        from: 'admission-history',
      },
    })
  }

  const renderAdmissionDetails = (admission) => (
    <div className="space-y-2 bg-base-200/50 p-4 text-sm">
      <p><span className="font-semibold">Reason:</span> {admission.reason || '—'}</p>
      <p><span className="font-semibold">Admitting doctor:</span> {admission.doctorName || admission.doctor?.name || '—'}</p>
      <p><span className="font-semibold">Ward / bed:</span> {getWardName(admission)}{admission.bedNumber ? ` / ${admission.bedNumber}` : ''}</p>
      {Array.isArray(admission.admissions) && admission.admissions.length > 0 && (
        <div>
          <p className="font-semibold">Services and instructions</p>
          <ul className="list-disc pl-5">
            {admission.admissions.map((service, index) => (
              <li key={`${service._id || service.name}-${index}`}>
                {service.name}{service.clinicalInstructions ? ` — ${service.clinicalInstructions}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
      {admission.dischargeNotes && (
        <p><span className="font-semibold">Discharge notes:</span> {admission.dischargeNotes}</p>
      )}
      {admission.cancellationReason && (
        <p><span className="font-semibold">Cancellation reason:</span> {admission.cancellationReason}</p>
      )}
    </div>
  )

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <FaHistory className="text-primary" />
            Admission History
          </h2>
          <p className="text-sm text-base-content/60">
            Discharged and cancelled admissions · {total} records
          </p>
        </div>
        <label className="relative w-full sm:max-w-sm">
          <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/40" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search this page by patient, ID, ward, or reason..."
            className="input input-bordered input-sm w-full pl-9"
          />
        </label>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <span className="loading loading-spinner loading-md text-primary" />
        </div>
      ) : error ? (
        <div className="alert alert-error">
          <span>{error}</span>
          <button className="btn btn-sm" onClick={() => setRetryKey((current) => current + 1)}>
            Retry
          </button>
        </div>
      ) : filteredAdmissions.length === 0 ? (
        <div className="rounded-2xl border border-base-200 bg-base-100 p-10 text-center text-base-content/60">
          No admission history found.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-base-200 bg-base-100">
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Admission period</th>
                  <th>Ward / bed</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAdmissions.map((admission) => {
                  const subject = getSubject(admission) || {}
                  const patient = admission.patient || {}
                  const admissionId = getAdmissionId(admission)
                  const isDischarged = admission.status === 'discharged'
                  return (
                    <React.Fragment key={admissionId}>
                      <tr>
                        <td>
                          <div className="font-semibold">
                            {[subject.firstName, subject.lastName].filter(Boolean).join(' ') || 'Unknown patient'}
                          </div>
                          <div className="font-mono text-xs text-base-content/60">
                            {subject.hospitalId || patient.hospitalId || '—'}
                          </div>
                        </td>
                        <td className="text-xs">
                          <div>{formatNigeriaDateTimeShort(admission.confirmedAt || admission.admittedAt || admission.createdAt)}</div>
                          <div className="text-base-content/60">
                            {formatNigeriaDateTimeShort(isDischarged ? admission.dischargedAt : admission.cancelledAt)}
                          </div>
                        </td>
                        <td>{getWardName(admission)}{admission.bedNumber ? ` · ${admission.bedNumber}` : ''}</td>
                        <td>
                          <span className={`badge ${isDischarged ? 'badge-success' : 'badge-neutral'}`}>
                            {isDischarged ? 'Discharged' : 'Cancelled'}
                          </span>
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              className="btn btn-ghost btn-xs"
                              onClick={() => openAdmission(admission)}
                            >
                              {getDetailsPath(admission)
                                ? 'Details'
                                : expandedAdmissionId === admissionId
                                  ? 'Hide details'
                                  : 'Details'}
                            </button>
                            <button
                              className="btn btn-primary btn-xs"
                              onClick={() => setSelectedAdmission(admission)}
                            >
                              <FaNotesMedical />
                              Reports
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedAdmissionId === admissionId && (
                        <tr><td colSpan={5}>{renderAdmissionDetails(admission)}</td></tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between border-t border-base-200 p-3">
              <span className="text-xs text-base-content/60">Page {page} of {pages}</span>
              <div className="join">
                <button className="join-item btn btn-xs" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
                <button className="join-item btn btn-xs" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Next</button>
              </div>
            </div>
          )}
        </div>
      )}

      {selectedAdmission && (
        <NurseReportModal
          isOpen
          onClose={() => setSelectedAdmission(null)}
          admissionId={getAdmissionId(selectedAdmission)}
          patientId={selectedAdmission.patientId}
          dependantId={selectedAdmission.dependantId}
          patientName={(() => {
            const subject = getSubject(selectedAdmission) || {}
            return `${subject.firstName || ''} ${subject.lastName || ''}`.trim() || 'Patient'
          })()}
          wardName={getWardName(selectedAdmission)}
          bedNumber={selectedAdmission.bedNumber}
          readOnly={!isNurse}
        />
      )}
    </section>
  )
}

export default AdmissionHistoryTab

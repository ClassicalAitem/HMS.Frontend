import React, { useEffect, useMemo, useState } from 'react'
import { activeCardOf } from '@/constants/cardTypes';
import { useNavigate } from 'react-router-dom'
import { SuperAdminLayout } from '@/layouts/superadmin'
import { cancelAdmission, getAdmissions } from '@/services/api/admissionApi'
import { getAllWards } from '@/services/api/wardAPI'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import AdmissionHistoryTab from '@/components/admitted/AdmissionHistoryTab'
import KolakLoader from '@/components/common/KolakLoader'
import toast from 'react-hot-toast'
import { FaBed, FaSearch, FaSyncAlt } from 'react-icons/fa'

const TABS = [
  { key: 'admitted', label: 'On the ward', dateLabel: 'Admitted', empty: 'No one is on the ward' },
  { key: 'pending', label: 'Waiting for a bed', dateLabel: 'Sent for admission', empty: 'No one is waiting for a bed' },
  { key: 'discharged', label: 'Discharged', dateLabel: 'Discharged', empty: 'No discharged patients' },
  { key: 'cancelled', label: 'Cancelled', dateLabel: 'Cancelled', empty: 'No cancelled admissions' },
  { key: 'history', label: 'History' },
]

const getName = (person) =>
  [person?.firstName, person?.middleName, person?.lastName].filter(Boolean).join(' ') || 'Unknown'

const getPlace = (admission) =>
  [admission.wardName, admission.bedNumber ? `Bed ${admission.bedNumber}` : null].filter(Boolean).join(' · ')

const getSubjectLine = (patient) =>
  [
    patient.hospitalId && patient.hospitalId !== '—' ? `ID ${patient.hospitalId}` : null,
    patient.dependantId ? `${patient.relationshipType || 'Dependant'} of ${patient.primaryPatientName || 'Principal'}` : null,
  ].filter(Boolean).join(' · ')

const getDate = (admission, tab) =>
  (tab === 'discharged' && admission.dischargedAt) ||
  (tab === 'cancelled' && admission.cancelledAt) ||
  (tab === 'admitted' && admission.confirmedAt) ||
  admission.admittedAt ||
  admission.createdAt

const SuperAdminAdmittedList = () => {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState('admitted')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 8

  const [pending, setPending] = useState([])
  const [admitted, setAdmitted] = useState([])
  const [discharged, setDischarged] = useState([])
  const [cancelled, setCancelled] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [admissionToCancel, setAdmissionToCancel] = useState(null)
  const [cancellationReasonCode, setCancellationReasonCode] = useState('')
  const [cancellationReason, setCancellationReason] = useState('')
  const [isCancelling, setIsCancelling] = useState(false)

  const loadData = async () => {
    try {
      setLoading(true)
      setError(null)

      const [admissionsRes, wardsRes] =
        await Promise.allSettled([
          getAdmissions(),
          getAllWards(),
        ])

      if (admissionsRes.status === 'rejected') throw admissionsRes.reason

      const rawWards = wardsRes.status === 'fulfilled' ? (wardsRes.value?.data ?? wardsRes.value ?? []) : []
      const wardList = Array.isArray(rawWards) ? rawWards : (rawWards?.wards ?? [])
      const wardMap = new Map(wardList.map(w => [String(w._id || w.id), w.name]))

      const allAdmissions =
        (() => {
          const raw = admissionsRes.value?.data ?? admissionsRes.value ?? []
          return Array.isArray(raw) ? raw : []
        })()

      // Sort admissions by date descending
      const sortedAdmissions = [...allAdmissions].sort(
        (a, b) =>
          new Date(b.admittedAt || b.admissionDate || b.createdAt || 0) -
          new Date(a.admittedAt || a.admissionDate || a.createdAt || 0)
      )

      const pendingList = []
      const admittedList = []
      const dischargedList = []
      const cancelledList = []

      sortedAdmissions.forEach((adm) => {
        // Resolve ward name & bed number cleanly
        const cleanBed = String(adm.bedNumber || adm.bed?.bedNumber || '').trim().replace(/^bed\s*/i, '')
        const hasAssignedBed = !!cleanBed && !cleanBed.toLowerCase().includes('unassigned')
        const isConfirmedByNurse = !!(adm.confirmedAt && hasAssignedBed)
        const rawWard = String(adm.wardId || adm.ward?.id || adm.ward?._id || adm.ward || '')
        const resolvedWard = isConfirmedByNurse
          ? (wardMap.get(rawWard) || adm.ward?.name || adm.wardName || (rawWard && !rawWard.includes('-') ? rawWard : null) || '')
          : ''
        const finalBed = isConfirmedByNurse ? cleanBed : ''

        const admission = {
          ...adm,
          doctorName:
            adm.doctorName ||
            adm.doctor?.name ||
            `${adm.doctor?.firstName || ''} ${adm.doctor?.lastName || ''}`.trim() ||
            null,
          wardName: resolvedWard,
          bedNumber: finalBed,
        }
        const isDep = !!adm.dependantId
        const person = isDep ? admission.dependant : admission.patient
        const primaryPatient = isDep ? admission.patient || person?.patient : null

        if (!person) return

        const item = {
          admission,
          patient: isDep
            ? {
                ...person,
                dependantId: person.id,
                primaryPatientId: primaryPatient?.id || adm.patientId,
                primaryPatientName: primaryPatient
                  ? `${primaryPatient.firstName || ''} ${primaryPatient.lastName || ''}`.trim()
                  : 'Principal',
                hospitalId: person.hospitalId || primaryPatient?.hospitalId || '—',
                relationshipType: person.relationshipType || person.relationship,
                isFamilyCard: primaryPatient?.isFamilyCard,
                cardType: activeCardOf(person, primaryPatient),
              }
            : person,
        }

        if (adm.status === 'cancelled') {
          cancelledList.push(item)
        } else if (adm.status === 'discharged') {
          dischargedList.push(item)
        } else if (!adm.confirmedAt || adm.status === 'pending' || !hasAssignedBed) {
          pendingList.push(item)
        } else {
          admittedList.push(item)
        }
      })

      setPending(pendingList)
      setAdmitted(admittedList)
      setDischarged(dischargedList)
      setCancelled(cancelledList)
    } catch (err) {
      console.error('SuperAdminAdmittedList error:', err)
      setError('Failed to load admissions data. Please try again.')
      toast.error('Failed to load admissions data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const currentList = useMemo(() => {
    if (activeTab === 'admitted') return admitted
    if (activeTab === 'pending') return pending
    if (activeTab === 'discharged') return discharged
    return cancelled
  }, [activeTab, admitted, pending, discharged, cancelled])

  const filteredList = useMemo(() => {
    if (!search.trim()) return currentList
    const q = search.toLowerCase()
    return currentList.filter((item) => {
      const p = item.patient
      const adm = item.admission
      const name = `${p.firstName || ''} ${p.middleName || ''} ${p.lastName || ''}`.toLowerCase()
      const hospId = (p.hospitalId || '').toLowerCase()
      const ward = (adm.ward?.name || adm.wardName || '').toLowerCase()
      const bed = (adm.bedNumber || adm.bed?.bedNumber || '').toLowerCase()
      const doctor = (
        adm.admittedByDoctor?.name ||
        adm.doctorName ||
        adm.doctor?.firstName ||
        ''
      ).toLowerCase()
      const diag = (adm.diagnosis || adm.reason || '').toLowerCase()

      return (
        name.includes(q) ||
        hospId.includes(q) ||
        ward.includes(q) ||
        bed.includes(q) ||
        doctor.includes(q) ||
        diag.includes(q)
      )
    })
  }, [currentList, search])

  const paginatedList = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filteredList.slice(start, start + itemsPerPage)
  }, [filteredList, currentPage])

  const totalPages = Math.ceil(filteredList.length / itemsPerPage) || 1

  const handleTabChange = (tab) => {
    setActiveTab(tab)
    setCurrentPage(1)
  }

  const handleCancelAdmission = async () => {
    if (!admissionToCancel || !cancellationReasonCode) {
      toast.error('Select a reason for cancelling this admission')
      return
    }
    const reason = cancellationReasonCode === 'patient_refusal'
      ? 'Patient refusal'
      : cancellationReason.trim()
    if (!reason) {
      toast.error('Enter the reason for cancelling this admission')
      return
    }
    if (reason.length > 500) {
      toast.error('Cancellation reason cannot exceed 500 characters')
      return
    }

    setIsCancelling(true)
    try {
      const admissionId = admissionToCancel.admission.id || admissionToCancel.admission._id
      await cancelAdmission(admissionId, {
        cancellationReasonCode,
        cancellationReason: reason,
      })
      const cancelledItem = {
        ...admissionToCancel,
        admission: {
          ...admissionToCancel.admission,
          status: 'cancelled',
          cancelledAt: new Date().toISOString(),
          cancellationReasonCode,
          cancellationReason: reason,
        },
      }
      setPending((items) => items.filter((item) =>
        String(item.admission.id || item.admission._id) !== String(admissionId)
      ))
      setCancelled((items) => [cancelledItem, ...items])
      setAdmissionToCancel(null)
      setCancellationReasonCode('')
      setCancellationReason('')
      setActiveTab('cancelled')
      setCurrentPage(1)
      toast.success(
        cancellationReasonCode === 'patient_refusal'
          ? 'Admission cancelled; patient returned to the doctor queue for re-verification'
          : 'Admission cancelled'
      )
    } catch (err) {
      toast.error(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          'Failed to cancel admission'
      )
    } finally {
      setIsCancelling(false)
    }
  }

  const openAdmission = ({ patient, admission }) => {
    const isDependant = !!patient.dependantId
    const path = isDependant
      ? `/superadmin/admitted/patient/${patient.primaryPatientId}/dependant/${patient.id}`
      : `/superadmin/admitted/patient/${patient.id}`
    navigate(`${path}?admissionId=${encodeURIComponent(admission.id || admission._id)}`, {
      state: {
        patientSnapshot: patient,
        admission,
        ...(isDependant ? { dependantSnapshot: patient, dependantId: patient.id } : {}),
      },
    })
  }

  const startCancel = (item) => {
    setAdmissionToCancel(item)
    setCancellationReasonCode('')
    setCancellationReason('')
  }

  const counts = {
    admitted: admitted.length,
    pending: pending.length,
    discharged: discharged.length,
    cancelled: cancelled.length,
  }
  const tab = TABS.find((entry) => entry.key === activeTab)

  const renderActions = (item) => (
    <>
      {activeTab === 'pending' && item.admission.status === 'active' && !item.admission.confirmedAt && (
        <button type="button" className="btn btn-sm btn-ghost text-error" onClick={() => startCancel(item)}>
          Cancel
        </button>
      )}
      <button type="button" className="btn btn-sm btn-outline" onClick={() => openAdmission(item)}>
        Open
      </button>
    </>
  )

  const renderNote = (admission) => {
    if (activeTab === 'cancelled' && admission.cancellationReason) {
      return <p className="text-xs text-base-content/60">{admission.cancellationReason}</p>
    }
    if (activeTab === 'admitted' && admission.dischargeReady) {
      return (
        <p className="flex items-center gap-2 text-xs text-base-content/80">
          <span className="h-2 w-2 rounded-full bg-warning" /> Ready to go home
        </p>
      )
    }
    return null
  }

  return (
    <SuperAdminLayout>
      {loading && <KolakLoader fullscreen />}
      <section className="min-w-0 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-base-content sm:text-2xl">Ward admissions</h1>
          <button type="button" onClick={loadData} className="btn btn-sm btn-ghost">
            <FaSyncAlt className="h-3 w-3" /> Refresh
          </button>
        </div>

        <div className="rounded-2xl border border-base-200 bg-base-100">
          <div className="flex overflow-x-auto overflow-y-hidden border-b border-base-200 px-2" role="tablist">
            {TABS.map(({ key, label }) => (
              <button
                key={key}
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => handleTabChange(key)}
                className={`-mb-px flex shrink-0 items-center whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === key
                    ? 'border-primary text-primary'
                    : 'border-transparent text-base-content/60 hover:text-base-content'
                }`}
              >
                {label}
                {key in counts && (
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                      key === 'pending' && counts.pending > 0
                        ? 'bg-warning/25 text-base-content'
                        : 'bg-base-200 text-base-content/70'
                    }`}
                  >
                    {counts[key]}
                  </span>
                )}
              </button>
            ))}
          </div>

          {activeTab !== 'history' && (
            <div className="p-3">
              <label className="input input-bordered input-sm flex w-full items-center gap-2 sm:ml-auto sm:w-72">
                <FaSearch className="h-3.5 w-3.5 text-base-content/40" />
                <input
                  type="text"
                  className="grow"
                  placeholder="Search name, ID, ward or doctor"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setCurrentPage(1)
                  }}
                />
              </label>
            </div>
          )}
        </div>

        {activeTab === 'history' ? (
          <AdmissionHistoryTab userRole="superadmin" />
        ) : error ? (
          <div className="rounded-2xl border border-base-200 bg-base-100 p-10 text-center">
            <p className="mb-4 text-sm font-semibold text-error">{error}</p>
            <button type="button" onClick={loadData} className="btn btn-sm btn-primary">Try again</button>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="rounded-2xl border border-base-200 bg-base-100 p-10 text-center">
            <FaBed className="mx-auto mb-3 h-10 w-10 text-base-content/20" />
            <p className="font-semibold text-base-content">
              {loading ? 'Loading...' : search ? `No patients match "${search}"` : tab.empty}
            </p>
          </div>
        ) : (
          <>
            {/* Phones and tablets */}
            <div className="flex flex-col gap-3 lg:hidden">
              {paginatedList.map((item) => (
                <div
                  key={item.admission.id || item.admission._id}
                  className="space-y-3 rounded-2xl border border-base-200 bg-base-100 p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-base-content">{getName(item.patient)}</p>
                    <p className="text-xs text-base-content/60">{getSubjectLine(item.patient)}</p>
                  </div>
                  <div className="space-y-1 text-sm text-base-content/80">
                    {getPlace(item.admission) && <p>{getPlace(item.admission)}</p>}
                    {item.admission.doctorName && <p>{item.admission.doctorName}</p>}
                    <p className="text-base-content/60">
                      {tab.dateLabel} {formatNigeriaDateTimeShort(getDate(item.admission, activeTab))}
                    </p>
                    {renderNote(item.admission)}
                  </div>
                  <div className="flex justify-end gap-2">{renderActions(item)}</div>
                </div>
              ))}
            </div>

            {/* Desktop */}
            <div className="hidden overflow-hidden rounded-2xl border border-base-200 bg-base-100 lg:block">
              <table className="table w-full">
                <thead className="text-xs text-base-content/60">
                  <tr>
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">Ward & bed</th>
                    <th className="px-4 py-3 font-medium">Doctor</th>
                    <th className="px-4 py-3 font-medium">{tab.dateLabel}</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {paginatedList.map((item) => (
                    <tr key={item.admission.id || item.admission._id} className="hover:bg-base-200/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-base-content">{getName(item.patient)}</div>
                        <div className="text-xs text-base-content/60">{getSubjectLine(item.patient)}</div>
                      </td>
                      <td className="px-4 py-3 text-base-content/80">
                        {getPlace(item.admission) || <span className="text-base-content/40">—</span>}
                      </td>
                      <td className="px-4 py-3 text-base-content/80">
                        {item.admission.doctorName || <span className="text-base-content/40">—</span>}
                      </td>
                      <td className="px-4 py-3 text-base-content/80">
                        {formatNigeriaDateTimeShort(getDate(item.admission, activeTab))}
                        {renderNote(item.admission)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">{renderActions(item)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 text-sm text-base-content/70">
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={currentPage === 1}
                  className="btn btn-sm btn-outline"
                >
                  Prev
                </button>
                Page {currentPage} of {totalPages}
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                  disabled={currentPage === totalPages}
                  className="btn btn-sm btn-outline"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}

        {admissionToCancel && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget && !isCancelling) setAdmissionToCancel(null)
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="cancel-admission-title"
              className="w-full max-w-lg rounded-xl bg-base-100 p-5 shadow-xl"
            >
              <h2 id="cancel-admission-title" className="text-lg font-bold">
                Cancel admission
              </h2>
              <p className="mt-1 text-sm text-base-content/70">
                Cancel the pending admission for {admissionToCancel.patient.firstName} {admissionToCancel.patient.lastName}.
              </p>
              <label className="form-control mt-4">
                <span className="label-text mb-1">Reason</span>
                <select
                  className="select select-bordered"
                  value={cancellationReasonCode}
                  onChange={(event) => {
                    setCancellationReasonCode(event.target.value)
                    setCancellationReason('')
                  }}
                  disabled={isCancelling}
                >
                  <option value="">Select a reason</option>
                  <option value="patient_refusal">Patient refusal</option>
                  <option value="other">Other reason</option>
                </select>
              </label>
              {cancellationReasonCode === 'patient_refusal' && (
                <p className="mt-2 text-xs text-info">
                  The patient will return to the doctor queue for re-verification.
                </p>
              )}
              {cancellationReasonCode === 'other' && (
                <label className="form-control mt-3">
                  <span className="label-text mb-1">Cancellation details</span>
                  <textarea
                    className="textarea textarea-bordered"
                    rows={3}
                    maxLength={500}
                    value={cancellationReason}
                    onChange={(event) => setCancellationReason(event.target.value)}
                    disabled={isCancelling}
                    placeholder="Enter the reason for cancellation"
                  />
                </label>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setAdmissionToCancel(null)}
                  disabled={isCancelling}
                >
                  Keep admission
                </button>
                <button
                  type="button"
                  className="btn btn-error"
                  onClick={handleCancelAdmission}
                  disabled={
                    isCancelling ||
                    !cancellationReasonCode ||
                    (cancellationReasonCode === 'other' && !cancellationReason.trim())
                  }
                >
                  {isCancelling ? 'Cancelling...' : 'Confirm cancellation'}
                </button>
              </div>
            </section>
          </div>
        )}
      </section>
    </SuperAdminLayout>
  )
}

export default SuperAdminAdmittedList

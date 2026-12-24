import React, { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import {
  approvePaymentWaiver,
  getAdmissionsAwaitingPayment,
  getPaymentWaiverHistory,
  withdrawPaymentWaiver,
} from '@/services/api/admissionApi'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import { FaSearch } from 'react-icons/fa'

const personName = (admission) => {
  const person = admission.dependant || admission.patient || {}
  return `${person.firstName || ''} ${person.lastName || ''}`.trim() || 'Patient'
}

const personId = (admission) =>
  admission.dependant?.dependantId ||
  admission.dependant?.hospitalId ||
  admission.patient?.hospitalId ||
  admission.patient?.patientId ||
  ''

const roleLabel = (role) => String(role || '').replace(/-/g, ' ')

const admissionId = (admission) => admission._id || admission.id

// Medical Director / Super Admin: the cashier contacts them in person, then they approve the
// patient here so the nurse can admit without payment.
const AdmitWithoutPaymentApprovals = () => {
  const [view, setView] = useState('pending') // 'pending' | 'history'
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [search, setSearch] = useState('')
  const [approving, setApproving] = useState(null)
  const [reason, setReason] = useState('')
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getAdmissionsAwaitingPayment()
      setItems(Array.isArray(data) ? data : [])
    } catch {
      toast.error('Could not load patients waiting for a bed')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true)
    try {
      const data = await getPaymentWaiverHistory()
      setHistory(Array.isArray(data) ? data : [])
      setHistoryLoaded(true)
    } catch {
      toast.error('Could not load approval history')
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (view === 'history' && !historyLoaded) loadHistory()
  }, [view, historyLoaded, loadHistory])

  const filterByPerson = useCallback(
    (list) => {
      const q = search.trim().toLowerCase()
      if (!q) return list
      return list.filter((admission) =>
        `${personName(admission)} ${personId(admission)}`.toLowerCase().includes(q)
      )
    },
    [search]
  )

  const visible = useMemo(() => filterByPerson(items), [items, filterByPerson])
  const visibleHistory = useMemo(() => filterByPerson(history), [history, filterByPerson])

  const approve = async (admission) => {
    const id = admissionId(admission)
    setBusyId(id)
    try {
      await approvePaymentWaiver(id, reason.trim())
      toast.success(`${personName(admission)} approved. The nurse can admit now.`)
      setApproving(null)
      setReason('')
      setHistoryLoaded(false)
      load()
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Could not approve')
    } finally {
      setBusyId(null)
    }
  }

  const withdraw = async (admission) => {
    if (!window.confirm(`Withdraw the approval for ${personName(admission)}?`)) return
    const id = admissionId(admission)
    setBusyId(id)
    try {
      await withdrawPaymentWaiver(id)
      toast.success('Approval withdrawn')
      setHistoryLoaded(false)
      load()
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Could not withdraw')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-base-content">Admit without payment</h1>
          <p className="text-sm text-base-content/60">
            {view === 'pending'
              ? 'Patients waiting for a bed. Approve one when the cashier asks you.'
              : 'Past decisions — who was approved without payment, by whom and when.'}
          </p>
        </div>
        <div role="tablist" className="tabs tabs-boxed h-fit shrink-0">
          <button
            type="button"
            role="tab"
            className={`tab ${view === 'pending' ? 'tab-active' : ''}`}
            onClick={() => setView('pending')}
          >
            Pending
          </button>
          <button
            type="button"
            role="tab"
            className={`tab ${view === 'history' ? 'tab-active' : ''}`}
            onClick={() => setView('history')}
          >
            History
          </button>
        </div>
      </div>

      <label className="input input-bordered flex w-full items-center gap-2 sm:w-96">
        <FaSearch className="text-base-content/40" />
        <input
          type="text"
          className="grow"
          placeholder="Search name or ID"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>

      {view === 'history' ? (
        historyLoading ? (
          <div className="flex justify-center py-16">
            <span className="loading loading-spinner loading-md" />
          </div>
        ) : visibleHistory.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 px-6 py-14 text-center">
            <p className="font-semibold text-base-content">
              {history.length === 0 ? 'No approvals yet' : 'No patient matches your search'}
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleHistory.map((admission) => {
              const id = admissionId(admission)
              const waiver = admission.paymentWaiver || {}
              const isWithdrawn = waiver.status === 'withdrawn'
              const isAdmitted = Boolean(admission.confirmedAt)
              const bed = admission.placementBedNumber
              return (
                <li key={id} className="rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-base-content">{personName(admission)}</p>
                      {admission.dependantId && <span className="text-xs text-base-content/50">Dependant</span>}
                      {isWithdrawn ? (
                        <span className="badge badge-ghost badge-sm">Withdrawn</span>
                      ) : (
                        <span className="badge badge-success badge-sm">Approved</span>
                      )}
                      <span className="badge badge-outline badge-sm text-base-content/60">
                        {isAdmitted ? 'Admitted' : 'Not yet admitted'}
                      </span>
                    </div>
                    <p className="text-xs text-base-content/60">
                      {[personId(admission), bed ? `Bed ${String(bed).replace(/^bed\s*/i, '')}` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="text-xs text-base-content/60">
                      {`By ${waiver.approvedByName || 'approver'}${waiver.approvedByRole ? ` (${roleLabel(waiver.approvedByRole)})` : ''}`}
                      {waiver.approvedAt ? ` · ${formatNigeriaDateTimeShort(waiver.approvedAt)}` : ''}
                    </p>
                    {waiver.reason && (
                      <p className="text-xs text-base-content/60 whitespace-pre-wrap">{`“${waiver.reason}”`}</p>
                    )}
                    {isWithdrawn && waiver.withdrawnAt && (
                      <p className="text-xs text-base-content/50">
                        {`Withdrawn · ${formatNigeriaDateTimeShort(waiver.withdrawnAt)}`}
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )
      ) : loading ? (
        <div className="flex justify-center py-16">
          <span className="loading loading-spinner loading-md" />
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 px-6 py-14 text-center">
          <p className="font-semibold text-base-content">
            {items.length === 0 ? 'No one is waiting for a bed' : 'No patient matches your search'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((admission) => {
            const id = admission._id || admission.id
            const waiver = admission.paymentWaiver
            const isApproved = waiver?.status === 'approved'
            const bed = admission.placementBedNumber
            const isOpen = approving === id
            return (
              <li key={id} className="rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-base-content">{personName(admission)}</p>
                      {admission.dependantId && <span className="text-xs text-base-content/50">Dependant</span>}
                      {isApproved && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-base-content/70">
                          <span className="h-2 w-2 rounded-full bg-success" />
                          Approved
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-base-content/60">
                      {[personId(admission), admission.reason, bed ? `Bed ${String(bed).replace(/^bed\s*/i, '')}` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {isApproved && (
                      <p className="text-xs text-base-content/60">
                        {`By ${waiver.approvedByName || 'approver'}${waiver.approvedByRole ? ` (${roleLabel(waiver.approvedByRole)})` : ''}`}
                        {waiver.approvedAt ? ` · ${formatNigeriaDateTimeShort(waiver.approvedAt)}` : ''}
                        {waiver.reason ? ` · ${waiver.reason}` : ''}
                      </p>
                    )}
                  </div>

                  {isApproved ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost border-base-300 shrink-0"
                      onClick={() => withdraw(admission)}
                      disabled={busyId === id}
                    >
                      Withdraw
                    </button>
                  ) : (
                    !isOpen && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary shrink-0"
                        onClick={() => {
                          setApproving(id)
                          setReason('')
                        }}
                      >
                        Approve without payment
                      </button>
                    )
                  )}
                </div>

                {isOpen && !isApproved && (
                  <div className="mt-3 space-y-2 border-t border-base-200 pt-3">
                    <textarea
                      aria-label="Reason for approval"
                      className="textarea textarea-bordered w-full"
                      rows={2}
                      maxLength={300}
                      placeholder="Why can this patient be admitted without paying?"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setApproving(null)}>
                        Back
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!reason.trim() || busyId === id}
                        onClick={() => approve(admission)}
                      >
                        {busyId === id && <span className="loading loading-spinner loading-xs" />}
                        Approve
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default AdmitWithoutPaymentApprovals

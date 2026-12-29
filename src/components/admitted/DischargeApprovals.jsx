import React, { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { decideDischargeApproval, getDischargeApprovals } from '@/services/api/admissionApi'
import { getSocket } from '@/services/socket'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import { FaSearch } from 'react-icons/fa'

const personOf = (admission) => admission.dependant || admission.patient || {}

const personName = (admission) => {
  const person = personOf(admission)
  return `${person.firstName || ''} ${person.lastName || ''}`.trim() || 'Patient'
}

const personId = (admission) => {
  const person = personOf(admission)
  return person.dependantId || person.hospitalId || person.patientId || ''
}

const roleLabel = (role) => String(role || '').replace(/-/g, ' ')

const byLine = (name, role, at) =>
  `${name || 'Staff'}${role ? ` (${roleLabel(role)})` : ''}${at ? ` · ${formatNigeriaDateTimeShort(at)}` : ''}`

// Medical Director / Super Admin: answer the ward's requests to discharge a patient who still owes money.
const DischargeApprovals = () => {
  const [view, setView] = useState('pending') // 'pending' | 'history'
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(null) // { id, decision }
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  useEffect(() => {
    let active = true
    getDischargeApprovals(view)
      .then((data) => { if (active) setItems(Array.isArray(data) ? data : []) })
      .catch(() => { if (active) toast.error('Could not load discharge requests') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [view, reloadKey])

  useEffect(() => {
    const socket = getSocket()
    socket.on('discharge:approval-requested', reload)
    return () => socket.off('discharge:approval-requested', reload)
  }, [reload])

  const changeView = (next) => {
    if (next === view) return
    setItems([])
    setLoading(true)
    setOpen(null)
    setView(next)
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return items
    return items.filter((admission) => `${personName(admission)} ${personId(admission)}`.toLowerCase().includes(q))
  }, [items, search])

  const decide = async (admission) => {
    setBusy(true)
    try {
      await decideDischargeApproval(open.id, {
        decision: open.decision,
        amount: admission.dischargeApproval.amount,
        note: note.trim(),
      })
      toast.success(
        open.decision === 'approved'
          ? `${personName(admission)} approved. The ward can discharge now.`
          : 'Request declined'
      )
      setOpen(null)
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Could not save your answer')
    } finally {
      setBusy(false)
      reload()
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-base-content">Discharge with a balance</h1>
          <p className="text-sm text-base-content/60">
            {view === 'pending'
              ? 'Patients the ward wants to discharge before they have paid in full.'
              : 'Past decisions — who was approved or declined, by whom and when.'}
          </p>
        </div>
        <div role="tablist" className="tabs tabs-boxed h-fit shrink-0">
          {['pending', 'history'].map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              className={`tab capitalize ${view === key ? 'tab-active' : ''}`}
              onClick={() => changeView(key)}
            >
              {key}
            </button>
          ))}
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

      {loading ? (
        <div className="flex justify-center py-16">
          <span className="loading loading-spinner loading-md" />
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 px-6 py-14 text-center">
          <p className="font-semibold text-base-content">
            {items.length > 0
              ? 'No patient matches your search'
              : view === 'pending'
                ? 'No discharge requests waiting'
                : 'No decisions yet'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((admission) => {
            const id = admission._id || admission.id
            const request = admission.dischargeApproval || {}
            const isPending = request.status === 'pending'
            const isOpen = open?.id === id
            const isDeclining = isOpen && open.decision === 'declined'
            return (
              <li key={id} className="rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-base-content">{personName(admission)}</p>
                      {admission.dependantId && <span className="text-xs text-base-content/50">Dependant</span>}
                      {!isPending && (
                        <span className={`badge badge-sm ${request.status === 'approved' ? 'badge-success' : 'badge-error'}`}>
                          {request.status === 'approved' ? 'Approved' : 'Declined'}
                        </span>
                      )}
                      {!isPending && (
                        <span className="badge badge-outline badge-sm text-base-content/60">
                          {admission.dischargedAt ? 'Discharged' : 'Not yet discharged'}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-error">
                      {`₦${Number(request.amount || 0).toLocaleString()} owed when requested`}
                    </p>
                    <p className="text-xs text-base-content/60">
                      {[personId(admission), admission.ward, admission.bedNumber ? `Bed ${String(admission.bedNumber).replace(/^bed\s*/i, '')}` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="whitespace-pre-wrap text-sm text-base-content/80">{`“${request.reason || ''}”`}</p>
                    <p className="text-xs text-base-content/60">
                      {`Asked by ${byLine(request.requestedByName, request.requestedByRole, request.requestedAt)}`}
                    </p>
                    {!isPending && (
                      <p className="text-xs text-base-content/60">
                        {`Answered by ${byLine(request.decidedByName, request.decidedByRole, request.decidedAt)}`}
                        {request.decisionNote ? ` · ${request.decisionNote}` : ''}
                      </p>
                    )}
                  </div>

                  {isPending && !isOpen && (
                    <div className="flex shrink-0 gap-2">
                      {[['declined', 'Decline', 'btn-ghost border-base-300'], ['approved', 'Approve', 'btn-primary']].map(
                        ([decision, label, style]) => (
                          <button
                            key={decision}
                            type="button"
                            className={`btn btn-sm ${style}`}
                            disabled={busy}
                            onClick={() => {
                              setOpen({ id, decision })
                              setNote('')
                            }}
                          >
                            {label}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>

                {isPending && isOpen && (
                  <div className="mt-3 space-y-2 border-t border-base-200 pt-3">
                    <textarea
                      aria-label={isDeclining ? 'Reason for declining' : 'Note for the ward'}
                      className="textarea textarea-bordered w-full"
                      rows={2}
                      maxLength={500}
                      placeholder={isDeclining ? 'Why is this declined?' : 'Note, such as when the balance will be paid (optional)'}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setOpen(null)}>
                        Back
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${isDeclining ? 'btn-error' : 'btn-primary'}`}
                        disabled={busy || (isDeclining && !note.trim())}
                        onClick={() => decide(admission)}
                      >
                        {busy && <span className="loading loading-spinner loading-xs" />}
                        {isDeclining ? 'Decline request' : 'Approve discharge'}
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

export default DischargeApprovals

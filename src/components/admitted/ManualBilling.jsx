import React, { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { getManualBilling, startManualBilling, stopManualBilling } from '@/services/api/admissionApi'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'

const DAY = 24 * 60 * 60 * 1000

const daysAgo = (date) => {
  const days = Math.floor((Date.now() - new Date(date).getTime()) / DAY)
  if (days < 0) return `planned for ${formatNigeriaDateTimeShort(date)}`
  if (days === 0) return 'today'
  return days === 1 ? '1 day ago' : `${days} days ago`
}

// Nurse / Super Admin: a procedure fee covers the stay, until staff start billing by hand
// because the patient is still not well. Only the Super Admin can stop it.
const ManualBilling = ({ admission, patientName = 'this patient', onChanged, canStop = false }) => {
  const admissionId = admission?._id || admission?.id
  const isActive = admission?.status === 'active'
  const isProcedure = Boolean(
    admission?.surgeryId || admission?.isProcedureLinked || admission?.coveredByProcedure
  )
  const [state, setState] = useState(null)
  const [isOpen, setIsOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!admissionId || !isProcedure) return undefined
    let active = true
    setState(null)
    getManualBilling(admissionId)
      .then((data) => { if (active) setState(data) })
      .catch(() => { if (active) toast.error('Could not check the procedure cover') })
    return () => { active = false }
  }, [admissionId, isProcedure])

  if (!isProcedure || !state) return null

  const started = state.manualBilling
  if (!started && !isActive) return null
  const canStart = Boolean(state.availableFrom) && new Date(state.availableFrom) <= new Date()

  const handleSubmit = async () => {
    if (!reason.trim()) return
    setSaving(true)
    try {
      setState(await (started ? stopManualBilling : startManualBilling)(admissionId, reason.trim()))
      setIsOpen(false)
      setReason('')
      toast.success(started ? 'Billing stopped' : 'Billing started')
      onChanged?.()
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.response?.data?.message || (started ? 'Could not stop billing' : 'Could not start billing'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3 rounded-2xl border border-base-200 bg-base-100 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-base-content">
            {started ? 'Billed under the admission' : 'Covered by the procedure fee'}
          </p>
          <p className="text-base-content/70">
            {started
              ? `Started ${formatNigeriaDateTimeShort(started.startedAt)}${started.startedByName ? ` by ${started.startedByName}` : ''}. ${started.reason || ''}`
              : `${admission.procedureName || 'Surgery'}: ${daysAgo(state.operationDate)}.${
                  canStart ? '' : ` Billing can be started from ${formatNigeriaDateTimeShort(state.availableFrom)}.`
                }`}
          </p>
        </div>
        {!started && (
          <button
            type="button"
            className="btn btn-sm btn-primary shrink-0"
            disabled={!canStart}
            onClick={() => setIsOpen(true)}
          >
            Start billing
          </button>
        )}
        {started && canStop && (
          <button type="button" className="btn btn-sm btn-outline shrink-0" onClick={() => setIsOpen(true)}>
            Stop billing
          </button>
        )}
      </div>

      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) setIsOpen(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="start-billing-title"
            className="w-full max-w-lg rounded-2xl bg-base-100 p-5 shadow-xl"
          >
            <h2 id="start-billing-title" className="text-lg font-semibold">
              {started ? 'Stop billing' : 'Start billing'} {patientName}?
            </h2>
            <p className="mt-2 text-sm text-base-content/70">
              {started
                ? 'From now on the procedure fee covers the patient again. Everything used since billing started stays under the admission and must still be paid.'
                : 'Medicines, IV fluids, consumables, lab tests and scans used from now on will be charged under the admission. Everything used before now stays covered by the procedure fee. Only the Super Admin can stop it.'}
            </p>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium">Reason</span>
              <textarea
                className="textarea textarea-bordered w-full"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={saving}
                placeholder={started ? 'e.g. Started on the wrong patient' : 'e.g. Still has fever after surgery'}
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setIsOpen(false)} disabled={saving}>
                Not now
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleSubmit}
                disabled={saving || !reason.trim()}
              >
                {saving ? 'Saving...' : started ? 'Stop billing' : 'Start billing'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

export default ManualBilling

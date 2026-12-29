import React, { useCallback, useEffect, useState } from 'react'
import {
  FaTimes,
  FaSignOutAlt,
  FaCheckCircle,
  FaExclamationTriangle,
  FaBed,
  FaCalendarAlt,
  FaUserNurse,
  FaFileInvoiceDollar,
} from 'react-icons/fa'
import toast from 'react-hot-toast'
import { dischargeAdmission, getAdmissionFinancialStatus, requestDischargeApproval } from '@/services/api/admissionApi'
import { getSocket } from '@/services/socket'
import { useAppSelector } from '@/store/hooks'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'

const DischargePatientModal = ({
  isOpen,
  onClose,
  admission,
  patientName = 'Patient',
  onDischarged,
  onOpenBillingModal,
}) => {
  const [dischargeNotes, setDischargeNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [finance, setFinance] = useState(null)
  const [financeLoading, setFinanceLoading] = useState(false)
  const [overrideReason, setOverrideReason] = useState('')
  const [requestReason, setRequestReason] = useState('')
  const [requesting, setRequesting] = useState(false)
  const role = useAppSelector((state) => String(state.auth.user?.role || state.auth.user?.accountType || '').toLowerCase())
  const canOverride = ['medical-director', 'super-admin', 'superadmin', 'developer'].includes(role)
  const financeAdmissionId = admission?._id || admission?.id

  useEffect(() => {
    if (!isOpen || !financeAdmissionId) return undefined
    let active = true
    setFinanceLoading(true)
    setOverrideReason('')
    setRequestReason('')
    getAdmissionFinancialStatus(financeAdmissionId)
      .then((data) => { if (active) setFinance(data) })
      .catch(() => { if (active) setFinance(null) })
      .finally(() => { if (active) setFinanceLoading(false) })
    return () => { active = false }
  }, [isOpen, financeAdmissionId])

  const refreshFinance = useCallback(async () => {
    try {
      setFinance(await getAdmissionFinancialStatus(financeAdmissionId))
    } catch {
      // Keep the last known balance on screen; the server checks again on discharge.
    }
  }, [financeAdmissionId])

  // The answer appears here without closing the window
  useEffect(() => {
    if (!isOpen || !financeAdmissionId) return undefined
    const socket = getSocket()
    const onDecided = (payload) => {
      if (String(payload?.admissionId) === String(financeAdmissionId)) refreshFinance()
    }
    socket.on('discharge:approval-decided', onDecided)
    return () => socket.off('discharge:approval-decided', onDecided)
  }, [isOpen, financeAdmissionId, refreshFinance])

  if (!isOpen || !admission) return null

  const isSettled = Boolean(finance?.isSettled)
  const approval = finance?.dischargeApproval || null
  const isApproved = Boolean(finance?.dischargeApproved)
  const blockedByMoney =
    !financeLoading && finance && !isSettled && !isApproved && !(canOverride && overrideReason.trim())

  const admissionId = admission._id || admission.id
  const isDoctorCleared = Boolean(admission.dischargeReady)
  const doctorNote = admission.dischargeOrderNote || ''
  const wardName = admission.ward || admission.wardId || 'General Ward'
  const bedNum = admission.bedNumber || 'Unassigned'
  const admittedDateStr = admission.admittedAt
    ? formatNigeriaDateTimeShort(admission.admittedAt)
    : 'Unknown'

  const handleRequestApproval = async () => {
    setRequesting(true)
    try {
      await requestDischargeApproval(admissionId, requestReason.trim())
      toast.success('Approval requested. You will be told when it is answered.')
      setRequestReason('')
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.response?.data?.message || 'Could not send the request')
    } finally {
      await refreshFinance()
      setRequesting(false)
    }
  }

  const handleDischarge = async (e) => {
    e.preventDefault()
    if (!admissionId) return
    if (!isDoctorCleared) {
      toast.error('A doctor must record discharge clearance in a ward round first.')
      return
    }

    setSubmitting(true)
    try {
      const finalNote = dischargeNotes.trim() || 'Discharged by nursing team upon clinical review'
      await dischargeAdmission(admissionId, finalNote, canOverride && !isSettled ? overrideReason.trim() : undefined)
      toast.success(`Patient ${patientName} has been successfully discharged!`)
      if (onDischarged) onDischarged()
      onClose()
    } catch (err) {
      console.error('Failed to discharge patient:', err)
      toast.error(
        err?.response?.data?.error || err?.response?.data?.message || 'Failed to discharge patient'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="bg-base-100 rounded-3xl max-w-lg w-full shadow-2xl border border-base-300 overflow-hidden animate-scaleUp">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-base-200 bg-base-200/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-warning/15 text-warning rounded-2xl shrink-0">
              <FaSignOutAlt className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-base-content truncate">
                Discharge Inpatient
              </h2>
              <p className="text-xs text-base-content/60 truncate">
                Nursing Discharge & Bed Clearance
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="btn btn-sm btn-circle btn-ghost shrink-0 text-base-content/60 hover:text-base-content"
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleDischarge} className="p-4 sm:p-6 space-y-4">
          {/* Patient Stay Summary Card */}
          <div className="bg-base-200/40 rounded-2xl p-3.5 border border-base-200 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-base-content text-sm">{patientName}</span>
              <span className="badge badge-neutral text-[11px] font-semibold">
                Bed: {bedNum}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-base-content/70">
              <div>Ward: <strong className="text-base-content">{wardName}</strong></div>
              <div>Admitted: <strong className="text-base-content">{admittedDateStr}</strong></div>
            </div>
          </div>

          {/* Doctor Clearance Status Card */}
          {isDoctorCleared ? (
            <div className="bg-success/10 border border-success/30 rounded-2xl p-3.5 space-y-1.5 text-xs text-base-content">
              <div className="flex items-center gap-2 font-bold text-success">
                <FaCheckCircle className="w-4 h-4 shrink-0" />
                <span>Doctor Discharge Clearance Certified</span>
              </div>
              <p className="text-base-content/80 text-[11px] pl-6 font-mono leading-relaxed">
                "{doctorNote || 'Patient is medically fit for discharge.'}"
              </p>
            </div>
          ) : (
            <div className="bg-warning/10 border border-warning/30 rounded-2xl p-3.5 space-y-1 text-xs text-base-content">
              <div className="flex items-center gap-2 font-bold text-warning">
                <FaExclamationTriangle className="w-4 h-4 shrink-0" />
                <span>Doctor Discharge Clearance Required</span>
              </div>
              <p className="text-base-content/70 text-[11px] pl-6">
                Discharge is blocked until a doctor records clearance in the ward round.
              </p>
            </div>
          )}

          {/* Balance check */}
          <div className={`p-3 rounded-xl border text-xs space-y-2 ${isSettled || isApproved ? 'bg-success/10 border-success/30' : 'bg-error/10 border-error/30'}`}>
            {financeLoading ? (
              <span className="text-base-content/70">Checking the patient's bills…</span>
            ) : !finance ? (
              <span className="text-base-content/70">Could not check the bills. Discharge will still be checked by the server.</span>
            ) : isSettled ? (
              <div className="flex items-center gap-2 font-bold text-success">
                <FaCheckCircle className="w-4 h-4 shrink-0" /> All admission items are billed and paid.
              </div>
            ) : (
              <>
                {isApproved ? (
                  <div className="flex items-center gap-2 font-bold text-success">
                    <FaCheckCircle className="w-4 h-4 shrink-0" /> Approved to discharge with a balance
                  </div>
                ) : (
                  <div className="flex items-center gap-2 font-bold text-error">
                    <FaExclamationTriangle className="w-4 h-4 shrink-0" /> Outstanding balance — {canOverride ? 'reason needed' : 'payment or approval needed'}
                  </div>
                )}
                {finance.unbilledTotal > 0 && (
                  <p>₦{Number(finance.unbilledTotal).toLocaleString()} of ward items ({finance.unbilledItems.length}) not billed yet — the cashier must generate the treatment bill.</p>
                )}
                {finance.unpaidTotal > 0 && (
                  <p>₦{Number(finance.unpaidTotal).toLocaleString()} unpaid on {finance.unpaidBills.length} bill(s).</p>
                )}
                {isApproved ? (
                  <p className="text-base-content/70">
                    By {approval?.decidedByName || 'management'}
                    {approval?.decidedAt ? ` · ${formatNigeriaDateTimeShort(approval.decidedAt)}` : ''}
                    {approval?.decisionNote ? ` · ${approval.decisionNote}` : ''}. The balance is still owed.
                  </p>
                ) : canOverride ? (
                  <textarea
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Override reason (e.g. family to pay balance by Friday, approved by MD)"
                    rows={2}
                    className="textarea textarea-bordered w-full text-xs"
                  />
                ) : (
                  <>
                    {approval?.status === 'declined' && (
                      <p className="font-semibold text-error">
                        Request declined by {approval.decidedByName || 'management'}: {approval.decisionNote}
                      </p>
                    )}
                    {!finance.canRequestDischargeApproval ? (
                      <p className="font-semibold text-base-content">
                        Waiting for approval from the Super Admin or Medical Director
                        {approval?.requestedAt ? ` · sent ${formatNigeriaDateTimeShort(approval.requestedAt)}` : ''}
                      </p>
                    ) : isDoctorCleared ? (
                      <>
                        <p className="text-base-content/70">
                          {['pending', 'approved'].includes(approval?.status)
                            ? 'The balance has gone up since the last request. Send a new one.'
                            : 'Send the relative to the cashier, or ask the Super Admin or Medical Director to approve discharge with this balance.'}
                        </p>
                        <textarea
                          aria-label="Reason for discharge with a balance"
                          value={requestReason}
                          onChange={(e) => setRequestReason(e.target.value)}
                          placeholder="Why should the patient leave before paying in full?"
                          rows={2}
                          maxLength={500}
                          className="textarea textarea-bordered w-full text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleRequestApproval}
                          disabled={requesting || !requestReason.trim()}
                          className="btn btn-xs btn-primary mb-0 mr-2"
                        >
                          {requesting && <span className="loading loading-spinner loading-xs" />}
                          Request approval
                        </button>
                      </>
                    ) : (
                      <p className="text-base-content/70">Approval can be requested once a doctor clears the patient.</p>
                    )}
                  </>
                )}
              </>
            )}
            {onOpenBillingModal && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenBillingModal()
                }}
                className="btn btn-xs btn-outline btn-primary gap-1"
              >
                <FaFileInvoiceDollar className="w-3 h-3" /> Preview Bill
              </button>
            )}
          </div>

          {/* Nurse Discharge Notes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-base-content/70">
              Nurse Discharge Notes / Handover Condition
            </label>
            <textarea
              value={dischargeNotes}
              onChange={(e) => setDischargeNotes(e.target.value)}
              placeholder="e.g. Vitals stable, peripheral cannula removed, take-home medications explained to patient and relative, discharge summary handed over, patient ambulating comfortably."
              rows={4}
              className="textarea textarea-bordered w-full rounded-2xl text-xs leading-relaxed"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-base-200">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn btn-sm btn-ghost rounded-xl text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || financeLoading || blockedByMoney}
              className="btn btn-sm btn-warning text-warning-content rounded-xl font-bold gap-2 shadow-xs"
            >
              {submitting ? (
                <>
                  <span className="loading loading-spinner loading-xs"></span>
                  Discharging...
                </>
              ) : (
                <>
                  <FaSignOutAlt className="w-3.5 h-3.5" />
                  Confirm & Discharge Patient
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default DischargePatientModal


import React, { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { FaTimes } from 'react-icons/fa'
import { getAdmissions, transferAdmissionWard } from '@/services/api/admissionApi'
import { getAllWards } from '@/services/api/wardAPI'
import { getWardBedInfo, normalizeBed } from '@/utils/wardBeds'

const wardKey = (ward) => String(ward?.id || ward?._id || '')
const unwrap = (value, key) => {
  const raw = value?.data ?? value ?? []
  if (Array.isArray(raw)) return raw
  if (Array.isArray(raw?.[key])) return raw[key]
  if (Array.isArray(raw?.data)) return raw.data
  return []
}

// Move a patient who is already on the ward to another ward or bed.
const TransferWardModal = ({ isOpen, onClose, admission, patientName, onTransferred }) => {
  const [wards, setWards] = useState([])
  const [admissions, setAdmissions] = useState([])
  const [loading, setLoading] = useState(false)
  const [wardId, setWardId] = useState('')
  const [bed, setBed] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  const admissionId = String(admission?._id || admission?.id || '')

  useEffect(() => {
    if (!isOpen) return undefined
    let active = true
    setLoading(true)
    setWardId(String(admission?.wardId || ''))
    setBed('')
    setReason('')
    Promise.allSettled([getAllWards(), getAdmissions({ status: 'active', limit: 500 })])
      .then(([wardsRes, admissionsRes]) => {
        if (!active) return
        const wardList = wardsRes.status === 'fulfilled' ? unwrap(wardsRes.value, 'wards') : []
        setWards(wardList.filter((ward) => !ward.status || ward.status === 'active'))
        setAdmissions(admissionsRes.status === 'fulfilled' ? unwrap(admissionsRes.value, 'admissions') : [])
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [isOpen, admission?.wardId])

  const selectedWard = wards.find((ward) => wardKey(ward) === wardId)
  const bedInfo = useMemo(
    () => getWardBedInfo(selectedWard, admissions, admissionId),
    [selectedWard, admissions, admissionId]
  )
  const currentBed = normalizeBed(admission?.bedNumber)
  const isCurrentWard = wardId && wardId === String(admission?.wardId || '')

  if (!isOpen) return null

  const submit = async () => {
    if (!wardId || !bed) {
      toast.error('Choose the new ward and bed')
      return
    }
    if (!reason.trim()) {
      toast.error('Write the reason for the transfer')
      return
    }
    setSaving(true)
    try {
      await transferAdmissionWard(admissionId, { wardId, bedNumber: bed, reason: reason.trim() })
      toast.success(`${patientName || 'Patient'} moved to ${selectedWard?.name || 'the new ward'}, ${bed}`)
      onTransferred?.()
      onClose()
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Could not transfer the patient')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/50"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <div className="mx-4 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-base-200 bg-base-100 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-base-200 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">Transfer {patientName || 'patient'}</h2>
            <p className="text-sm text-base-content/60">
              Now in {admission?.ward || 'the ward'}{admission?.bedNumber ? `, Bed ${String(admission.bedNumber).replace(/^bed\s*/i, '')}` : ''}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-circle btn-sm" onClick={onClose} aria-label="Close">
            <FaTimes />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="flex justify-center py-10">
              <span className="loading loading-spinner loading-md" />
            </div>
          ) : (
            <>
              <div>
                <p className="mb-2 text-sm font-semibold">New ward</p>
                <div className="flex flex-wrap gap-2">
                  {wards.map((ward) => {
                    const info = getWardBedInfo(ward, admissions, admissionId)
                    const key = wardKey(ward)
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`btn btn-sm ${wardId === key ? 'btn-primary' : 'btn-outline border-base-300'}`}
                        onClick={() => {
                          setWardId(key)
                          setBed('')
                        }}
                      >
                        {ward.name}
                        <span className="text-xs font-normal opacity-70">
                          {info.capacity ? `${info.availableBeds.length} free` : ''}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {selectedWard && (
                <div>
                  <p className="mb-2 text-sm font-semibold">New bed</p>
                  {bedInfo.capacity === 0 ? (
                    <input
                      type="text"
                      className="input input-bordered input-sm w-full sm:w-60"
                      placeholder="Type the bed name"
                      value={bed}
                      onChange={(event) => setBed(event.target.value)}
                    />
                  ) : (
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {bedInfo.beds.map((item) => {
                        const isHere = isCurrentWard && normalizeBed(item.label) === currentBed
                        const taken = Boolean(item.occupiedBy)
                        return (
                          <button
                            key={item.label}
                            type="button"
                            disabled={taken || isHere}
                            title={taken ? item.occupiedBy : isHere ? 'Current bed' : ''}
                            className={`btn btn-sm ${bed === item.label ? 'btn-primary' : 'btn-outline border-base-300'}`}
                            onClick={() => setBed(item.label)}
                          >
                            {item.label.replace('Bed ', '')}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {bedInfo.isFull && <p className="mt-2 text-sm text-error">This ward is full.</p>}
                </div>
              )}

              <div>
                <label htmlFor="transfer-reason" className="mb-2 block text-sm font-semibold">Reason</label>
                <textarea
                  id="transfer-reason"
                  className="textarea textarea-bordered w-full"
                  rows={3}
                  maxLength={300}
                  placeholder="Why is the patient moving?"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-base-200 px-4 py-3 sm:px-6">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={submit}
            disabled={saving || loading || !wardId || !bed || !reason.trim()}
          >
            {saving && <span className="loading loading-spinner loading-xs" />}
            Transfer
          </button>
        </div>
      </div>
    </div>
  )
}

export default TransferWardModal

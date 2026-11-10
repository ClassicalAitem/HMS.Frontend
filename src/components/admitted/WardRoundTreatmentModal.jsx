import React, { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { administerMedication, getMedicationAdministrations } from '@/services/api/nurseAPI'
import { getMedicationDispenseSlots } from '@/services/api/dispensesAPI'
import { getBillingsByAdmissionId } from '@/services/api/billingAPI'
import PaymentHmoStatusBadge from '@/components/common/PaymentHmoStatusBadge'

const TIME_SLOTS = ['Morning', 'Midday', 'Afternoon', 'Evening', 'Night']

const getId = (value) => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (value.$oid) return String(value.$oid)
  if (value._id) return getId(value._id)
  if (value.id) return getId(value.id)
  return ''
}

const getFrequencyCount = (frequency) => {
  const normalized = String(frequency || '').toLowerCase()
  if (normalized === 'stat') return 1
  if (normalized === 'dly' || normalized === 'mane' || normalized === 'nocte') return 1
  if (normalized === 'b.d' || normalized === 'bd') return 2
  if (normalized === 'tds') return 3
  if (normalized === 'qds') return 4
  const number = Number.parseInt(normalized.match(/\d+/)?.[0] || '', 10)
  return Number.isFinite(number) ? Math.min(number, TIME_SLOTS.length) : TIME_SLOTS.length
}

const getDurationDays = (duration) => {
  const value = String(duration || '')
  const amount = Number.parseFloat(value)
  if (!Number.isFinite(amount) || amount <= 0) return 3
  if (value.includes('/52')) return Math.max(1, Math.round(amount * 7))
  if (value.includes('/12')) return Math.max(1, Math.round(amount * 30))
  if (value.toLowerCase().includes('yr')) return Math.max(1, Math.round(amount * 365))
  return Math.max(1, Math.round(amount))
}

const getDose = (medication) => {
  const dose = medication.dosageAmount || medication.dosage || medication.dose
  const parsed = Number.parseFloat(String(dose || ''))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

const WardRoundTreatmentModal = ({ isOpen, onClose, admissionId, prescriptions = [], readOnly = false, onCompleted }) => {
  const [days, setDays] = useState(3)
  const [checked, setChecked] = useState({})
  const [administrationTimes, setAdministrationTimes] = useState({})
  const [dispensedSlots, setDispensedSlots] = useState({})
  const [savingKeys, setSavingKeys] = useState(() => new Set())
  const [notes, setNotes] = useState('')
  const [generatingBill, setGeneratingBill] = useState(false)
  const [billings, setBillings] = useState([])

  const medications = useMemo(
    () => prescriptions.flatMap((prescription, prescriptionIndex) =>
      (prescription.medications || []).map((medication, medicationIndex) => {
        const prescriptionId = getId(prescription)
        const medicationId = getId(medication)
        const fallbackId = String(medicationIndex)

        return {
        prescriptionId,
        medicationId,
        medicationIndex,
        medication,
        key: `${prescriptionId || `prescription-${prescriptionIndex}`}-${medicationId || fallbackId}`,
        }
      })
    ),
    [prescriptions]
  )

  useEffect(() => {
    if (!isOpen) return
    const durationDays = medications.reduce(
      (longest, item) => Math.max(longest, getDurationDays(item.medication.duration)),
      1
    )
    setDays(durationDays)
    setChecked({})
    setNotes('')
    if (!admissionId) return

    Promise.all([
      getMedicationAdministrations(admissionId),
      getMedicationDispenseSlots(admissionId),
      getBillingsByAdmissionId(admissionId).catch(() => []),
    ])
      .then(([adminRecords, dispenseRecords, billsRes]) => {
        const rawBills = billsRes?.data?.data ?? billsRes?.data ?? billsRes ?? []
        setBillings(Array.isArray(rawBills) ? rawBills : [])
        const nextChecked = {}
        const nextTimes = {}
        ;(Array.isArray(adminRecords) ? adminRecords : []).forEach((record) => {
          const noteMatch = String(record.notes || '').match(/Administered ([^,]+), day (\d+)/i)
          const medicationKey = `${record.prescriptionId}-${record.medicationId}`
          if (!noteMatch) return
          const key = `${medicationKey}-${noteMatch[2]}-${noteMatch[1]}`
          nextChecked[key] = true
          nextTimes[key] = record.administeredAt
        })
        setChecked(nextChecked)
        setAdministrationTimes(nextTimes)

        const nextDispensed = {}
        ;(Array.isArray(dispenseRecords) ? dispenseRecords : []).forEach((record) => {
          const noteMatch = String(record.notes || '').match(/Dispensed ([^,]+), day (\d+)/i)
          const medicationKey = `${record.prescriptionId}-${record.medicationId}`
          if (!noteMatch) return
          const key = `${medicationKey}-${noteMatch[2]}-${noteMatch[1]}`
          nextDispensed[key] = true
        })
        setDispensedSlots(nextDispensed)
      })
      .catch((error) => console.error('WardRoundTreatmentModal: failed to load logs', error))
  }, [isOpen, medications, admissionId])

  const countCheckedForDay = (item, day, frequencyCount) =>
    TIME_SLOTS.slice(0, frequencyCount).filter((slot) => checked[`${item.key}-${day}-${slot}`]).length

  const handleBoxClick = async (item, day, slotIndex, slot) => {
    if (readOnly) return

    const frequencyCount = getFrequencyCount(item.medication.frequency)
    const key = `${item.key}-${day}-${slot}`

    if (slotIndex >= frequencyCount) return // not part of this medication's frequency
    if (checked[key] || savingKeys.has(key)) return // already logged, or in flight
    if (countCheckedForDay(item, day, frequencyCount) >= frequencyCount) return // day's dose quota met
    if (!dispensedSlots[key]) {
      return toast.error('Cannot administer: Pharmacist has not dispensed this dose yet.')
    }

    if (!item.prescriptionId || (!item.medicationId && item.medicationIndex === undefined)) {
      return toast.error('This medication cannot be identified')
    }
    if (!admissionId) return toast.error('No admission found for this patient')

    setSavingKeys((prev) => new Set(prev).add(key))
    try {
      await administerMedication(admissionId, {
        prescriptionId: item.prescriptionId,
        ...(item.medicationId ? { medicationId: item.medicationId } : { medicationIndex: item.medicationIndex }),
        doseGiven: getDose(item.medication),
        notes: `Administered ${slot}, day ${day}${notes.trim() ? ` - ${notes.trim()}` : ''}`,
        administeredAt: new Date().toISOString(),
      })
      setChecked((current) => ({ ...current, [key]: true }))
      setAdministrationTimes((current) => ({ ...current, [key]: new Date().toISOString() }))
      toast.success(`${item.medication.drugName} logged — ${slot}, day ${day}`)
      onCompleted && onCompleted()
    } catch (error) {
      console.error('WardRoundTreatmentModal: administration error', error)
      toast.error(error?.response?.data?.error || error?.message || 'Failed to log dose')
    } finally {
      setSavingKeys((prev) => {
        const next = new Set(prev)
        next.delete(key)
        return next
      })
    }
  }

  const handleGenerateBill = async () => {
    toast.error('Billing is now generated by the Pharmacist upon dispensing.')
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
      <div className="w-full max-w-5xl max-h-[92vh] overflow-hidden bg-base-100 rounded-2xl shadow-2xl border border-base-200 flex flex-col">
        <div className="flex items-center justify-between gap-4 p-5 border-b border-base-200">
          <div>
            <h3 className="text-lg font-bold text-base-content">Treatment Chart</h3>
            <p className="text-xs text-base-content/60">
              {readOnly
                ? 'Viewing logged doses.'
                : 'Tick a box to log that dose now. Each tick saves instantly — boxes beyond the prescribed frequency are locked. You can only log doses that have been dispensed by the Pharmacist.'}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>

        <div className="flex-1 overflow-auto p-5 space-y-4">
          <div className="flex items-center gap-2">
            <label htmlFor="treatment-days" className="text-sm font-semibold">Number of days</label>
            <input
              id="treatment-days"
              type="number"
              min="1"
              max="90"
              value={days}
              disabled={readOnly}
              onChange={(event) => setDays(Math.min(90, Math.max(1, Number(event.target.value) || 1)))}
              className="input input-bordered input-sm w-20"
            />
          </div>

          <div className="overflow-x-auto border border-base-200 rounded-xl">
            <table className="table table-sm min-w-max">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-base-200 min-w-48">Medication</th>
                  {Array.from({ length: days }, (_, index) => (
                    <th key={index} colSpan={TIME_SLOTS.length} className="text-center bg-base-200">Day {index + 1}</th>
                  ))}
                </tr>
                <tr>
                  <th className="sticky left-0 z-10 bg-base-100">Frequency</th>
                  {Array.from({ length: days }, (_, day) => TIME_SLOTS.map((slot) => (
                    <th key={`${day}-${slot}`} className="text-center text-[10px] font-normal">{slot.slice(0, 1)}</th>
                  )))}
                </tr>
              </thead>
              <tbody>
                {medications.map((item) => {
                  const frequencyCount = getFrequencyCount(item.medication.frequency)
                  
                  // Compute payment & HMO status for medication
                  let hmoStatus = item.medication.hmoStatus || null
                  let paymentStatus = item.medication.paymentStatus || null
                  let isPaid = Boolean(item.medication.isPaid)

                  for (const bill of billings) {
                    const match = (bill.itemDetails || []).find((bItem) => {
                      if (bItem.prescriptionId && bItem.prescriptionId === item.prescriptionId) {
                        return !bItem.description || String(bItem.description).toLowerCase().includes(String(item.medication.drugName).toLowerCase())
                      }
                      return String(bItem.description || '').toLowerCase().includes(String(item.medication.drugName).toLowerCase())
                    })
                    if (match) {
                      if (match.hmoStatus) hmoStatus = match.hmoStatus
                      if (match.paymentStatus) paymentStatus = match.paymentStatus
                      if (match.hmoStatus === 'approved' || match.paymentStatus === 'paid' || match.isCleared || bill.isCleared) {
                        isPaid = true
                      }
                      break
                    }
                  }

                  return (
                    <tr key={item.key}>
                      <td className="sticky left-0 z-10 bg-base-100">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <div className="font-semibold text-xs">{item.medication.drugName}</div>
                          <span className="badge badge-outline badge-xs capitalize">
                            {item.medication.medicationType || item.medication.type || 'Medication'}
                          </span>
                        </div>
                        <div className="mt-1">
                          <PaymentHmoStatusBadge
                            size="xs"
                            hmoStatus={hmoStatus}
                            paymentStatus={paymentStatus}
                            isPaid={isPaid}
                          />
                        </div>
                        <div className="text-[10px] text-base-content/60 mt-1">
                          {item.medication.frequency || 'As prescribed'} ({frequencyCount}/day) · {item.medication.dosage || item.medication.dose || '1 dose'}
                        </div>
                      </td>
                      {Array.from({ length: days }, (_, dayIndex) => TIME_SLOTS.map((slot, slotIndex) => {
                        const day = dayIndex + 1
                        const key = `${item.key}-${day}-${slot}`
                        const eligible = slotIndex < frequencyCount
                        const canAdminister = dispensedSlots[key]
                        const isChecked = Boolean(checked[key])
                        const isSaving = savingKeys.has(key)
                        const dayQuotaMet = countCheckedForDay(item, day, frequencyCount) >= frequencyCount
                        const disabled = readOnly || !eligible || isChecked || isSaving || (dayQuotaMet && !isChecked) || !canAdminister

                        return (
                          <td key={key} className="text-center px-2">
                            {eligible ? (
                              <div className="flex flex-col items-center">
                                <div 
                                  className="tooltip tooltip-primary" 
                                  data-tip={isChecked ? `Logged at ${new Date(administrationTimes[key]).toLocaleTimeString()}` : !canAdminister ? "Awaiting pharmacist dispense" : `Click to log ${slot} dose`}
                                >
                                  <input
                                    type="checkbox"
                                    className={`checkbox checkbox-primary checkbox-sm ${!canAdminister ? 'opacity-30 cursor-not-allowed' : ''}`}
                                    checked={isChecked}
                                    disabled={disabled}
                                    onChange={() => handleBoxClick(item, day, slotIndex, slot)}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="text-base-content/20">-</span>
                            )}
                          </td>
                        )
                      }))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {!readOnly && (
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="textarea textarea-bordered w-full"
              placeholder="General administration notes (optional — applied to the next dose you log)"
              rows={2}
            />
          )}

          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              {readOnly ? 'Done' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default WardRoundTreatmentModal
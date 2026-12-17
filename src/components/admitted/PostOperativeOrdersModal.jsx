import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { FaPlus, FaPills, FaTrash, FaTimes } from 'react-icons/fa'
import { createPrescription } from '@/services/api/prescriptionsAPI'
import { getInventories } from '@/services/api/inventoryAPI'

const createEmptyMedication = (id) => ({
  id,
  medicationType: 'tablet',
  drugName: '',
  inventoryId: '',
  form: '',
  dosageAmount: '',
  dosageUnit: 'tablet',
  frequency: 'b.d',
  duration: '',
  instructions: '',
})

const ORAL_FREQUENCIES = [
  ['STAT', 'STAT (Once)'],
  ['dly', 'Daily'],
  ['b.d', 'b.d (2x daily)'],
  ['tds', 'tds (3x daily)'],
  ['qds', 'qds (4x daily)'],
  ['mane', 'Mane (Morning)'],
  ['nocte', 'Nocte (Night)'],
  ['prn', 'PRN (As needed)'],
  ['alt die', 'Alt Die'],
]

const INJECTION_FREQUENCIES = [
  ['STAT', 'STAT (Once)'],
  ['dly', 'Daily'],
  ['hly', 'Hourly'],
  ['4hly', 'Every 4 hours'],
  ['6hly', 'Every 6 hours'],
  ['8hly', 'Every 8 hours'],
  ['12hly', 'Every 12 hours'],
  ['24hly', 'Every 24 hours'],
  ['mane', 'Mane (Morning)'],
  ['nocte', 'Nocte (Night)'],
  ['prn', 'PRN (As needed)'],
]

const getFrequencyOptions = (medicationType) => {
  if (medicationType === 'subcutaneous') {
    return [...new Map([...INJECTION_FREQUENCIES, ...ORAL_FREQUENCIES]).entries()]
  }
  return ['injection', 'infusion'].includes(medicationType)
    ? INJECTION_FREQUENCIES
    : ORAL_FREQUENCIES
}

const normalizeDuration = (value) => {
  const duration = value.trim().toLowerCase()
  const codedDuration = duration.match(/^(\d+)\/(7|52|12)$/)
  if (codedDuration && Number(codedDuration[1]) > 0) return duration
  const codedYears = duration.match(/^(\d+)yr$/)
  if (codedYears && Number(codedYears[1]) > 0) return duration

  const humanDuration = duration.match(/^(\d+)\s*(day|days|week|weeks|month|months|year|years)$/)
  if (!humanDuration || Number(humanDuration[1]) < 1) return null

  const [, amount, unit] = humanDuration
  if (unit.startsWith('day')) return `${amount}/7`
  if (unit.startsWith('week')) return `${amount}/52`
  if (unit.startsWith('month')) return `${amount}/12`
  return `${amount}yr`
}

const matchesMedicationType = (drug, medicationType) => {
  const form = (drug.form || '').toLowerCase()
  if (!form) return false
  if (medicationType === 'tablet') {
    return ['tablet', 'caplet', 'capsule', 'suppository', 'implant', 'powder', 'granules', 'enema']
      .some((value) => form.includes(value))
  }
  if (medicationType === 'sublingual') return ['sublingual', 'buccal', 'lozenge', 'tablet'].some((value) => form.includes(value))
  if (medicationType === 'rectal') return ['rectal', 'suppository', 'enema', 'pessary'].some((value) => form.includes(value))
  if (medicationType === 'syrup') {
    return form.includes('syrup') || form.includes('suspension') ||
      (form.includes('solution') && !form.includes('topical') && !form.includes('nebulizer')) ||
      form.includes('oral gel')
  }
  if (medicationType === 'cream') {
    return ['cream', 'ointment', 'gel', 'lotion', 'shampoo', 'lacquer', 'preparation']
      .some((value) => form.includes(value))
  }
  if (medicationType === 'gutt') {
    return ['drop', 'spray', 'inhaler', 'inhalation', 'nebulizer', 'gutt', 'mouthwash', 'gas']
      .some((value) => form.includes(value))
  }
  if (medicationType === 'injection') return form.includes('injection')
  if (medicationType === 'subcutaneous') {
    return form.includes('subcutaneous') || form.includes(' sc') ||
      form.includes('injection') || form.includes('vial') || form.includes('ampoule')
  }
  if (medicationType === 'infusion') return form.includes('infusion')
  return false
}

const PostOperativeOrdersModal = ({
  isOpen,
  onClose,
  admissionId,
  patientId,
  dependantId,
  onCreated,
}) => {
  const [medications, setMedications] = useState([createEmptyMedication(0)])
  const [nextMedicationId, setNextMedicationId] = useState(1)
  const [inventories, setInventories] = useState([])
  const [openSearchId, setOpenSearchId] = useState(null)
  const [loading, setLoading] = useState(false)
  const searchRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    getInventories()
      .then((response) => {
        const records = response?.data?.data ?? response?.data ?? response
        setInventories(Array.isArray(records) ? records : [])
      })
      .catch((error) => {
        console.error('PostOperativeOrdersModal: inventory load error', error)
        toast.error(error?.response?.data?.message || 'Failed to load medication inventory')
      })
  }, [isOpen])

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setOpenSearchId(null)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  useEffect(() => {
    if (isOpen) return
    setMedications([createEmptyMedication(0)])
    setNextMedicationId(1)
    setOpenSearchId(null)
  }, [isOpen])

  const updateMedication = (id, changes) => {
    setMedications((current) =>
      current.map((medication) =>
        medication.id === id ? { ...medication, ...changes } : medication
      )
    )
  }

  const addMedication = () => {
    setMedications((current) => [...current, createEmptyMedication(nextMedicationId)])
    setNextMedicationId((current) => current + 1)
  }

  const removeMedication = (id) => {
    setMedications((current) => current.filter((medication) => medication.id !== id))
    if (openSearchId === id) setOpenSearchId(null)
  }

  const selectInventoryItem = (medicationId, item) => {
    updateMedication(medicationId, {
      drugName: item.name || '',
      inventoryId: String(item._id || item.id),
      form: item.form || '',
    })
    setOpenSearchId(null)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!admissionId) return toast.error('Admission is required to place post-operative orders')

    const invalidMedication = medications.find((medication) =>
      !medication.drugName.trim() ||
      !medication.dosageAmount ||
      Number(medication.dosageAmount) <= 0 ||
      !medication.dosageUnit.trim()
    )
    if (invalidMedication) {
      return toast.error('Complete the medication name, dose amount, and dose unit for every order')
    }

    if (medications.some((medication) => medication.duration.trim() && !normalizeDuration(medication.duration))) {
      return toast.error('Use a duration such as 4 days, 2 weeks, or 1 month')
    }

    setLoading(true)
    try {
      const payload = {
        admissionId,
        patientId,
        postOperative: true,
        ...(dependantId ? { dependantId } : {}),
        medications: medications.map((medication) => ({
          medicationType: medication.medicationType,
          drugName: medication.drugName.trim(),
          ...(medication.form ? { form: medication.form } : {}),
          ...(medication.inventoryId ? { inventoryId: medication.inventoryId } : {}),
          dosage: `${medication.dosageAmount} ${medication.dosageUnit.trim()}`,
          dosageAmount: Number(medication.dosageAmount),
          dosageUnit: medication.dosageUnit.trim(),
          frequency: medication.frequency,
          ...(normalizeDuration(medication.duration)
            ? { duration: normalizeDuration(medication.duration) }
            : {}),
          ...(medication.instructions.trim()
            ? { instructions: medication.instructions.trim() }
            : {}),
          availability: medication.inventoryId ? 'available' : 'unavailable',
        })),
        status: 'pending',
      }
      await createPrescription(payload, admissionId, 'admission')
      toast.success(`${medications.length} post-operative order${medications.length === 1 ? '' : 's'} created`)
      onCreated?.()
      onClose()
    } catch (error) {
      console.error('PostOperativeOrdersModal: create error', error)
      toast.error(error?.response?.data?.message || error?.message || 'Failed to create post-operative orders')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  const inputClass = 'input input-bordered w-full bg-base-100 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20'
  const selectClass = 'select select-bordered w-full bg-base-100 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-base-200 bg-base-100 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FaPills className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-base-content sm:text-xl">Post-operative Orders</h2>
              <p className="text-xs text-base-content/60">Add medications and infusions, then submit them together.</p>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm btn-circle" onClick={onClose} aria-label="Close">
            <FaTimes />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="space-y-4">
            {medications.map((medication, index) => {
              const filteredInventory = inventories
                .filter((item) => matchesMedicationType(item, medication.medicationType))
                .filter((item) => {
                  const search = medication.drugName.trim().toLowerCase()
                  const text = [item.name, item.strength, item.form].filter(Boolean).join(' ').toLowerCase()
                  return !search || text.includes(search)
                })
                .slice(0, 25)

              return (
                <section key={medication.id} className="rounded-2xl border border-base-300 bg-base-200/30 p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-content">
                        {index + 1}
                      </span>
                      <h3 className="font-semibold">Medication / infusion</h3>
                    </div>
                    {medications.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs gap-1 text-error"
                        onClick={() => removeMedication(medication.id)}
                      >
                        <FaTrash /> Remove
                      </button>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div
                      className="relative sm:col-span-2 lg:col-span-3"
                      ref={openSearchId === medication.id ? searchRef : null}
                    >
                      <label className="mb-1.5 block text-sm font-medium">Medication name *</label>
                      <input
                        value={medication.drugName}
                        onFocus={() => setOpenSearchId(medication.id)}
                        onChange={(event) => {
                          updateMedication(medication.id, {
                            drugName: event.target.value,
                            inventoryId: '',
                            form: '',
                          })
                          setOpenSearchId(medication.id)
                        }}
                        className={inputClass}
                        placeholder="Search inventory or enter a medication name"
                        autoComplete="off"
                        required
                      />
                      {openSearchId === medication.id && (
                        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-base-300 bg-base-100 py-1 shadow-xl">
                          {filteredInventory.map((item) => (
                            <li key={item._id || item.id}>
                              <button
                                type="button"
                                className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-base-200"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => selectInventoryItem(medication.id, item)}
                              >
                                <span>
                                  <span className="font-medium">{item.name}</span>
                                  {(item.strength || item.form) && (
                                    <span className="ml-2 text-xs text-base-content/60">
                                      {[item.strength, item.form].filter(Boolean).join(' · ')}
                                    </span>
                                  )}
                                </span>
                                <span className="badge badge-ghost badge-sm">In stock</span>
                              </button>
                            </li>
                          ))}
                          {!filteredInventory.length && medication.drugName.trim() && (
                            <li className="border-t border-base-200">
                              <button
                                type="button"
                                className="w-full px-3 py-2.5 text-left text-sm hover:bg-base-200"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => setOpenSearchId(null)}
                              >
                                <span className="font-medium text-primary">Use “{medication.drugName}”</span>
                                <span className="ml-2 text-xs text-base-content/60">Not in inventory</span>
                              </button>
                            </li>
                          )}
                          {!filteredInventory.length && !medication.drugName.trim() && (
                            <li className="px-3 py-2 text-sm text-base-content/60">No matching medication in inventory</li>
                          )}
                        </ul>
                      )}
                    </div>

                    <label>
                      <span className="mb-1.5 block text-sm font-medium">Type *</span>
                      <select
                        className={selectClass}
                        value={medication.medicationType}
                        onChange={(event) => {
                          const type = event.target.value
                            const unit = ['syrup', 'gutt', 'injection', 'subcutaneous', 'infusion'].includes(type)
                            ? 'ml'
                            : type === 'rectal'
                              ? 'suppository'
                              : 'tablet'
                            const frequencies = getFrequencyOptions(type)
                            const frequency = frequencies.some(([value]) => value === medication.frequency)
                              ? medication.frequency
                              : frequencies[0][0]
                          updateMedication(medication.id, {
                            medicationType: type,
                            dosageUnit: unit,
                              frequency,
                            drugName: '',
                            inventoryId: '',
                          })
                          setOpenSearchId(medication.id)
                        }}
                      >
                        <option value="tablet">Tablet / capsule</option>
                        <option value="syrup">Syrup</option>
                        <option value="sublingual">Sublingual</option>
                        <option value="rectal">Rectal form</option>
                        <option value="subcutaneous">Subcutaneous</option>
                        <option value="injection">Injection</option>
                        <option value="cream">Cream</option>
                        <option value="gutt">Gutt</option>
                        <option value="infusion">Infusion</option>
                      </select>
                    </label>

                    <label>
                      <span className="mb-1.5 block text-sm font-medium">Dose amount *</span>
                      <input
                        type="number"
                        min="0.1"
                        step="any"
                        value={medication.dosageAmount}
                        onChange={(event) => updateMedication(medication.id, { dosageAmount: event.target.value })}
                        className={inputClass}
                        placeholder="e.g. 500"
                        required
                      />
                    </label>

                    <label>
                      <span className="mb-1.5 block text-sm font-medium">Dose unit *</span>
                      <input
                        value={medication.dosageUnit}
                        onChange={(event) => updateMedication(medication.id, { dosageUnit: event.target.value })}
                        className={inputClass}
                        placeholder="mg, tablet, ml"
                        required
                      />
                    </label>

                    <label>
                      <span className="mb-1.5 block text-sm font-medium">Frequency *</span>
                      <select
                        className={selectClass}
                        value={medication.frequency}
                        onChange={(event) => updateMedication(medication.id, { frequency: event.target.value })}
                      >
                        {getFrequencyOptions(medication.medicationType).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                    </label>

                    <label>
                      <span className="mb-1.5 block text-sm font-medium">Duration (optional)</span>
                      <input
                        value={medication.duration}
                        onChange={(event) => updateMedication(medication.id, { duration: event.target.value })}
                        className={inputClass}
                        placeholder="e.g. 4 days, 2 weeks"
                      />
                    </label>

                    <label className="sm:col-span-2 lg:col-span-3">
                      <span className="mb-1.5 block text-sm font-medium">Instructions (optional)</span>
                      <input
                        value={medication.instructions}
                        onChange={(event) => updateMedication(medication.id, { instructions: event.target.value })}
                        className={inputClass}
                        placeholder="e.g. Administer after meals"
                      />
                    </label>
                  </div>
                </section>
              )
            })}
          </div>

          <button
            type="button"
            className="btn btn-outline btn-primary mt-4 gap-2"
            onClick={addMedication}
          >
            <FaPlus /> Add another medication or infusion
          </button>

          <div className="mt-6 flex flex-col-reverse gap-2 border-t border-base-200 pt-4 sm:flex-row sm:justify-end">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Submitting orders...' : `Submit ${medications.length} order${medications.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default PostOperativeOrdersModal

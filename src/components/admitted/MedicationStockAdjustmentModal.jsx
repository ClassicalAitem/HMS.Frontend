import { useState } from 'react'
import { FaPlus, FaTimes, FaUndoAlt } from 'react-icons/fa'
import { formatStock, getContainerSize, getContainerVolume, getStockNoun, pluralNoun } from '@/utils/stockLabel'

const REDUCE_REASONS = [
  'Damaged / Broken',
  'Expired stock',
  'Wastage / Spillage',
  'Dispensed without prescription',
  'Stock count / Audit correction',
  'Returned to supplier',
  'Manufacturer recall',
  'Other (Specify)',
]

const MedicationStockAdjustmentModal = ({
  inventoryItem,
  onClose,
  onSubmit,
  isSaving = false,
}) => {
  const [mode, setMode] = useState('restock')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState(REDUCE_REASONS[0])
  const [otherReason, setOtherReason] = useState('')
  const stock = Number(inventoryItem?.stock) || 0
  // Liquids are kept in ml but counted in bottles, bags or vials
  const size = getContainerSize(inventoryItem)
  const volume = getContainerVolume(inventoryItem)
  const unit = `${pluralNoun(getStockNoun(inventoryItem))}${volume ? ` of ${volume}` : ''}`

  const handleSubmit = (event) => {
    event.preventDefault()
    const amount = Number(quantity) * size
    if (!Number.isFinite(amount) || amount <= 0) return
    if (mode === 'reduce' && amount > stock) return

    onSubmit({
      mode,
      quantity: amount,
      reason: reason === 'Other (Specify)' ? otherReason.trim() : reason,
    })
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) onClose()
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-base-content">Update Medication Stock</h3>
            <p className="text-sm text-base-content/60">{inventoryItem?.name}</p>
            {(inventoryItem?.form || inventoryItem?.strength) && (
              <p className="text-xs text-base-content/50">
                {[inventoryItem.form, inventoryItem.strength].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-circle"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close stock adjustment"
          >
            <FaTimes />
          </button>
        </div>

        <div className="rounded-xl bg-base-200/60 p-3 text-sm">
          Current stock: <strong>{formatStock(inventoryItem)}</strong>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-base-200 p-1">
          <button
            type="button"
            onClick={() => setMode('restock')}
            className={`btn btn-sm ${mode === 'restock' ? 'btn-primary' : 'btn-ghost'}`}
          >
            <FaPlus /> Restock
          </button>
          <button
            type="button"
            onClick={() => setMode('reduce')}
            className={`btn btn-sm ${mode === 'reduce' ? 'btn-error text-white' : 'btn-ghost'}`}
          >
            <FaUndoAlt /> Reduce stock
          </button>
        </div>

        <label className="form-control">
          <span className="mb-1 text-sm font-medium">
            Number of {unit} to {mode === 'restock' ? 'add' : 'remove'}
          </span>
          <input
            className="input input-bordered w-full"
            type="number"
            min="1"
            step="1"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            required
          />
        </label>

        {mode === 'reduce' && (
          <div className="space-y-2">
            <label className="form-control">
              <span className="mb-1 text-sm font-medium">Reason for reduction</span>
              <select
                className="select select-bordered w-full"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              >
                {REDUCE_REASONS.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            {reason === 'Other (Specify)' && (
              <input
                className="input input-bordered w-full"
                value={otherReason}
                onChange={(event) => setOtherReason(event.target.value)}
                placeholder="Specify the reason"
                required
              />
            )}
            {Number(quantity) > stock && (
              <p className="text-sm text-error">
                Cannot remove more than the available {stock} {unit}.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-base-200 pt-3">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isSaving}>
            Cancel
          </button>
          <button
            type="submit"
            className={`btn ${mode === 'restock' ? 'btn-primary' : 'btn-error text-white'}`}
            disabled={
              isSaving ||
              Number(quantity) <= 0 ||
              (mode === 'reduce' && Number(quantity) > stock) ||
              (mode === 'reduce' && reason === 'Other (Specify)' && !otherReason.trim())
            }
          >
            {isSaving ? <span className="loading loading-spinner loading-sm" /> : null}
            {mode === 'restock' ? 'Add stock' : 'Reduce stock'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default MedicationStockAdjustmentModal

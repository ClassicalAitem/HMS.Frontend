import { useState } from 'react'
import { getErrorMessage } from '@/utils/errorHandler'
import { formatRole } from './theatreForm'

const REASON_NEEDED = 'Say why the earlier entry is being changed'

/** Under each section: who did it, and a button that saves only that section. */
const SectionSave = ({ team, recorder, changed, onSave, label = 'Save entry' }) => {
  const recorderMemberId = team.find((person) => person.userId === recorder?.person.userId)?._id || ''
  const [doneById, setDoneById] = useState('')
  const [askReason, setAskReason] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!recorder) {
    return <p className="text-xs text-base-content/60">Choose who is recording, at the top of the page, to fill in this section.</p>
  }

  // Someone may have been taken off the team since they were chosen here
  const chosen = team.some((person) => person._id === doneById) ? doneById : recorderMemberId

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await onSave({ doneById: chosen, reason: reason.trim() || undefined })
      setAskReason(false)
      setReason('')
      setDoneById('')
    } catch (err) {
      const message = getErrorMessage(err)
      if (message === REASON_NEEDED) setAskReason(true)
      setError(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3 border-t border-base-200 pt-4">
      <div role="group" aria-label="Done by" className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-base-content/70">Done by</span>
        {team.map((person) => (
          <button
            key={person._id}
            type="button"
            aria-pressed={chosen === person._id}
            className={`btn btn-sm normal-case ${chosen === person._id ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setDoneById(person._id)}
          >
            {person.name}
            <span className="font-normal opacity-80">{formatRole(person.role)}</span>
          </button>
        ))}
      </div>

      {askReason && (
        <label className="block">
          <span className="text-xs font-semibold text-base-content/70">Why is the earlier entry being changed?</span>
          <input
            className="input input-bordered mt-1 w-full"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            placeholder="e.g. Typed the wrong number"
          />
        </label>
      )}
      {error && <p role="alert" className="text-sm text-error">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary btn-sm" disabled={saving || !changed} onClick={save}>
          {saving ? 'Saving...' : label}
        </button>
        <span className={`text-xs ${changed ? 'font-semibold text-warning' : 'text-base-content/60'}`}>
          {changed ? 'Not saved yet' : 'Nothing new to save'}
        </span>
      </div>
    </div>
  )
}

export default SectionSave

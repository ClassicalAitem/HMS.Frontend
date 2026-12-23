import { useState } from 'react'
import { confirmTheatreEntries, getTheatreStaff } from '@/services/api/theatreAPI'
import { PinDialog } from './TheatrePanel'
import { entriesToConfirm } from './theatreForm'

/** Lets people check, with their own PIN, what somebody else typed in their name. Never required. */
const ConfirmEntries = ({ surgery, onConfirmed }) => {
  const [open, setOpen] = useState(null)
  const [opening, setOpening] = useState(false)
  const waiting = entriesToConfirm(surgery?.theatreLog)
  if (!waiting.length && !open) return null

  const start = async (group) => {
    setOpening(true)
    let hasPin = true
    try {
      const staff = await getTheatreStaff()
      hasPin = staff.find((item) => item.userId === group.person.userId)?.hasPin ?? true
    } catch {
      // The PIN box still opens, and shows the problem if there is one
    }
    setOpening(false)
    setOpen({ ...group, hasPin })
  }

  const confirm = async (pin) => {
    const saved = await confirmTheatreEntries(surgery._id, {
      userId: open.person.userId, pin, entryIds: open.entries.map((entry) => entry._id),
    })
    setOpen(null)
    onConfirmed(saved)
  }

  return (
    <div className="space-y-2 rounded-lg border border-base-200 p-3">
      <p className="text-sm">
        <strong>Typed by someone else.</strong> You can confirm these are right. This is optional.
      </p>
      <div className="flex flex-wrap gap-2">
        {waiting.map((group) => (
          <button
            key={group.person.userId}
            type="button"
            className="btn btn-outline btn-sm normal-case"
            disabled={opening}
            onClick={() => start(group)}
          >
            {group.person.name}: confirm {group.entries.length} {group.entries.length === 1 ? 'entry' : 'entries'}
          </button>
        ))}
      </div>

      {open && (
        <PinDialog
          person={open.person}
          title={`${open.person.name}, did you do these?`}
          hasPin={open.hasPin}
          actionLabel="Yes, these are right"
          onPin={confirm}
          onClose={() => setOpen(null)}
        >
          <ul className="max-h-60 space-y-2 overflow-y-auto rounded-lg bg-base-200/50 p-3 text-sm">
            {open.entries.map((entry) => (
              <li key={entry._id} className="whitespace-pre-wrap break-words">
                <span className="block text-xs text-base-content/60">
                  {entry.label}, typed by {entry.typedBy?.name}
                </span>
                {entry.action === 'removed' ? <>Removed: <s>{entry.previousValue}</s></> : entry.value}
              </li>
            ))}
          </ul>
          <p className="text-sm text-base-content/70">If something is wrong, close this and have it corrected first.</p>
        </PinDialog>
      )}
    </div>
  )
}

export default ConfirmEntries

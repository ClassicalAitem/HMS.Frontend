import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { FaTimes, FaUserPlus } from 'react-icons/fa'
import { getTheatreStaff, setTheatrePin } from '@/services/api/theatreAPI'
import { getErrorMessage } from '@/utils/errorHandler'
import { formatRole } from './theatreForm'

const PinInput = ({ label, value, onChange, autoFocus }) => (
  <label className="block">
    <span className="text-sm font-medium">{label}</span>
    <input
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      autoFocus={autoFocus}
      className="input input-bordered mt-1 w-full text-center text-xl tracking-[0.5em]"
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
    />
  </label>
)

export const Dialog = ({ title, onClose, children }) => {
  useEffect(() => {
    const close = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [onClose])

  // Drawn outside the page: a form inside the note's own form would submit the whole page
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-base-100 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold">{title}</h3>
          <button type="button" className="btn btn-ghost btn-sm btn-circle" aria-label="Close" onClick={onClose}>
            <FaTimes />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  )
}

/**
 * Asks one person for their PIN, or lets them choose one. The login password is needed only to
 * replace a PIN, or for a surgeon, whose PIN signs the record.
 * `onPin` gets the PIN; whatever it throws is shown here.
 */
export const PinDialog = ({ person, title, hasPin, actionLabel, onPin, onPinCreated, onClose, children }) => {
  const [creating, setCreating] = useState(!hasPin)
  const [pin, setPin] = useState('')
  const [repeat, setRepeat] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const needsPassword = creating && (hasPin || person.role === 'surgeon')

  const submit = async (event) => {
    event.preventDefault()
    if (creating && pin !== repeat) {
      setError('The two PINs are not the same')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (creating) {
        await setTheatrePin({ userId: person.userId, pin, ...(needsPassword ? { password } : {}) })
        onPinCreated?.(person.userId)
        setCreating(false)
        setPassword('')
        setRepeat('')
      }
      await onPin(pin)
    } catch (err) {
      setError(getErrorMessage(err))
      // Someone already made this PIN on another screen
      if (creating && err?.response?.status === 409) setCreating(false)
      setPin('')
      setRepeat('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        {children}
        {creating && !needsPassword && (
          <p className="text-sm text-base-content/70">
            First time here, {person.name}? Choose a 4-digit PIN only you know. You will use it every time.
          </p>
        )}
        {needsPassword && (
          <>
            <p className="text-sm text-base-content/70">
              {person.role === 'surgeon'
                ? `${person.name}'s PIN signs and locks the record, so it needs their login password this once.`
                : `Enter ${person.name}'s login password to choose a new PIN.`}
            </p>
            <label className="block">
              <span className="text-sm font-medium">Login password</span>
              <input
                type="password"
                autoComplete="off"
                autoFocus
                className="input input-bordered mt-1 w-full"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
          </>
        )}
        <PinInput label={creating ? 'New PIN' : `${person.name}'s PIN`} value={pin} onChange={setPin} autoFocus={!needsPassword} />
        {creating && <PinInput label="New PIN again" value={repeat} onChange={setRepeat} />}
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={busy || pin.length !== 4 || (needsPassword && !password) || (creating && repeat.length !== 4)}
        >
          {busy ? 'Checking...' : creating ? 'Create PIN and continue' : actionLabel}
        </button>
        {!creating && (
          <button type="button" className="btn btn-ghost btn-sm w-full" onClick={() => { setCreating(true); setPin(''); setError('') }}>
            {person.role === 'surgeon' ? 'No PIN yet, or forgot it?' : 'Forgot PIN'}
          </button>
        )}
      </form>
    </Dialog>
  )
}

const TeamPicker = ({ team, staff, staffError, onRetryStaff, saving, onSave, onCancel, saveLabel }) => {
  const [chosen, setChosen] = useState(team)
  const [search, setSearch] = useState('')
  const [guestName, setGuestName] = useState('')
  const [guestRole, setGuestRole] = useState('')

  const words = search.trim().toLowerCase()
  const matches = staff.filter(
    (person) =>
      !chosen.some((item) => item.userId === person.userId) &&
      (!words || `${person.name} ${formatRole(person.role)}`.toLowerCase().includes(words))
  )

  const addGuest = () => {
    setChosen([...chosen, { name: guestName.trim(), role: guestRole.trim() }])
    setGuestName('')
    setGuestRole('')
  }

  return (
    <div className="space-y-4">
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {chosen.map((person, index) => (
            <li key={person.userId || `${person.name}-${index}`} className="flex items-center gap-2 rounded-lg bg-primary/10 py-1 pl-3 pr-1 text-sm">
              <span><strong>{person.name}</strong> · {formatRole(person.role)}</span>
              <button
                type="button"
                className="btn btn-ghost btn-xs btn-circle"
                aria-label={`Remove ${person.name}`}
                onClick={() => setChosen(chosen.filter((_, i) => i !== index))}
              >
                <FaTimes />
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        className="input input-bordered w-full"
        placeholder="Search staff by name or role"
        aria-label="Search staff"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {staffError && (
        <p role="alert" className="text-sm text-error">
          The staff list could not be loaded. {staffError}{' '}
          <button type="button" className="btn btn-xs" onClick={onRetryStaff}>Try again</button>
        </p>
      )}
      <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
        {matches.map((person) => (
          <button
            key={person.userId}
            type="button"
            className="btn btn-outline btn-sm normal-case"
            onClick={() => { setChosen([...chosen, { userId: person.userId, name: person.name, role: person.role }]); setSearch('') }}
          >
            {person.name} <span className="font-normal opacity-70">{formatRole(person.role)}</span>
          </button>
        ))}
        {!matches.length && !staffError && <p className="text-sm text-base-content/60">No other staff match.</p>}
      </div>

      <details>
        <summary className="cursor-pointer text-sm font-medium">Add a visitor who has no staff account</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <input className="input input-bordered input-sm flex-1" placeholder="Full name" aria-label="Visitor name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
          <input className="input input-bordered input-sm flex-1" placeholder="Role, e.g. Anaesthetist" aria-label="Visitor role" value={guestRole} onChange={(e) => setGuestRole(e.target.value)} />
          <button type="button" className="btn btn-sm" disabled={guestName.trim().length < 2 || !guestRole.trim()} onClick={addGuest}>Add</button>
        </div>
        <p className="mt-1 text-xs text-base-content/60">A visitor can be named under “Done by” but cannot type or sign.</p>
      </details>

      <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving || !chosen.length}
          onClick={() => onSave(chosen.map((person) => (person.userId ? { userId: person.userId } : { name: person.name, role: person.role })))}
        >
          {saving ? 'Saving...' : saveLabel}
        </button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  )
}

/** The top of the theatre page: who is in the room, and whose PIN is active. */
const TheatrePanel = ({ surgery, recorder, onSaveTeam, onRecorder, onStopRecording }) => {
  const team = surgery?.theatreTeam || []
  const started = Boolean(surgery?.theatreStartedAt)
  const locked = Boolean(surgery?.signOff?.signedAt)
  const [staff, setStaff] = useState([])
  const [staffError, setStaffError] = useState('')
  const [staffTry, setStaffTry] = useState(0)
  const [editingTeam, setEditingTeam] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(null)

  useEffect(() => {
    let active = true
    getTheatreStaff()
      .then((list) => active && setStaff(list))
      .catch((err) => active && setStaffError(getErrorMessage(err)))
    return () => { active = false }
  }, [staffTry])

  const saveTeam = async (next) => {
    setSaving(true)
    setError('')
    try {
      await onSaveTeam(next)
      setEditingTeam(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="Theatre team" className="space-y-4 rounded-2xl border border-primary/20 bg-base-100 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">{started ? 'In the room' : 'Who is in the room?'}</h2>
        {started && !locked && !editingTeam && (
          <button type="button" className="btn btn-ghost btn-sm gap-2" onClick={() => setEditingTeam(true)}>
            <FaUserPlus /> Change team
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-error">{error}</p>}

      {!started || editingTeam ? (
        <TeamPicker
          team={team}
          staff={staff}
          staffError={staffError}
          onRetryStaff={() => { setStaffError(''); setStaffTry((count) => count + 1) }}
          saving={saving}
          onSave={saveTeam}
          onCancel={editingTeam ? () => setEditingTeam(false) : null}
          saveLabel={started ? 'Save team' : 'Start theatre record'}
        />
      ) : (
        <>
          <p className="text-sm">
            {recorder
              ? <>Recording: <strong>{recorder.person.name}</strong></>
              : 'Tap the name of the person who will type, then enter their PIN.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {team.map((person) =>
              person.userId ? (
                <button
                  key={person._id}
                  type="button"
                  aria-pressed={recorder?.person.userId === person.userId}
                  className={`btn normal-case ${recorder?.person.userId === person.userId ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => recorder?.person.userId !== person.userId && setAsking(person)}
                >
                  {person.name} <span className="font-normal opacity-80">{formatRole(person.role)}</span>
                </button>
              ) : (
                <span key={person._id} className="flex items-center rounded-lg border border-dashed border-base-300 px-4 text-sm">
                  {person.name} · {person.role} (visitor)
                </span>
              )
            )}
            {recorder && <button type="button" className="btn btn-ghost" onClick={onStopRecording}>Stop recording</button>}
          </div>
        </>
      )}

      {asking && (
        <PinDialog
          person={asking}
          title={`${asking.name} is recording`}
          hasPin={staff.find((item) => item.userId === asking.userId)?.hasPin ?? true}
          actionLabel="Start recording"
          onPinCreated={(userId) => setStaff((list) => list.map((item) => (item.userId === userId ? { ...item, hasPin: true } : item)))}
          onPin={async (pin) => { await onRecorder(asking.userId, pin); setAsking(null) }}
          onClose={() => setAsking(null)}
        />
      )}
    </section>
  )
}

export default TheatrePanel

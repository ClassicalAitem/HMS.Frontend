import { formatRole } from './theatreForm'

const formatTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        timeZone: 'Africa/Lagos', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
      })
    : '—'

const Person = ({ person }) => (
  <>
    <span className="font-medium">{person?.name || '—'}</span>
    {person?.role && <span className="block text-xs text-base-content/60">{formatRole(person.role)}</span>}
  </>
)

/** Who did what, who typed it and when. Read-only. */
const TheatreLog = ({ surgery }) => {
  const log = surgery?.theatreLog || []
  const signOff = surgery?.signOff
  const amendments = surgery?.amendments || []
  if (!log.length && !signOff?.signedAt && !amendments.length) return null

  return (
    <section className="space-y-3">
      <h4 className="text-sm font-bold">Who recorded what</h4>

      <p className={`rounded-lg p-3 text-sm ${signOff?.signedAt ? 'bg-success/10' : 'bg-warning/10'}`}>
        {signOff?.signedAt
          ? <>Reviewed and signed by <strong>{signOff.by?.name}</strong>, {formatTime(signOff.signedAt)}</>
          : 'Not yet reviewed and signed by the surgeon'}
      </p>

      {log.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-base-200">
          <table className="table table-sm">
            <thead>
              <tr className="bg-base-200/50">
                <th>Time</th>
                <th>Entry</th>
                <th>Done by</th>
                <th>Typed by</th>
              </tr>
            </thead>
            <tbody>
              {log.map((entry, index) => (
                <tr key={entry._id || index} className="align-top">
                  <td className="whitespace-nowrap">{formatTime(entry.at)}</td>
                  <td className="min-w-56 whitespace-pre-wrap break-words">
                    <span className="block text-xs text-base-content/60">
                      {entry.label}
                      {entry.action !== 'recorded' && (
                        <span className="badge badge-warning badge-xs ml-2">{entry.action === 'removed' ? 'Removed' : 'Corrected'}</span>
                      )}
                    </span>
                    {entry.action !== 'removed' && entry.value}
                    {entry.action !== 'recorded' && entry.previousValue && (
                      <span className="block text-base-content/60">
                        Before: <s>{entry.previousValue}</s>
                      </span>
                    )}
                    {entry.reason && <span className="block text-xs">Reason: {entry.reason}</span>}
                  </td>
                  <td>
                    <Person person={entry.doneBy} />
                    {entry.confirmedAt && (
                      <span className="block text-xs text-success">Confirmed {formatTime(entry.confirmedAt)}</span>
                    )}
                  </td>
                  <td>
                    <Person person={entry.typedBy} />
                    {entry.verifiedBy === 'login' && (
                      <span className="block text-xs text-warning">On this login, no PIN</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {amendments.map((item, index) => (
        <div key={item._id || index} className="rounded-lg border border-base-200 p-3 text-sm">
          <p className="text-xs text-base-content/60">
            Amendment by {item.by?.name}, {formatTime(item.at)}
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words">{item.text}</p>
        </div>
      ))}
    </section>
  )
}

export default TheatreLog

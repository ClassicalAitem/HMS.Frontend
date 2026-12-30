import { FaCheck, FaExclamationTriangle, FaHistory } from 'react-icons/fa';

const at = (value) => {
  const date = new Date(value || Date.now());
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString()
    ? time
    : `${date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
};

/** Says that typing is being kept, and that earlier typing was put back. Use with useAutosave. */
const DraftNotice = ({ draft, note, className = '' }) => {
  const { notice, status } = draft;

  return (
    <div className={`space-y-2 empty:hidden ${className}`} aria-live="polite">
      {notice && (
        <div className="flex flex-col gap-3 rounded-xl border border-info/40 bg-info/10 p-3 text-sm text-base-content sm:flex-row sm:items-center">
          <FaHistory className="hidden h-4 w-4 shrink-0 text-info sm:block" />
          <p className="flex-1">
            {notice.type === 'found' ? (
              <><strong>Your unsaved work from {at(notice.savedAt)} is back.</strong> Read it through before you save.</>
            ) : (
              <><strong>You have unsaved work from {at(notice.savedAt)}, but this form has changed since then.</strong> Using it replaces what is in the form now.</>
            )}
            {note ? ` ${note}` : ''}
          </p>
          <div className="flex shrink-0 gap-2">
            {notice.type === 'found' ? (
              <>
                <button type="button" className="btn btn-sm btn-ghost" onClick={draft.startFresh}>Remove it</button>
                <button type="button" className="btn btn-sm btn-primary" onClick={draft.dismiss}>Continue</button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-sm btn-ghost" onClick={draft.startFresh}>Discard it</button>
                <button type="button" className="btn btn-sm btn-primary" onClick={draft.useIt}>Use my work</button>
              </>
            )}
          </div>
        </div>
      )}
      {status?.type === 'failed' && (
        <p className="flex items-center gap-2 text-sm text-warning">
          <FaExclamationTriangle className="h-3.5 w-3.5 shrink-0" />
          Not autosaved. Check the connection and keep this page open. It tries again by itself.
        </p>
      )}
      {status?.type === 'saved' && (
        <p className="flex items-center gap-1.5 text-xs text-base-content/60">
          <FaCheck className="h-3 w-3 shrink-0" /> Autosaved {at(status.savedAt)}
        </p>
      )}
    </div>
  );
};

export default DraftNotice;

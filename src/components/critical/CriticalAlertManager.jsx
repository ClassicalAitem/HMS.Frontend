import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaExclamationTriangle } from 'react-icons/fa';
import { useAppSelector } from '@/store/hooks';
import { getSocket } from '@/services/socket';
import criticalAlertAPI from '@/services/api/criticalAlertAPI';
import FindingList from './FindingList';

const ROLES = ['doctor', 'medical-director', 'surgeon', 'nurse'];
const QUICK_ACTIONS = ['Seeing the patient now', 'Treatment started', 'Test to be repeated'];
// A safety net for when the live connection is down.
const RECHECK_MS = 60_000;

const waitedFor = (since) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min ago`;
};

const playSound = () => {
  try {
    const context = new AudioContext();
    [0, 0.25, 0.5].forEach((delay) => {
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.frequency.value = 880;
      volume.gain.value = 0.15;
      tone.connect(volume).connect(context.destination);
      tone.start(context.currentTime + delay);
      tone.stop(context.currentTime + delay + 0.15);
    });
    setTimeout(() => context.close(), 1500);
  } catch {
    // Browsers block sound until the page has been clicked. The alert is still on screen.
  }
};

/** Keeps a dangerous lab result on screen until a doctor says what they will do about it. */
const CriticalAlertManager = () => {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const userId = user?.id || user?._id;
  const role = String(user?.role || user?.accountType || '').toLowerCase().trim().replace(/[_ ]/g, '-');
  const applies = Boolean(isAuthenticated && userId && ROLES.includes(role));
  const isNurse = role === 'nurse';
  const [alerts, setAlerts] = useState([]);
  const [action, setAction] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setAlerts(await criticalAlertAPI.getMine());
    } catch {
      // Keep what is on screen; it is asked for again within a minute.
    }
  }, []);

  useEffect(() => {
    setAlerts([]);
    if (!applies) return undefined;
    load();
    const socket = getSocket();
    socket.on('critical:alert', load);
    socket.on('critical:updated', load);
    socket.on('connect', load);
    const timer = setInterval(load, RECHECK_MS);
    return () => {
      socket.off('critical:alert', load);
      socket.off('critical:updated', load);
      socket.off('connect', load);
      clearInterval(timer);
    };
  }, [applies, userId, load]);

  const current = alerts[0];
  const currentId = current?._id;
  useEffect(() => {
    setAction('');
    if (currentId) playSound();
  }, [currentId]);

  if (!applies || !current) return null;

  const finish = async (work, message) => {
    setSaving(true);
    try {
      await work();
      toast.success(message);
      setAlerts((prev) => prev.filter((a) => a._id !== currentId));
    } catch {
      // Already explained by the request handler, for example when another doctor confirmed first.
      await load();
    } finally {
      setSaving(false);
    }
  };
  const confirm = (e) => {
    e.preventDefault();
    finish(() => criticalAlertAPI.acknowledge(currentId, action.trim()), 'Confirmed. The laboratory can see it.');
  };

  const place = [current.ward, current.bedNumber && `bed ${String(current.bedNumber).replace(/^bed\s*/i, '')}`].filter(Boolean).join(', ');

  return (
    <div className="modal modal-open z-[1000]" role="alertdialog" aria-modal="true" aria-labelledby="critical-title">
      <form onSubmit={confirm} className="modal-box max-w-xl space-y-4 border-t-8 border-error">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-error/15 text-lg text-error">
            <FaExclamationTriangle />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="critical-title" className="text-lg font-semibold text-base-content">Critical lab result</h2>
            <p className="text-sm text-base-content/70">
              {waitedFor(current.createdAt)}{alerts.length > 1 ? `. ${alerts.length - 1} more after this one` : ''}
            </p>
          </div>
        </div>

        <div>
          <p className="text-base font-semibold capitalize text-base-content">{current.patientName}</p>
          <p className="text-sm text-base-content/75">
            {[current.hospitalId, place, current.doctorName && `Doctor: ${current.doctorName}`].filter(Boolean).join('. ')}
          </p>
          {current.escalationReason && (
            <p className="mt-1 text-sm font-medium text-error">Sent to every doctor. {current.escalationReason}.</p>
          )}
        </div>

        <FindingList findings={current.findings} />

        {isNurse ? (
          <>
            <p className="text-sm text-base-content/75">Check the patient and make sure the doctor knows. Only a doctor can close this alert.</p>
            <button
              type="button"
              className="btn btn-primary w-full"
              disabled={saving}
              onClick={() => finish(() => criticalAlertAPI.markSeen(currentId), 'Marked as read')}
            >
              I have read this
            </button>
          </>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">What will you do?</legend>
              <div className="flex flex-wrap gap-2">
                {QUICK_ACTIONS.map((text) => (
                  <button
                    key={text}
                    type="button"
                    aria-pressed={action === text}
                    className={`btn btn-sm ${action === text ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setAction(text)}
                  >
                    {text}
                  </button>
                ))}
              </div>
              <input
                type="text"
                aria-label="What you will do"
                className="input input-bordered w-full"
                placeholder="Or write it here"
                maxLength={500}
                value={action}
                onChange={(e) => setAction(e.target.value)}
              />
            </fieldset>
            <button type="submit" className="btn btn-error w-full text-white disabled:text-base-content/60" disabled={saving || action.trim().length < 3}>
              I have seen it and I am taking care of it
            </button>
          </>
        )}
      </form>
    </div>
  );
};

export default CriticalAlertManager;

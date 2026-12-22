import { useEffect, useState } from 'react';
import { FaCheckCircle, FaExclamationTriangle } from 'react-icons/fa';
import { getSocket } from '@/services/socket';
import criticalAlertAPI from '@/services/api/criticalAlertAPI';
import { lagosDayAndTime } from '@/utils/shiftTimes';
import FindingList from './FindingList';

/** On a lab result: whether a critical value was found, who was told and who took care of it. */
const CriticalAlertStatus = ({ labResultId }) => {
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    if (!labResultId) return undefined;
    let active = true;
    const load = async () => {
      try {
        const [latest] = await criticalAlertAPI.getHistory({ labResultId });
        if (active) setAlert(latest || null);
      } catch {
        // The result itself is still shown.
      }
    };
    load();
    const socket = getSocket();
    socket.on('critical:updated', load);
    return () => {
      active = false;
      socket.off('critical:updated', load);
    };
  }, [labResultId]);

  if (!alert || alert.status === 'corrected') return null;
  const done = alert.status === 'acknowledged';
  const Icon = done ? FaCheckCircle : FaExclamationTriangle;

  return (
    <section role="status" className={`mb-6 space-y-3 rounded-2xl border bg-base-100 p-4 ${done ? 'border-success' : 'border-error'}`}>
      <div className="flex items-start gap-3">
        <Icon className={`mt-1 shrink-0 ${done ? 'text-success' : 'text-error'}`} />
        <div className="text-sm text-base-content">
          <p className="font-semibold">Critical result</p>
          {done ? (
            <p>Confirmed by <span className="capitalize">{alert.acknowledgedByName}</span> on {lagosDayAndTime(alert.acknowledgedAt)}: {alert.action}</p>
          ) : (
            <p>
              Waiting for a doctor to confirm. {alert.escalatedAt
                ? `Every doctor has been told. ${alert.escalationReason}.`
                : `${alert.doctorName || 'The doctor'} has been told.`}
            </p>
          )}
        </div>
      </div>
      <FindingList findings={alert.findings} />
    </section>
  );
};

export default CriticalAlertStatus;

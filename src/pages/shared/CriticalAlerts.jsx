import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import RoleBasedLayout from '@/layouts/RoleBasedLayout';
import { PageIntro } from '@/components/common/shell/PageParts';
import criticalAlertAPI from '@/services/api/criticalAlertAPI';
import { getSocket } from '@/services/socket';
import { useAppSelector } from '@/store/hooks';
import { lagosDayAndTime } from '@/utils/shiftTimes';

const BADGE = { open: 'badge-error text-white', acknowledged: 'badge-success text-white', corrected: 'badge-ghost' };
const WORD = { open: 'Waiting', acknowledged: 'Confirmed', corrected: 'Corrected by lab' };
const minutesTaken = (a) =>
  a.acknowledgedAt ? Math.max(0, Math.round((new Date(a.acknowledgedAt) - new Date(a.createdAt)) / 60000)) : null;

const LimitsForm = ({ settings, canEdit, onSaved }) => {
  const [minutes, setMinutes] = useState(settings.escalateMinutes);
  const [tests, setTests] = useState(settings.tests);
  const [saving, setSaving] = useState(false);
  const change = (key, side, value) =>
    setTests((prev) => prev.map((t) => (t.key === key ? { ...t, [side]: value === '' ? null : value } : t)));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await criticalAlertAPI.updateSettings({
        escalateMinutes: Number(minutes),
        limits: Object.fromEntries(tests.map((t) => [t.key, { low: t.low, high: t.high }])),
      });
      toast.success('Limits saved');
      onSaved(saved);
    } catch {
      // Already shown by the request handler; what was typed stays.
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5">
      <div>
        <h2 className="font-semibold">Limits that raise an alert</h2>
        <p className="text-sm text-base-content/65">
          {settings.reviewedAt
            ? `Approved by ${settings.reviewedBy} on ${lagosDayAndTime(settings.reviewedAt)}.`
            : 'These are common adult starting values. The medical director should check them and press save to approve them.'}
        </p>
      </div>
      <label className="flex flex-wrap items-center gap-2 text-sm">
        Tell every doctor if no one confirms within
        <input type="number" required min={5} max={120} disabled={!canEdit} className="input input-bordered input-sm w-20" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        minutes
      </label>
      <div className="overflow-x-auto">
        <table className="table table-sm">
          <thead><tr><th>Test</th><th>At or below</th><th>At or above</th></tr></thead>
          <tbody>
            {tests.map((t) => (
              <tr key={t.key}>
                <td>{t.label}{t.unit && <span className="block text-xs text-base-content/60">{t.unit}</span>}</td>
                {['low', 'high'].map((side) => (
                  <td key={side}>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      disabled={!canEdit}
                      aria-label={`${t.label}, ${side} limit`}
                      placeholder="None"
                      className="input input-bordered input-sm w-24"
                      value={t[side] ?? ''}
                      onChange={(e) => change(t.key, side, e.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit && <button type="submit" className="btn btn-primary" disabled={saving}>Approve and save</button>}
    </form>
  );
};

const CriticalAlerts = () => {
  const { user } = useAppSelector((state) => state.auth);
  const role = String(user?.role || user?.accountType || '').toLowerCase().replace(/_/g, '-');
  const [alerts, setAlerts] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [list, current] = await Promise.all([criticalAlertAPI.getHistory(), criticalAlertAPI.getSettings()]);
      setAlerts(list);
      setSettings(current);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const refresh = () => criticalAlertAPI.getHistory().then(setAlerts).catch(() => {});
    const socket = getSocket();
    socket.on('critical:alert', refresh);
    socket.on('critical:updated', refresh);
    return () => {
      socket.off('critical:alert', refresh);
      socket.off('critical:updated', refresh);
    };
  }, [load]);

  return (
    <RoleBasedLayout>
      <div className="space-y-5">
        <PageIntro title="Critical results" subtitle="Dangerous lab values, who was told and who took care of them" />
        {loading ? (
          <div className="skeleton h-72 w-full rounded-2xl" />
        ) : failed ? (
          <div className="rounded-2xl border border-base-300 bg-base-100 p-8 text-center">
            <p className="font-medium">Critical results could not be loaded.</p>
            <button type="button" className="btn btn-primary btn-sm mt-3" onClick={() => { setLoading(true); load(); }}>Try again</button>
          </div>
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[1.6fr_1fr]">
            <section className="overflow-x-auto rounded-2xl border border-base-300 bg-base-100">
              {alerts.length === 0 ? (
                <p className="p-8 text-center text-sm text-base-content/65">No critical results yet.</p>
              ) : (
                <table className="table">
                  <thead><tr><th>Patient</th><th>Result</th><th>Raised</th><th>Outcome</th></tr></thead>
                  <tbody>
                    {alerts.map((a) => (
                      <tr key={a._id}>
                        <td>
                          <p className="font-medium capitalize">{a.patientName}</p>
                          <p className="text-xs text-base-content/60">{[a.hospitalId, a.ward].filter(Boolean).join(', ')}</p>
                        </td>
                        <td>{a.findings.map((f) => <p key={f.test}>{f.test}: <strong>{f.value}</strong></p>)}</td>
                        <td className="whitespace-nowrap text-sm">{lagosDayAndTime(a.createdAt)}</td>
                        <td className="text-sm">
                          <span className={`badge ${BADGE[a.status]}`}>{WORD[a.status]}</span>
                          {a.status === 'acknowledged' && (
                            <p className="mt-1">{a.acknowledgedByName}, after {minutesTaken(a)} min: {a.action}</p>
                          )}
                          {a.escalatedAt && <p className="mt-1 text-xs text-base-content/65">Sent to every doctor. {a.escalationReason}.</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <LimitsForm
              key={settings.reviewedAt || 'new'}
              settings={settings}
              canEdit={['medical-director', 'super-admin', 'developer'].includes(role)}
              onSaved={(saved) => setSettings(saved)}
            />
          </div>
        )}
      </div>
    </RoleBasedLayout>
  );
};

export default CriticalAlerts;

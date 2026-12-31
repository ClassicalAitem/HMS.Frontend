import { useState } from 'react';
import toast from 'react-hot-toast';
import { FaPlus } from 'react-icons/fa';
import shiftAccessAPI from '@/services/api/shiftAccessAPI';
import { getDisplayName, getRoleLabel } from '@/utils/rolePaths';
import { fromLagosInput, isShiftExempt, lagosDayAndTime, toLagosInput } from '@/utils/shiftTimes';
import { serverNow } from '@/utils/serverClock';

const HOUR = 3600000;
const roleText = (role) => String(role || '').replace(/-/g, ' ');

/** Choose until when a person may keep using their account. */
export const GrantDialog = ({ staff, member, request, onClose, onSaved }) => {
  const [userId, setUserId] = useState(member?.id || request?.userId || '');
  const [until, setUntil] = useState(() => toLagosInput(new Date(serverNow() + 8 * HOUR)));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const grantedUntil = fromLagosInput(until).toISOString();
      if (request) await shiftAccessAPI.reviewRequest(request.id, { status: 'approved', grantedUntil });
      else await shiftAccessAPI.grantAccess({ userId, grantedUntil, reason: reason.trim() });
      toast.success(`Access given until ${lagosDayAndTime(grantedUntil)}`);
      onSaved();
    } catch {
      setSaving(false);
    }
  };

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="grant-title">
      <form className="modal-box space-y-4" onSubmit={save}>
        <h2 id="grant-title" className="text-lg font-semibold">{request ? 'Approve extra time' : 'Give extra time'}</h2>
        {request ? (
          <div className="rounded-xl bg-base-200 p-3 text-sm">
            <p className="font-medium capitalize">{request.userName}, {roleText(request.userRole)}</p>
            <p className="mt-1 text-base-content/75">{request.reason}</p>
          </div>
        ) : (
          <label className="block text-sm">Staff member
            <select required className="select select-bordered mt-1 w-full" value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="" disabled>Choose a staff member</option>
              {staff.filter((s) => !isShiftExempt(s.accountType || s.role)).map((s) => (
                <option key={s.id} value={s.id}>{getDisplayName(s)} ({getRoleLabel(s)})</option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-sm">They can use their account until
          <input
            type="datetime-local"
            required
            className="input input-bordered mt-1 w-full"
            min={toLagosInput(new Date(serverNow()))}
            max={toLagosInput(new Date(serverNow() + 48 * HOUR))}
            value={until}
            onChange={(e) => setUntil(e.target.value)}
          />
          <span className="mt-1 block text-xs text-base-content/65">Up to 48 hours from now. After that the account follows the rota again.</span>
        </label>
        {!request && (
          <label className="block text-sm">Reason
            <input type="text" maxLength={300} className="input input-bordered mt-1 w-full" placeholder="Rollover shift" value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        )}
        <div className="modal-action">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{request ? 'Approve' : 'Give access'}</button>
        </div>
      </form>
    </div>
  );
};

const SettingsCard = ({ settings, onSaved }) => {
  const [presets, setPresets] = useState(settings.presets);
  const [saving, setSaving] = useState(false);
  const enforce = settings.enforce !== false;

  const save = async (changes, message) => {
    setSaving(true);
    try {
      await shiftAccessAPI.updateSettings(changes);
      toast.success(message);
      onSaved();
    } catch {
      // Already shown by the request handler.
    } finally {
      setSaving(false);
    }
  };
  const setTime = (kind, side, value) => setPresets((p) => ({ ...p, [kind]: { ...p[kind], [side]: value } }));

  return (
    <section className="space-y-5 rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5">
      <label className="flex items-start justify-between gap-4">
        <span>
          <span className="block font-semibold">Lock accounts when a shift ends</span>
          <span className="block text-sm text-base-content/65">This only applies on days with a shift or an off day set. On any other day the account stays open. Turn this off in an emergency and every account opens within half a minute.</span>
        </span>
        <input
          type="checkbox"
          className="toggle toggle-primary"
          checked={enforce}
          disabled={saving}
          onChange={() => save({ enforce: !enforce }, enforce ? 'Shift locking is off' : 'Shift locking is on')}
        />
      </label>
      <form
        className="space-y-3 border-t border-base-300 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          save({ presets }, 'Usual shift times saved');
        }}
      >
        <div>
          <h3 className="font-semibold">Usual shift times</h3>
          <p className="text-sm text-base-content/65">Used until a person has their own times. Shifts already on the rota do not change.</p>
        </div>
        {Object.keys(presets).map((kind) => (
          <div key={kind} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-3 text-sm">
            <span className="capitalize">{kind}</span>
            <input type="time" required aria-label={`${kind} starts`} className="input input-bordered w-full" value={presets[kind].start} onChange={(e) => setTime(kind, 'start', e.target.value)} />
            <input type="time" required aria-label={`${kind} ends`} className="input input-bordered w-full" value={presets[kind].end} onChange={(e) => setTime(kind, 'end', e.target.value)} />
          </div>
        ))}
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>Save times</button>
      </form>
    </section>
  );
};

const ShiftAccessPanel = ({ overview, onGrant, onApprove, onChanged }) => {
  const [busy, setBusy] = useState('');
  const { pending, active, settings } = overview;

  const refuse = async (item, message) => {
    setBusy(item.id);
    try {
      await shiftAccessAPI.reviewRequest(item.id, { status: 'rejected' });
      toast.success(message);
      onChanged();
    } catch {
      // Already shown by the request handler.
    } finally {
      setBusy('');
    }
  };

  const person = (item) => (
    <div className="min-w-0 flex-1">
      <p className="font-medium capitalize">{item.userName} <span className="font-normal text-base-content/65">{roleText(item.userRole)}</span></p>
      <p className="text-sm text-base-content/75">{item.reason}</p>
    </div>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-5">
        <section className="rounded-2xl border border-base-300 bg-base-100">
          <h2 className="border-b border-base-300 p-4 font-semibold">Waiting for your answer</h2>
          {pending.length === 0 ? (
            <p className="p-6 text-sm text-base-content/65">No one is asking for more time.</p>
          ) : (
            <ul className="divide-y divide-base-200">
              {pending.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-3 p-4">
                  {person(item)}
                  <button type="button" className="btn btn-success btn-sm" disabled={busy === item.id} onClick={() => onApprove(item)}>Approve</button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy === item.id} onClick={() => refuse(item, 'Request refused')}>Refuse</button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-base-300 bg-base-100">
          <div className="flex items-center justify-between gap-3 border-b border-base-300 p-4">
            <h2 className="font-semibold">Extra time running now</h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={onGrant}><FaPlus /> Give extra time</button>
          </div>
          {active.length === 0 ? (
            <p className="p-6 text-sm text-base-content/65">No one has extra time at the moment.</p>
          ) : (
            <ul className="divide-y divide-base-200">
              {active.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-3 p-4">
                  {person(item)}
                  <span className="text-sm">Until {lagosDayAndTime(item.grantedUntil)}</span>
                  <button type="button" className="btn btn-ghost btn-sm text-error" disabled={busy === item.id} onClick={() => refuse(item, 'Extra time ended')}>End now</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <SettingsCard settings={settings} onSaved={onChanged} />
    </div>
  );
};

export default ShiftAccessPanel;

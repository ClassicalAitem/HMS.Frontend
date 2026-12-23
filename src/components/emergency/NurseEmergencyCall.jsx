import { useEffect, useRef, useState } from 'react';
import { FaBell, FaCheck } from 'react-icons/fa';
import emergencyCallAPI from '@/services/api/emergencyCallAPI';
import { getRoleLabel } from '@/utils/rolePaths';
import { placeOf, playNotes, waitedFor } from '@/utils/emergencyCall';

const REASONS = ['Not breathing well', 'Collapsed', 'Heavy bleeding', 'Fitting', 'No pulse', 'Very low oxygen'];
const ELSEWHERE = 'elsewhere';

const CallForm = ({ patient, onClose, onSent }) => {
  const [places, setPlaces] = useState(null);
  const [choice, setChoice] = useState('');
  const [where, setWhere] = useState('');
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (patient) return;
    emergencyCallAPI.getPlaces()
      .then((found) => setPlaces(found || { wards: [], patients: [] }))
      .catch(() => {
        // The nurse can still type the place.
        setPlaces({ wards: [], patients: [] });
        setChoice(ELSEWHERE);
      });
  }, [patient]);

  const [kind, value] = [choice.slice(0, choice.indexOf(':')), choice.slice(choice.indexOf(':') + 1)];
  const target = patient
    ? { admissionId: patient.admissionId }
    : kind === 'patient'
      ? { admissionId: value }
      : { ward: choice === ELSEWHERE ? where.trim() : kind === 'ward' ? value : '' };
  const ready = Boolean(target.admissionId || target.ward?.length >= 2);

  const submit = async (e) => {
    e.preventDefault();
    if (!ready || sending) return;
    setSending(true);
    try {
      await emergencyCallAPI.raise({ ...target, reason: reason.trim() });
      await onSent();
      onClose();
    } catch {
      setSending(false); // Already explained by the request handler. The form stays for another try.
    }
  };

  return (
    <div className="modal modal-open z-[1050]" role="dialog" aria-modal="true" aria-labelledby="call-title">
      <form onSubmit={submit} className="modal-box max-w-lg space-y-4 border-t-8 border-error">
        <div>
          <h2 id="call-title" className="text-lg font-semibold text-base-content">Call a doctor: emergency</h2>
          <p className="text-sm text-base-content/70">It rings on the screen of every doctor, surgeon and medical director.</p>
        </div>

        {patient ? (
          <div className="rounded-xl bg-base-200 p-3">
            <p className="font-semibold text-base-content">{patient.name}</p>
            <p className="text-sm text-base-content/70">{placeOf(patient)}</p>
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor="emergency-place" className="text-sm font-medium">Who or where?</label>
            <select
              id="emergency-place"
              className="select select-bordered w-full"
              value={choice}
              onChange={(e) => setChoice(e.target.value)}
              disabled={!places}
            >
              <option value="" disabled>{places ? 'Choose a patient or a ward' : 'Loading…'}</option>
              <option value={ELSEWHERE}>Somewhere else (type it)</option>
              {places?.patients.length > 0 && (
                <optgroup label="Patients on admission">
                  {places.patients.map((p) => (
                    <option key={p.admissionId} value={`patient:${p.admissionId}`}>{p.name}, {placeOf(p)}</option>
                  ))}
                </optgroup>
              )}
              {places?.wards.length > 0 && (
                <optgroup label="Ward only, no patient chosen">
                  {places.wards.map((name) => <option key={name} value={`ward:${name}`}>{name}</option>)}
                </optgroup>
              )}
            </select>
            {choice === ELSEWHERE && (
              <input
                type="text"
                className="input input-bordered w-full"
                aria-label="Where is the emergency?"
                placeholder="Where? For example: waiting area"
                maxLength={100}
                value={where}
                onChange={(e) => setWhere(e.target.value)}
                autoFocus
              />
            )}
          </div>
        )}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">What is happening? (you can skip this)</legend>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((text) => (
              <button
                key={text}
                type="button"
                aria-pressed={reason === text}
                className={`btn btn-sm ${reason === text ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setReason(reason === text ? '' : text)}
              >
                {text}
              </button>
            ))}
          </div>
          <input
            type="text"
            aria-label="What is happening"
            className="input input-bordered w-full"
            placeholder="Or write it here"
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </fieldset>

        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <button type="submit" className="btn btn-error text-white sm:flex-1 disabled:text-base-content/60" disabled={!ready || sending}>
            {sending ? 'Calling…' : 'Call doctors now'}
          </button>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={sending}>Cancel</button>
        </div>
      </form>
    </div>
  );
};

const CallStatus = ({ call, doctorsOnline, now, reload }) => {
  const [saving, setSaving] = useState(false);
  const answered = call.status === 'answered';
  const run = async (work) => {
    setSaving(true);
    try {
      await work();
    } catch {
      // Already explained by the request handler.
    } finally {
      await reload();
      setSaving(false);
    }
  };

  return (
    <div
      role="status"
      className={`pointer-events-auto rounded-2xl border-2 bg-base-100 p-3 text-base-content shadow-xl ${answered ? 'border-success' : 'border-error'}`}
    >
      <div className="flex items-start gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${answered ? 'bg-success' : 'bg-error'}`}>
          {answered ? <FaCheck /> : <FaBell className="motion-safe:animate-bounce" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {answered ? `${call.answeredByName} is coming` : 'Calling doctors. No answer yet'}
          </p>
          <p className="text-sm text-base-content/70">
            {[call.patientName, placeOf(call)].filter(Boolean).join(', ')}
          </p>
          <p className="text-sm text-base-content/70">
            {answered
              ? `${getRoleLabel({ role: call.answeredByRole })}, answered ${waitedFor(call.answeredAt, now)}`
              : `Called ${waitedFor(call.calledAt, now)}`}
          </p>
          {!answered && doctorsOnline === 0 && (
            <p className="mt-1 text-sm font-semibold text-error">No doctor has the system open now. Phone a doctor.</p>
          )}
        </div>
      </div>
      <div className="mt-2 flex justify-end gap-2">
        {!answered && (
          <button
            type="button"
            className="btn btn-error btn-sm text-white"
            disabled={saving}
            onClick={() => run(() => emergencyCallAPI.raise({ admissionId: call.admissionId, ward: call.ward }))}
          >
            Call again
          </button>
        )}
        <button type="button" className="btn btn-outline btn-sm" disabled={saving} onClick={() => run(() => emergencyCallAPI.end(call._id))}>
          {answered ? 'Close' : 'Cancel the call'}
        </button>
      </div>
    </div>
  );
};

/** The nurse's side: the form, then a card that stays until a doctor is on the way. */
const NurseEmergencyCall = ({ calls, doctorsOnline, now, reload }) => {
  const [form, setForm] = useState(null);
  const statusRef = useRef({});

  useEffect(() => {
    const open = (e) => setForm({ patient: e.detail });
    window.addEventListener('hms:emergency-call', open);
    return () => window.removeEventListener('hms:emergency-call', open);
  }, []);

  useEffect(() => {
    if (calls.some((call) => call.status === 'answered' && statusRef.current[call._id] === 'open')) {
      playNotes([[660, 0.15], [880, 0.25]], 0.1);
    }
    statusRef.current = Object.fromEntries(calls.map((call) => [call._id, call.status]));
  }, [calls]);

  return (
    <>
      {calls.length > 0 && !form && (
        <div className="pointer-events-none fixed bottom-24 left-0 z-[1040] w-full max-w-md space-y-2 px-4 sm:bottom-5">
          {calls.map((call) => (
            <CallStatus key={call._id} call={call} doctorsOnline={doctorsOnline} now={now} reload={reload} />
          ))}
        </div>
      )}
      {form && <CallForm patient={form.patient} onClose={() => setForm(null)} onSent={reload} />}
    </>
  );
};

export default NurseEmergencyCall;

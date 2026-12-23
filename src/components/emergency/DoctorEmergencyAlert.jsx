import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FaBell } from 'react-icons/fa';
import emergencyCallAPI from '@/services/api/emergencyCallAPI';
import { formatPatientAge } from '@/utils/formatDateTimeUtils';
import { placeOf, playNotes, waitedFor } from '@/utils/emergencyCall';

const RING_MS = 3_000;
// A closed call comes back after this if no doctor has answered it.
const COMES_BACK_MS = 2 * 60_000;
const ring = () => playNotes([[960, 0.25], [720, 0.25], [960, 0.25], [720, 0.25]], 0.15);

const Row = ({ label, children }) => (
  <div className="flex gap-3 py-1.5">
    <dt className="w-28 shrink-0 text-base-content/60">{label}</dt>
    <dd className="min-w-0 flex-1 break-words font-medium">{children}</dd>
  </div>
);

/** Rings on a doctor's screen until they answer, close it, or another doctor goes. */
const DoctorEmergencyAlert = ({ calls, now, reload }) => {
  // Kept by the time of the call, so a nurse who calls again gets through again.
  const [closed, setClosed] = useState({});
  const [saving, setSaving] = useState(false);
  const boxRef = useRef(null);
  const shownRef = useRef(null);

  const keyOf = (call) => `${call._id}|${call.calledAt}`;
  const waiting = calls.filter((call) => !(now - closed[keyOf(call)] < COMES_BACK_MS));
  const current = waiting[0];
  const currentKey = current && keyOf(current);

  useEffect(() => {
    if (!currentKey) return undefined;
    // Takes the keyboard away from whatever the doctor was typing in, without choosing a button for them.
    boxRef.current?.focus();
    ring();
    const timer = setInterval(ring, RING_MS);
    return () => clearInterval(timer);
  }, [currentKey]);

  // Says why the call left the screen when another doctor took it or the nurse ended it.
  useEffect(() => {
    const shown = shownRef.current;
    if (shown && !shown.mine && !calls.some((call) => call._id === shown.id)) {
      toast(`${shown.place}: this call has been answered or ended`, { duration: 6000 });
    }
    shownRef.current = current ? { id: current._id, place: placeOf(current) } : null;
  }, [calls, current]);

  if (!current) return null;

  const answer = async () => {
    setSaving(true);
    shownRef.current.mine = true;
    try {
      await emergencyCallAPI.answer(current._id);
      toast.success(`${current.calledByName} knows you are coming to ${placeOf(current)}`, { duration: 8000 });
    } catch {
      // Already explained by the request handler, for example when another doctor is going.
    } finally {
      await reload();
      setSaving(false);
    }
  };

  const person = [
    current.dob && formatPatientAge(current.dob),
    current.gender,
    current.hospitalId,
  ].filter(Boolean).join(', ');

  return (
    <div className="modal modal-open z-[1100]" role="alertdialog" aria-modal="true" aria-labelledby="emergency-title">
      <div ref={boxRef} tabIndex={-1} className="modal-box max-w-lg space-y-4 border-t-8 border-error outline-none">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-error text-xl text-white">
            <FaBell className="motion-safe:animate-bounce" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="emergency-title" className="text-xl font-bold text-error">Emergency: {placeOf(current)}</h2>
            <p className="text-sm text-base-content/70">
              Called {waitedFor(current.calledAt, now)}
              {waiting.length > 1 ? `. ${waiting.length - 1} more after this one` : ''}
            </p>
          </div>
        </div>

        {current.reason && (
          <p className="rounded-xl bg-error/10 p-3 text-base font-semibold text-base-content">{current.reason}</p>
        )}

        <dl className="divide-y divide-base-200 text-sm text-base-content">
          <Row label="Patient">
            {current.patientName || 'Not chosen by the nurse'}
            {person && <span className="block font-normal text-base-content/70">{person}</span>}
          </Row>
          {current.admissionReason && <Row label="Admitted for">{current.admissionReason}</Row>}
          {current.patientName && (
            <Row label="Allergies">{current.allergies?.length ? current.allergies.join(', ') : 'None recorded'}</Row>
          )}
          <Row label="Called by">{current.calledByName}</Row>
        </dl>

        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <button type="button" className="btn btn-error text-white sm:flex-1" disabled={saving} onClick={answer}>
            Acknowledge, I am coming
          </button>
          <button
            type="button"
            className="btn btn-outline"
            disabled={saving}
            onClick={() => setClosed((prev) => ({ ...prev, [currentKey]: Date.now() }))}
          >
            Close
          </button>
        </div>
        <p className="text-xs text-base-content/60">
          If you close it, other doctors still see it. It comes back in 2 minutes if nobody answers.
        </p>
      </div>
    </div>
  );
};

export default DoctorEmergencyAlert;

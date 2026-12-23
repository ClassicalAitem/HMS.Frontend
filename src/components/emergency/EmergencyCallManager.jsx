import { useCallback, useEffect, useState } from 'react';
import { useAppSelector } from '@/store/hooks';
import { getSocket } from '@/services/socket';
import emergencyCallAPI from '@/services/api/emergencyCallAPI';
import DoctorEmergencyAlert from './DoctorEmergencyAlert';
import NurseEmergencyCall from './NurseEmergencyCall';

const DOCTORS = ['doctor', 'medical-director', 'surgeon'];
// A safety net for when the live connection is down.
const RECHECK_MS = 30_000;
const NOTHING = { calls: [] };

/** Emergency calls from a nurse to every doctor. Shown on top of whatever page is open. */
const EmergencyCallManager = () => {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const userId = user?.id || user?._id;
  const role = String(user?.role || user?.accountType || '').toLowerCase().trim().replace(/[_ ]/g, '-');
  const isNurse = role === 'nurse';
  const applies = Boolean(isAuthenticated && userId && (isNurse || DOCTORS.includes(role)));
  const [found, setFound] = useState(NOTHING);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setFound(await emergencyCallAPI.getMine());
      setNow(Date.now());
    } catch {
      // Keep what is on screen; it is asked for again soon.
    }
  }, []);

  useEffect(() => {
    setFound(NOTHING);
    if (!applies) return undefined;
    load();
    const socket = getSocket();
    const events = ['emergency:call', 'emergency:updated', 'connect'];
    events.forEach((event) => socket.on(event, load));
    const timer = setInterval(load, RECHECK_MS);
    return () => {
      events.forEach((event) => socket.off(event, load));
      clearInterval(timer);
    };
  }, [applies, userId, load]);

  const hasCalls = found.calls.length > 0;
  useEffect(() => {
    if (!hasCalls) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, [hasCalls]);

  if (!applies) return null;
  const Side = isNurse ? NurseEmergencyCall : DoctorEmergencyAlert;
  return <Side {...found} now={now} reload={load} />;
};

export default EmergencyCallManager;

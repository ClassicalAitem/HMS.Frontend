import { useEffect, useRef } from 'react';
import { getSocket } from '@/services/socket';
import { forgetSharedRequests } from '@/services/api/apiClient';

const WAIT_MS = 300; // several saves close together cause one reload

/** Calls `onChange` when this person's prescriptions change, e.g. when the pharmacist saves a verification. */
export const useLivePrescriptions = ({ patientId, dependantId = null }, onChange) => {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });

  useEffect(() => {
    if (!patientId && !dependantId) return undefined;
    const socket = getSocket();
    let timer = null;
    let missedUpdates = false;

    const reload = () => {
      forgetSharedRequests();
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), WAIT_MS);
    };
    const handleChange = (change) => {
      const isSamePerson = dependantId
        ? String(change?.dependantId || '') === String(dependantId)
        : !change?.dependantId && String(change?.patientId || '') === String(patientId);
      if (isSamePerson) reload();
    };
    const handleDisconnect = () => {
      missedUpdates = true;
    };
    const handleConnect = () => {
      if (!missedUpdates) return;
      missedUpdates = false;
      reload();
    };

    socket.on('prescription:updated', handleChange);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect', handleConnect);
    return () => {
      clearTimeout(timer);
      socket.off('prescription:updated', handleChange);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect', handleConnect);
    };
  }, [patientId, dependantId]);
};

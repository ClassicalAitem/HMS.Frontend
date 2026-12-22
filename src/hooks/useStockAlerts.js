import { useEffect, useState } from 'react';
import apiClient from '@/services/api/apiClient';

const REFRESH_MS = 10 * 60_000;
// The menu and the dashboard show the same numbers, so they share one answer.
let cached = null;
let loadedAt = 0;
let pending = null;

const load = () => {
  if (cached && Date.now() - loadedAt < 30_000) return Promise.resolve(cached);
  pending ??= apiClient
    .get('/inventory/alerts', { background: true, skipErrorToast: true })
    .then((response) => {
      cached = response.data?.data ?? null;
      loadedAt = Date.now();
      return cached;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
};

/** Medicines that are low, finished, expired or close to expiring. Null until known. */
const useStockAlerts = () => {
  const [alerts, setAlerts] = useState(cached);

  useEffect(() => {
    let active = true;
    const refresh = () =>
      load()
        .then((next) => active && setAlerts(next))
        .catch(() => {}); // The last known numbers stay.
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return alerts;
};

export default useStockAlerts;

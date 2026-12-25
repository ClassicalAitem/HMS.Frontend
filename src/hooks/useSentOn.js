import { useCallback, useEffect, useState } from 'react';
import apiClient from '@/services/api/apiClient';

/** People this desk has sent on who are not finished yet. Loads again whenever a patient moves. */
export const useSentOn = (lastUpdate) => {
  const [people, setPeople] = useState([]);

  const reload = useCallback(async () => {
    try {
      const response = await apiClient.get('/patient/queue/sent-on', { skipErrorToast: true });
      setPeople(Array.isArray(response.data?.data) ? response.data.data : []);
    } catch (error) {
      console.warn('Could not load the patients sent on', error);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload, lastUpdate]);

  return { people, reload };
};

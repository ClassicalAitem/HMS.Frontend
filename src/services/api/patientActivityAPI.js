import apiClient from './apiClient';

/** Told to the page each time something is saved, so an open list can show it. */
export const SAVED_EVENT = 'hms:saved';
apiClient.interceptors.response.use((response) => {
  if (!/^get$/i.test(response.config?.method || 'get')) window.dispatchEvent(new Event(SAVED_EVENT));
  return response;
});

/** Who did what, newest first: the reader's own role only, or everyone for a super admin. Give one person, or one consultation or antenatal record. */
export const getPatientActivity = async (params) => {
  const response = await apiClient.get('/patient-activity', { params });
  const data = response.data?.data || {};
  return { items: Array.isArray(data.items) ? data.items : [], hasMore: Boolean(data.hasMore), registered: data.registered };
};

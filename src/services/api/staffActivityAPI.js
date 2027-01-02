import apiClient from './apiClient';

const data = (response) => response.data?.data;

/** Everyone who did something on a day, with their counts, logins and logouts. */
export const getStaffActivity = async (params) => data(await apiClient.get('/staff-activity', { params }));

/** Everything one person did on a day. */
export const getPersonActivity = async (userId, params) =>
  data(await apiClient.get(`/staff-activity/${userId}`, { params }));

export const notePage = (page) =>
  apiClient.post('/staff-activity/page', { page }, { background: true, skipErrorToast: true });

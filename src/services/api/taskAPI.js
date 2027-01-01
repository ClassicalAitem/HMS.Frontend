import apiClient from './apiClient';

const data = (response) => response?.data?.data;

/** Every open task this person should see, and the ones finished in the last week. */
export const getTasks = async () => data(await apiClient.get('/task', { skipErrorToast: true })) ?? [];

export const getOpenTaskCount = async () =>
  data(await apiClient.get('/task/open-count', { background: true, skipErrorToast: true }))?.count ?? 0;

export const getNurses = async () => data(await apiClient.get('/task/nurses', { skipErrorToast: true })) ?? [];

export const createTask = async (task) => data(await apiClient.post('/task', task));

/** The server writes who finished it and when. */
export const setTaskDone = async (id, completed) => data(await apiClient.patch(`/task/${id}`, { completed }));

export const removeTask = async (id) => apiClient.delete(`/task/${id}`);

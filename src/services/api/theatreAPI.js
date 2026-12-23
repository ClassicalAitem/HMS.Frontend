import apiClient from './apiClient';

// These screens show the problem next to the PIN box, so the general error pop-up is off
const post = async (url, body) => {
  const response = await apiClient.post(url, body, { skipErrorToast: true });
  return response.data;
};

export const getTheatreStaff = async () => (await apiClient.get('/surgery/theatre/staff')).data?.data ?? [];

export const setTheatrePin = (body) => post('/surgery/theatre/pin', body);
export const setTheatreTeam = async (surgeryId, team) => (await post(`/surgery/${surgeryId}/theatre/team`, { team })).data;
export const setTheatreRecorder = async (surgeryId, body) => (await post(`/surgery/${surgeryId}/theatre/recorder`, body)).data;
export const saveTheatreSection = async (surgeryId, body) => (await post(`/surgery/${surgeryId}/theatre/entries`, body)).data;
export const confirmTheatreEntries = async (surgeryId, body) => (await post(`/surgery/${surgeryId}/theatre/confirm`, body)).data;
export const signTheatreRecord = async (surgeryId, body) => (await post(`/surgery/${surgeryId}/theatre/sign-off`, body)).data;
export const addTheatreAmendment = async (surgeryId, body) => (await post(`/surgery/${surgeryId}/theatre/amendments`, body)).data;

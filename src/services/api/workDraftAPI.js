import apiClient from './apiClient';

// Automatic, so it must not count as the person being active, and never shows an error of its own.
const QUIET = { background: true, skipErrorToast: true };

/** Unsaved work, kept on the server for the signed-in person only. Never put it in the browser's storage. */
export const workDraftAPI = {
  get: async (key) => (await apiClient.get('/work-draft', { ...QUIET, params: { key } }))?.data?.data ?? null,
  save: async (key, data, base = '') => (await apiClient.put('/work-draft', { key, data, base }, QUIET))?.data?.data,
  remove: async (key) => { await apiClient.delete('/work-draft', { ...QUIET, params: { key } }); },
};

export default workDraftAPI;

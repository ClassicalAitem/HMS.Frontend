import apiClient from './apiClient';

const data = (response) => response?.data?.data;

const criticalAlertAPI = {
  getMine: async () =>
    data(await apiClient.get('/critical-alerts/mine', { background: true, skipErrorToast: true })) || [],
  getHistory: async (params = {}) => data(await apiClient.get('/critical-alerts', { params })) || [],
  check: async (result) => data(await apiClient.post('/critical-alerts/check', result, { skipErrorToast: true })) || [],
  acknowledge: async (id, action) => data(await apiClient.post(`/critical-alerts/${id}/acknowledge`, { action })),
  markSeen: async (id) => apiClient.post(`/critical-alerts/${id}/seen`),
  getSettings: async () => data(await apiClient.get('/critical-alerts/settings')),
  updateSettings: async (settings) => data(await apiClient.put('/critical-alerts/settings', settings)),
};

export default criticalAlertAPI;

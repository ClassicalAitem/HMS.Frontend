import apiClient from './apiClient';

export const supportAPI = {
  // Query Winston logs with search, level, aroundTime
  getLogs: async (params = {}) => {
    const response = await apiClient.get('/support/logs', { params });
    return response.data;
  },

  // Get log file statistics
  getLogStats: async () => {
    const response = await apiClient.get('/support/logs/stats');
    return response.data;
  },

  // Get system health metrics
  getHealth: async () => {
    const response = await apiClient.get('/support/health');
    return response.data;
  },

  // Tell the developer a screen crashed. The person at the screen is never shown this.
  reportScreenError: async (error) => {
    if (!localStorage.getItem('token')) return;
    await apiClient.post('/support/screen-errors', {
      name: error?.name,
      message: error?.message || String(error),
      stack: error?.stack,
      path: window.location.pathname,
    }, { skipErrorToast: true, background: true });
  },

  // Setup / promote initial developer
  initDeveloper: async (data) => {
    const response = await apiClient.post('/support/init-developer', data);
    return response.data;
  },
};

export default supportAPI;


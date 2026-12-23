import apiClient from './apiClient';

const data = (response) => response?.data?.data;

const emergencyCallAPI = {
  getMine: async () =>
    data(await apiClient.get('/emergency-calls/mine', { background: true, skipErrorToast: true })) || { calls: [] },
  getPlaces: async () => data(await apiClient.get('/emergency-calls/places', { background: true, skipErrorToast: true })),
  raise: async (call) => data(await apiClient.post('/emergency-calls', call)),
  answer: async (id) => data(await apiClient.post(`/emergency-calls/${id}/answer`)),
  end: async (id) => apiClient.post(`/emergency-calls/${id}/end`),
};

export default emergencyCallAPI;

import apiClient from './apiClient';

export const shiftAccessAPI = {
  // Get current user's shift status, lock state, and active overrides
  getShiftStatus: async () => {
    const response = await apiClient.get('/shift-access/status', { background: true, skipErrorToast: true });
    return response;
  },

  // Staff submits a request for double shift / overtime access (authenticated)
  requestAccess: async (data) => {
    const response = await apiClient.post('/shift-access/request', data);
    return response;
  },

  // Staff submits overtime / double shift request by email (from login page when unauthenticated)
  requestAccessByEmail: async (data) => {
    const response = await apiClient.post('/shift-access/request-by-email', data);
    return response;
  },

  // Staff gets their own history of shift requests
  getMyRequests: async () => {
    const response = await apiClient.get('/shift-access/my-requests');
    return response;
  },

  // HR / Admin / Super Admin: waiting requests, open grants and shift settings
  getOverview: async () => (await apiClient.get('/shift-access/overview'))?.data?.data,

  updateSettings: async (data) => apiClient.put('/shift-access/settings', data),

  grantAccess: async (data) => apiClient.post('/shift-access/grant', data),

  // Record end of shift
  recordShiftEnd: async () => {
    const response = await apiClient.post('/shift-access/record-end');
    return response;
  },

  // HR / Super Admin: Get all shift access requests
  getAllRequests: async (params = {}) => {
    const response = await apiClient.get('/shift-access/all', { params });
    return response;
  },

  // HR / Super Admin: Approve or Reject a shift access request
  reviewRequest: async (requestId, data) => {
    const response = await apiClient.patch(`/shift-access/${requestId}/review`, data);
    return response;
  },
};

export default shiftAccessAPI;

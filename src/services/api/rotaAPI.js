import apiClient from './apiClient';

const unwrap = (response) => {
  const body = response?.data ?? response;
  return Array.isArray(body) ? body : body?.data ?? body;
};

export const getSchedules = async (params = {}) =>
  unwrap(await apiClient.get('/schedule', { params: { limit: 500, ...params } }));

// The shifts set for the logged-in staff member (any role can see their own).
export const getMySchedules = async (params = {}) =>
  unwrap(await apiClient.get('/schedule/mine', { params: { limit: 'all', ...params }, skipErrorToast: true }));

// Everyone in the signed-in person's own role.
export const getTeamSchedules = async (params) =>
  unwrap(await apiClient.get('/schedule/team', { params, skipErrorToast: true }));

export const getMonthPlan = async (month) => unwrap(await apiClient.get('/schedule/month-plan', { params: { month } }));

export const saveMonthPlan = async (data) => unwrap(await apiClient.post('/schedule/month-plan', data));

// The times this person last worked for each kind of shift.
export const getUsualTimes = async (staffId) =>
  unwrap(await apiClient.get(`/schedule/usual-times/${staffId}`, { skipErrorToast: true }));

export const assignShifts = async (data) => unwrap(await apiClient.post('/schedule/bulk', data));

export const removeSchedule = async (id) => unwrap(await apiClient.delete(`/schedule/${id}`));

export const getLeaves = async (params = {}) =>
  unwrap(await apiClient.get('/leave', { params: { limit: 500, ...params } }));

export const createLeave = async (data) => unwrap(await apiClient.post('/leave', data));

export const updateLeave = async (id, data) => unwrap(await apiClient.patch(`/leave/${id}`, data));

// Public holidays (PH) — any staff can read; only Super Admin / Admin / HR mark or remove them.
export const getHolidays = async (params = {}) =>
  unwrap(await apiClient.get('/public-holiday', { params: { limit: 'all', ...params }, skipErrorToast: true }));

export const createHoliday = async (data) => unwrap(await apiClient.post('/public-holiday', data));

export const removeHoliday = async (id) => unwrap(await apiClient.delete(`/public-holiday/${id}`));

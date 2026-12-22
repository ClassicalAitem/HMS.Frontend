import apiClient from './apiClient';

const unwrap = (response) => {
  const body = response?.data ?? response;
  return Array.isArray(body) ? body : body?.data ?? body;
};

export const getSchedules = async (params = {}) =>
  unwrap(await apiClient.get('/schedule', { params: { limit: 500, ...params } }));

export const assignShifts = async (data) => unwrap(await apiClient.post('/schedule/bulk', data));

export const removeSchedule = async (id) => unwrap(await apiClient.delete(`/schedule/${id}`));

export const getLeaves = async (params = {}) =>
  unwrap(await apiClient.get('/leave', { params: { limit: 500, ...params } }));

export const createLeave = async (data) => unwrap(await apiClient.post('/leave', data));

export const updateLeave = async (id, data) => unwrap(await apiClient.patch(`/leave/${id}`, data));

import apiClient from './apiClient'

export const createIvFluidOrder = async (payload, admissionId) => {
  const res = await apiClient.post('/iv-fluid/order', payload, { params: { admissionId } })
  return res.data ?? res
}

export const updateIvFluidOrderStatus = async (id, status, admissionId) => {
  const res = await apiClient.patch(`/iv-fluid/order/${id}/status`, { status }, { params: { admissionId } })
  return res.data ?? res
}

export const dispenseIvFluidOrder = async (id) => {
  const res = await apiClient.patch(`/iv-fluid/order/${id}/dispense`)
  return res.data ?? res
}

export const createIvFluidEntry = async (payload, admissionId) => {
  const res = await apiClient.post('/iv-fluid', payload, { params: { admissionId } })
  return res.data ?? res
}

export const getIvFluidByPatient = async (patientId, params = {}) => {
  const res = await apiClient.get(`/iv-fluid/patient/${patientId}`, { params })
  return res.data ?? res
}

export const deleteIvFluidEntry = async (id) => {
  const res = await apiClient.delete(`/iv-fluid/${id}`)
  return res.data ?? res
}

export const orderIvFluidConsumables = async (orderId, payload, admissionId) => {
  const res = await apiClient.post(`/iv-fluid/order/${orderId}/consumables`, payload, { params: { admissionId } })
  return res.data ?? res
}

export const dispenseIvFluidConsumables = async (orderId, consumableId) => {
  const res = await apiClient.patch(`/iv-fluid/order/${orderId}/consumables/${consumableId}/dispense`)
  return res.data ?? res
}

export default {
  createIvFluidOrder,
  updateIvFluidOrderStatus,
  dispenseIvFluidOrder,
  createIvFluidEntry,
  getIvFluidByPatient,
  deleteIvFluidEntry,
  orderIvFluidConsumables,
  dispenseIvFluidConsumables,
}

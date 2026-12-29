import apiClient from './apiClient'

export const createWardRound = async (payload) => {
  try {
    const res = await apiClient.post('/wardRound', payload)
    return res.data ?? res
  } catch (err) {
    console.error('wardRoundApi: createWardRound error', err)
    throw err
  }
}

export const updateWardRound = async (id, payload, admissionId) => {
  try {
    if (!id) throw new Error('Ward round ID is required')
    const res = await apiClient.patch(`/wardRound/${id}`, payload, { params: { admissionId } })
    return res.data ?? res
  } catch (err) {
    console.error('wardRoundApi: updateWardRound error', err)
    throw err
  }
}

export const getWardRoundRelatedByConsultation = async (consultationId, params = {}) => {
  try {
    if (!consultationId) throw new Error('Consultation ID is required')
    const res = await apiClient.get(`/wardRound/consultation/${consultationId}/related`, {
      params,
    })
    return res.data ?? res
  } catch (err) {
    console.error('wardRoundApi: getWardRoundRelatedByConsultation error', err)
    throw err
  }
}

export const getAllWardRounds = async () => {
  try {
    const res = await apiClient.get('/wardRound')
    return res.data ?? res
  } catch (err) {
    console.error('wardRoundApi: getAllWardRounds error', err)
    throw err
  }
}

export const getWardRoundsByPatient = async (patientId, params = {}) => {
  try {
    const res = await apiClient.get(`/wardRound/patient/${patientId}`, { params })
    return res.data ?? res
  } catch (err) {
    console.error('wardRoundApi: getWardRoundsByPatient error', err)
    throw err
  }
}

export default {
  createWardRound,
  updateWardRound,
  getWardRoundRelatedByConsultation,
  getAllWardRounds,
  getWardRoundsByPatient,
}

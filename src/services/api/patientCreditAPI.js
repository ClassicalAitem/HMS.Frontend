import apiClient from './apiClient'

export const getPatientCredits = async (patientId, dependantId = null) => {
  if (!patientId) throw new Error('Patient ID is required')
  const response = await apiClient.get(`/patient-credit/patient/${patientId}`, {
    params: dependantId ? { dependantId } : undefined,
  })
  return response.data?.data ?? response.data ?? {}
}

export const createPatientCredit = async (patientId, credit, dependantId = null) => {
  if (!patientId) throw new Error('Patient ID is required')
  const response = await apiClient.post(`/patient-credit/patient/${patientId}`, {
    ...credit,
    ...(dependantId ? { dependantId } : {}),
  })
  return response.data?.data ?? response.data ?? {}
}

export const applyPatientCreditToBill = async (billingId, amount) => {
  if (!billingId) throw new Error('Billing ID is required')
  const response = await apiClient.post(`/patient-credit/billing/${billingId}/apply`, amount ? { amount } : {})
  return response.data?.data ?? response.data ?? {}
}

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

/** Money owed to all patients, and what was already given back. */
export const getOwedCredits = async () => {
  const response = await apiClient.get('/patient-credit/owed', { skipErrorToast: true })
  const { owed = [], givenBack = [], total = 0 } = response.data?.data ?? {}
  return { owed, givenBack, total }
}

/** The cash was handed back, so take it off the patient's credit. */
export const markCreditGivenBack = async (creditId) => {
  const response = await apiClient.post(`/patient-credit/${creditId}/given-back`)
  return response.data?.data ?? {}
}

export const applyPatientCreditToBill = async (billingId, amount) => {
  if (!billingId) throw new Error('Billing ID is required')
  const response = await apiClient.post(`/patient-credit/billing/${billingId}/apply`, amount ? { amount } : {})
  return response.data?.data ?? response.data ?? {}
}

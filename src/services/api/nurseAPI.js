import apiClient from './apiClient'
import {
  orderTreatmentConsumables,
  getTreatmentConsumables,
} from './dispensesAPI'

export const getAdmissionMedicationAlerts = async (wardIds = []) => {
  const params = wardIds.length ? { wardIds: wardIds.join(',') } : {}
  const response = await apiClient.get('/nurse/admission-medication-alerts', {
    params,
    skipErrorToast: true,
  })
  return response.data?.data ?? response.data ?? response
}

export const administerMedication = async (admissionId, payload) => {
  if (!admissionId) throw new Error('Admission ID is required')
  const response = await apiClient.post(
    `/nurse/admissions/${admissionId}/administer-medication`,
    payload
  )
  return response.data ?? response
}

export const getMedicationAdministrations = async (admissionId) => {
  if (!admissionId) throw new Error('Admission ID is required')
  const response = await apiClient.get(`/admission/${admissionId}/medication-administrations`)
  return response.data?.data ?? response.data ?? response
}

export const generateTreatmentBill = async (admissionId) => {
  if (!admissionId) throw new Error('Admission ID is required')
  const response = await apiClient.post(`/nurse/admissions/${admissionId}/generate-treatment-bill`)
  return response.data ?? response
}

export const scheduleMedicationDoses = async (admissionId, payload) => {
  if (!admissionId) throw new Error('Admission ID is required')
  const response = await apiClient.post(
    `/nurse/admissions/${admissionId}/schedule-medications`,
    payload
  )
  return response.data?.data ?? response.data ?? response
}

export { orderTreatmentConsumables, getTreatmentConsumables }

export default {
  getAdmissionMedicationAlerts,
  administerMedication,
  getMedicationAdministrations,
  generateTreatmentBill,
  scheduleMedicationDoses,
  orderTreatmentConsumables,
  getTreatmentConsumables,
}

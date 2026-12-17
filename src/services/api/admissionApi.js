import apiClient from './apiClient'

export const getAdmissions = async (params = {}) => {
  try {
    const response = await apiClient.get('/admission', { params })
    return response.data ?? []
  } catch (err) {
    console.error('admissionAPI: getAdmissions error', err)
    throw err
  }
}

export const getAdmissionHistory = async (params = {}) => {
  try {
    const response = await apiClient.get('/admission/history', { params })
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: getAdmissionHistory error', err)
    throw err
  }
}

export const getNursingStatistics = async (params = {}) => {
  try {
    const response = await apiClient.get('/admission/nursing-statistics', { params })
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: getNursingStatistics error', err)
    throw err
  }
}

export const getAdmissionsForConsultation = async (consultationId) => {
  try {
    const response = await apiClient.get(`/admission/consultation/${consultationId}`)
    return response.data ?? []
  } catch (err) {
    console.error('admissionAPI: getAdmissionsForConsultation error', err)
    throw err
  }
}

export const getAdmissionsByAntenatalId = async (antenatalId) => {
  try {
    const response = await apiClient.get(`/admission/antenatal/${antenatalId}`)
    return response.data ?? []
  } catch (err) {
    console.error('admissionAPI: getAdmissionsByAntenatalId error', err)
    throw err
  }
}

export const getAdmissionById = async (id) => {
  try {
    const response = await apiClient.get(`/admission/${id}`)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: getAdmissionById error', err)
    throw err
  }
}

export const getAdmissionByPatientId = async (patientId, params = {}) => {
  try {
    const response = await apiClient.get(`/admission/getAdmissionByPatientId/${patientId}`, {
      params,
      skipErrorToast: true,
    })
    return response.data ?? []
  } catch (err) {
    if (err?.response?.status === 404) {
      return []
    }
    throw err
  }
}

export const updateAdmission = async (id, updateData) => {
  try {
    const response = await apiClient.patch(`/admission/${id}`, updateData)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: updateAdmission error', err)
    throw err
  }
}

export const updateAdmissionCharges = async (id, admissions, suggestedWardId) => {
  try {
    const response = await apiClient.patch(`/admission/${id}/charges`, {
      admissions,
      ...(suggestedWardId !== undefined && { suggestedWardId }),
    })
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: updateAdmissionCharges error', err)
    throw err
  }
}

export const confirmAdmissionPlacement = async (id, { wardId, bedNumber, admissions } = {}) => {
  try {
    const response = await apiClient.patch(`/admission/${id}/placement`, {
      wardId,
      bedNumber,
      ...(admissions !== undefined && { admissions }),
    })
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: confirmAdmissionPlacement error', err)
    throw err
  }
}

export const confirmAdmission = async (id, {
  emergencyOverride = false,
  emergencyReason,
  wardId,
  bedNumber,
} = {}) => {
  try {
    const response = await apiClient.patch(`/admission/${id}/confirm`, {
      emergencyOverride,
      ...(emergencyReason && { emergencyReason }),
      ...(wardId && { wardId }),
      ...(bedNumber && { bedNumber }),
    })
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: confirmAdmission error', err)
    throw err
  }
}

export const cancelAdmission = async (id, cancellationData) => {
  try {
    const response = await apiClient.patch(`/admission/${id}/cancel`, cancellationData)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: cancelAdmission error', err)
    throw err
  }
}

export const getAdmissionFinancialStatus = async (id) => {
  const response = await apiClient.get(`/admission/${id}/financial-status`)
  return response.data?.data ?? response.data ?? null
}

export const dischargeAdmission = async (id, dischargeNotes, financialOverrideReason) => {
  try {
    const response = await apiClient.patch(`/admission/${id}/discharge`, {
      dischargeNotes,
      ...(financialOverrideReason ? { financialOverrideReason } : {}),
    })
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: dischargeAdmission error', err)
    throw err
  }
}

export const createAdmission = async (data, contextId, contextType = 'consultation') => {
  try {
    const requiredFields = ['reason']
    for (const field of requiredFields) {
      if (typeof data?.[field] !== 'string' || !data[field].trim()) {
        throw new Error(`Missing required field: ${field}`)
      }
    }
    const endpoint = contextType === 'antenatal'
      ? `/admission/antenatal/${contextId}`
      : `/admission/consultation/${contextId}`
    const response = await apiClient.post(endpoint, data)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: createAdmission error', err.response?.data || err.message, err)
    throw err
  }
}

export const deleteAdmission = async (id) => {
  try {
    const response = await apiClient.delete(`/admission/${id}`)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: deleteAdmission error', err)
    throw err
  }
}

export const createNurseReport = async (admissionId, payload) => {
  try {
    const response = await apiClient.post(`/admission/${admissionId}/reports`, payload)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: createNurseReport error', err)
    throw err
  }
}

export const getAdmissionSurgeryReports = async (admissionId) => {
  try {
    const response = await apiClient.get(`/admission/${admissionId}/surgeries`)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: getAdmissionSurgeryReports error', err)
    throw err
  }
}

export const createAdmissionSurgeryReport = async (admissionId, payload) => {
  try {
    const response = await apiClient.post(`/admission/${admissionId}/surgeries`, payload)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: createAdmissionSurgeryReport error', err)
    throw err
  }
}

export const updateAdmissionSurgeryReport = async (admissionId, reportId, payload) => {
  try {
    const response = await apiClient.patch(
      `/admission/${admissionId}/surgeries/${reportId}`,
      payload
    )
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: updateAdmissionSurgeryReport error', err)
    throw err
  }
}

export const getPendingBabyProfiles = async (patientId) => {
  try {
    const response = await apiClient.get(`/admission/pending-babies/${patientId}`)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: getPendingBabyProfiles error', err)
    throw err
  }
}

export const linkBabyToDependant = async (patientId, reportId, babyId, dependantId) => {
  try {
    const response = await apiClient.post(
      `/admission/pending-babies/${patientId}/${reportId}/${babyId}/link`,
      { dependantId }
    )
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: linkBabyToDependant error', err)
    throw err
  }
}

export const getNurseReports = async (admissionId) => {
  try {
    const response = await apiClient.get(`/admission/${admissionId}/reports`)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: getNurseReports error', err)
    throw err
  }
}

export const getAdmissionSummaryData = async (admissionId) => {
  try {
    const response = await apiClient.get(`/admission/${admissionId}/summary`)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: getAdmissionSummaryData error', err)
    throw err
  }
}

export const scheduleMedicationDoses = async (admissionId, payload) => {
  try {
    const response = await apiClient.post(`/admission/${admissionId}/schedule-medications`, payload)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: scheduleMedicationDoses error', err)
    throw err
  }
}

export default {
  getAdmissions,
  getAdmissionHistory,
  getNursingStatistics,
  getAdmissionsForConsultation,
  getAdmissionsByAntenatalId,
  getAdmissionById,
  getAdmissionByPatientId,
  updateAdmission,
  updateAdmissionCharges,
  confirmAdmission,
  confirmAdmissionPlacement,
  cancelAdmission,
  dischargeAdmission,
  getAdmissionFinancialStatus,
  createAdmission,
  deleteAdmission,
  createNurseReport,
  getAdmissionSurgeryReports,
  createAdmissionSurgeryReport,
  updateAdmissionSurgeryReport,
  getPendingBabyProfiles,
  linkBabyToDependant,
  getNurseReports,
  getAdmissionSummaryData,
  scheduleMedicationDoses,
}
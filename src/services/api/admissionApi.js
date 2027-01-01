import apiClient from './apiClient'

export const getAdmissions = async (params = {}, options = {}) => {
  try {
    const response = await apiClient.get('/admission', { params, ...options })
    return response.data ?? []
  } catch (err) {
    console.error('admissionAPI: getAdmissions error', err)
    throw err
  }
}

/** Keeps itself quiet: the menu asks for it in the background. */
export const getAdmittedCount = async () => {
  const response = await apiClient.get('/admission/admitted-count', { background: true, skipErrorToast: true })
  return response.data?.data?.count ?? 0
}

export const getAdmittedNow = async () => {
  const response = await apiClient.get('/admission/admitted-now', { skipErrorToast: true })
  return response.data?.data ?? []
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

export const getNurseReports = async (admissionId) => {
  try {
    const response = await apiClient.get(`/admission/${admissionId}/reports`)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: getNurseReports error', err)
    throw err
  }
}

export const generateNurseReport = async (admissionId, payload) => {
  try {
    const response = await apiClient.post(`/admission/${admissionId}/reports/generate`, payload)
    return response.data ?? {}
  } catch (err) {
    console.error('admissionAPI: generateNurseReport error', err)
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

// Medical Director / Super Admin: approve admitting a patient who has not paid (the cashier asks them in person).
export const approvePaymentWaiver = async (id, reason) => {
  const response = await apiClient.post(`/admission/${id}/payment-waiver`, { reason })
  return response.data ?? {}
}

export const withdrawPaymentWaiver = async (id) => {
  const response = await apiClient.delete(`/admission/${id}/payment-waiver`)
  return response.data ?? {}
}

// Patients waiting for a bed, for the approvals page.
export const getAdmissionsAwaitingPayment = async () => {
  const response = await apiClient.get('/admission/awaiting-payment')
  return response.data?.data ?? response.data ?? []
}

// Past admit-without-payment decisions (approved or withdrawn), for the approvals history.
export const getPaymentWaiverHistory = async () => {
  const response = await apiClient.get('/admission/payment-waivers/history')
  return response.data?.data ?? response.data ?? []
}

// Discharge with money still owed: the ward asks, the Medical Director / Super Admin decides.
export const requestDischargeApproval = async (id, reason) => {
  const response = await apiClient.post(`/admission/${id}/discharge-approval`, { reason })
  return response.data?.data ?? response.data ?? {}
}

export const decideDischargeApproval = async (id, { decision, amount, note }) => {
  const response = await apiClient.patch(`/admission/${id}/discharge-approval`, { decision, amount, note })
  return response.data ?? {}
}

export const getDischargeApprovals = async (view = 'pending') => {
  const response = await apiClient.get('/admission/discharge-approvals', { params: { view } })
  return response.data?.data ?? response.data ?? []
}

// Patients who were discharged and still owe, with their balance today.
export const getDischargedOwing = async () => {
  const response = await apiClient.get('/admission/discharged-owing', { skipErrorToast: true })
  return response.data?.data ?? response.data ?? []
}

/** When billing by hand can start on a procedure stay, and whether it already has. */
export const getManualBilling = async (id) => {
  const response = await apiClient.get(`/admission/${id}/manual-billing`)
  return response.data?.data ?? response.data
}

export const startManualBilling = async (id, reason) => {
  const response = await apiClient.post(`/admission/${id}/manual-billing`, { reason })
  return response.data?.data ?? response.data
}

/** Super Admin only: the procedure fee covers the patient again from now on. */
export const stopManualBilling = async (id, reason) => {
  const response = await apiClient.delete(`/admission/${id}/manual-billing`, { data: { reason } })
  return response.data?.data ?? response.data
}

export const transferAdmissionWard = async (id, { wardId, bedNumber, reason } = {}) => {
  const response = await apiClient.patch(`/admission/${id}/transfer`, { wardId, bedNumber, reason })
  return response.data ?? {}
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
  getNurseReports,
  generateNurseReport,
  getAdmissionSummaryData,
  scheduleMedicationDoses,
  approvePaymentWaiver,
  withdrawPaymentWaiver,
  getAdmissionsAwaitingPayment,
  getPaymentWaiverHistory,
  requestDischargeApproval,
  decideDischargeApproval,
  getDischargeApprovals,
  getDischargedOwing,
  getManualBilling,
  startManualBilling,
  stopManualBilling,
  transferAdmissionWard,
}
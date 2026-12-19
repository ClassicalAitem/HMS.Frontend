import apiClient from './apiClient';

export const transferPatientToDependant = async ({
  patientId,
  guardianPatientId,
  relationshipType,
}) => {
  const response = await apiClient.post('/profile-transfer/patient-to-dependant', {
    patientId,
    guardianPatientId,
    relationshipType,
  });
  return response.data?.data;
};

export const transferDependantToPatient = async ({ dependantId, phone }) => {
  const response = await apiClient.post('/profile-transfer/dependant-to-patient', {
    dependantId,
    phone,
  });
  return response.data?.data;
};

export const swapPrincipal = async ({ patientId, dependantId, phone, relationshipType }) => {
  const response = await apiClient.post(
    '/profile-transfer/swap-principal',
    { patientId, dependantId, phone, relationshipType },
    // Moving a whole family's records can take longer than the default 30s.
    { timeout: 120000 },
  );
  return response.data?.data;
};

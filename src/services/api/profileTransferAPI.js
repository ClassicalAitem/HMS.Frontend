import apiClient from './apiClient';

export const swapPrincipal = async ({ patientId, dependantId, phone, relationshipType }) => {
  const response = await apiClient.post(
    '/profile-transfer/swap-principal',
    { patientId, dependantId, phone, relationshipType },
    // Moving a whole family's records can take longer than the default 30s.
    { timeout: 120000 },
  );
  return response.data?.data;
};

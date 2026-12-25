import apiClient from '@/services/api/apiClient';

export const formatNigeriaTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

/** Lets the other departments see who has the patient. Opening the page never waits for this. */
export const markPatientOpened = (subjectType, subjectId) => {
  if (!subjectId) return;
  apiClient
    .post('/patient/queue/opened', { subjectType, subjectId }, { skipErrorToast: true })
    .catch((error) => console.warn('Could not note that the patient was opened', error));
};

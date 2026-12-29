import { useEffect, useState } from 'react';
import useDischargeLock from '@/hooks/useDischargeLock';
import { getAdmissionById } from '@/services/api/admissionApi';

/**
 * The discharge lock for a page that only knows the admission's id, or holds a copy that may be old.
 * If the admission cannot be loaded the page stays open, and the server still refuses late changes.
 */
const useAdmissionLock = (admissionId) => {
  const [admission, setAdmission] = useState(null);
  const [isChecking, setIsChecking] = useState(Boolean(admissionId));

  useEffect(() => {
    setAdmission(null);
    setIsChecking(Boolean(admissionId));
    if (!admissionId) return undefined;
    let active = true;
    getAdmissionById(admissionId)
      .then((response) => { if (active) setAdmission(response?.data ?? response); })
      .catch(() => {})
      .finally(() => { if (active) setIsChecking(false); });
    return () => { active = false; };
  }, [admissionId]);

  return { ...useDischargeLock(admission), admission, isChecking };
};

export default useAdmissionLock;

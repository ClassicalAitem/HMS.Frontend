import { useEffect, useMemo, useState } from 'react';
import { getAllWards } from '@/services/api/wardAPI';

const isWardId = (value) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(String(value || ''));

const getWardList = (response) => {
  const data = response?.data?.data ?? response?.data ?? response;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.wards)) return data.wards;
  return [];
};

const useAdmissionWardName = (admission) => {
  const wardId = typeof admission?.wardId === 'object'
    ? admission.wardId?.id || admission.wardId?._id
    : admission?.wardId;
  const wardValue = typeof admission?.ward === 'object'
    ? admission.ward?.name || admission.ward?.wardName
    : admission?.ward;
  const fallbackName = [
    admission?.wardName,
    typeof admission?.wardId === 'object'
      ? admission.wardId?.name || admission.wardId?.wardName
      : null,
    wardValue,
  ].find((value) => value && !isWardId(value));
  const identifier = wardId || admission?.ward;
  const [wardsById, setWardsById] = useState({});

  useEffect(() => {
    if (!identifier) return undefined;
    let active = true;
    getAllWards()
      .then((response) => {
        const wardMap = Object.fromEntries(
          getWardList(response)
            .filter((ward) => ward?.id || ward?._id)
            .map((ward) => [String(ward.id || ward._id), ward.name])
        );
        if (active) setWardsById(wardMap);
      })
      .catch((error) => {
        console.error('Failed to resolve admission ward name', error);
      });
    return () => {
      active = false;
    };
  }, [identifier]);

  return useMemo(() => {
    if (!identifier) return fallbackName || 'Ward not assigned';
    const wardName = wardsById[String(identifier)];
    if (wardName) return wardName;
    if (fallbackName) return fallbackName;
    return isWardId(identifier) ? 'Ward name unavailable' : identifier;
  }, [fallbackName, identifier, wardsById]);
};

export default useAdmissionWardName;

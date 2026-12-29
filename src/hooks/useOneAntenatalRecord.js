import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { getAnteNatalRecordByPatientId, unwrapAnteNatalRecords } from '@/services/api/anteNatalAPI';

/**
 * Each person has one antenatal record. On the form for a new one, this calls `onExists` with the
 * record they already have, before anyone types into a form that cannot be saved.
 */
const useOneAntenatalRecord = ({ patientId, dependantId, isNew, onExists }) => {
  const openExisting = useRef(onExists);
  openExisting.current = onExists;

  useEffect(() => {
    if (!isNew || !patientId) return undefined;
    let current = true;
    getAnteNatalRecordByPatientId(patientId)
      .then((response) => {
        const [record] = unwrapAnteNatalRecords(response, { isViewingDependant: Boolean(dependantId), dependantId });
        if (!current || !record) return;
        toast('This patient already has an antenatal record, so it was opened for you.', { id: 'antenatal-exists' });
        openExisting.current(record);
      })
      // The server checks again when the form is saved
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [patientId, dependantId, isNew]);
};

export default useOneAntenatalRecord;

import { useCallback, useEffect, useMemo, useState } from 'react';
import { activeCardOf } from '@/constants/cardTypes';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { clearPatientsError, fetchPatientById } from '@/store/slices/patientsSlice';
import { getErrorMessage } from '@/utils/errorHandler';
import { getConsultations } from '@/services/api/consultationAPI';
import { getAllAppointments } from '@/services/api/appointmentsAPI';
import { getAnteNatalRecordByPatientId, unwrapAnteNatalRecords } from '@/services/api/anteNatalAPI';
import { getLatestVital, getVitalsByPatient, normalizeVitalsResponse } from '@/services/api/vitalsAPI';
import { getAdmissionByPatientId } from '@/services/api/admissionApi';
import { getLabResults } from '@/services/api/labResultsAPI';
import { getDependantById } from '@/services/api/dependantAPI';
import { belongsToSubject, newestFirst, toList } from '@/utils/patientBills';

const EMPTY_RECORDS = {
  consultations: [],
  appointments: [],
  antenatal: [],
  admissions: [],
  labResults: [],
  latestVital: null,
};

const appointmentTime = (item) =>
  new Date(`${item.appointmentDate || ''} ${item.appointmentTime || ''}`).getTime() ||
  new Date(item.appointmentDate || 0).getTime() ||
  0;

/**
 * The person a details page is about (a patient, or a dependant when the address has dependantId)
 * and their clinical records (skipped with withRecords: false). Admissions and lab results are only fetched for pages that show them.
 */
const usePatientProfile = ({ listPath, withRecords = true, withAdmissions = false, withLabResults = false }) => {
  const { patientId } = useParams();
  const { state: routeState, search } = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { currentPatient, isLoading, error } = useAppSelector((state) => state.patients);

  const dependantId = routeState?.dependantId || new URLSearchParams(search).get('dependantId') || null;
  const dependantSnapshot = routeState?.dependantSnapshot || null;
  const isDependant = Boolean(dependantId);

  // The store may still hold the previously opened patient
  const loadedPatient = currentPatient && String(currentPatient.id) === String(patientId) ? currentPatient : null;
  // The store empties itself while it refreshes, so the last copy is kept on screen meanwhile
  const [keptPatient, setKeptPatient] = useState(null);
  const kept = String(keptPatient?.id) === String(patientId) ? keptPatient : null;
  const patient = loadedPatient || kept || routeState?.patientSnapshot || null;

  useEffect(() => {
    if (loadedPatient) setKeptPatient(loadedPatient);
  }, [loadedPatient]);

  const [requestedId, setRequestedId] = useState(null);
  const [fetchedDependant, setFetchedDependant] = useState(null);
  const [records, setRecords] = useState(EMPTY_RECORDS);
  const [recordsLoading, setRecordsLoading] = useState(true);

  const refresh = useCallback(() => {
    if (patientId) dispatch(fetchPatientById(patientId));
  }, [dispatch, patientId]);

  useEffect(() => {
    refresh();
    setRequestedId(patientId);
  }, [refresh, patientId]);

  useEffect(() => {
    if (!error) return;
    toast.error(getErrorMessage(error));
    dispatch(clearPatientsError());
    navigate(listPath);
  }, [error, dispatch, navigate, listPath]);

  const loadDependant = useCallback(async () => {
    if (!dependantId) return null;
    try {
      const response = await getDependantById(dependantId);
      const body = response?.data?.data ?? response?.data;
      const found = body?.dependant || body;
      return found?.firstName ? found : null;
    } catch {
      return null;
    }
  }, [dependantId]);

  useEffect(() => {
    if (!loadedPatient) return undefined;
    let current = true;
    loadDependant().then((found) => current && setFetchedDependant(found));
    return () => {
      current = false;
    };
    // Reloaded with the patient, so an edited dependant shows its new details
  }, [loadDependant, loadedPatient]);

  useEffect(() => {
    if (!patientId || !withRecords) return undefined;
    let current = true;
    setRecordsLoading(true);
    setRecords(EMPTY_RECORDS);

    const load = async () => {
      const [consultations, appointments, vitals, antenatal, admissions, labResults] = await Promise.allSettled([
        getConsultations({ patientId }),
        getAllAppointments({ patientId }),
        getVitalsByPatient(patientId),
        getAnteNatalRecordByPatientId(patientId),
        withAdmissions ? getAdmissionByPatientId(patientId, dependantId ? { dependantId } : {}) : [],
        withLabResults ? getLabResults({ patientId }) : [],
      ]);
      if (!current) return;

      const pick = (result, key) =>
        result.status === 'fulfilled'
          ? toList(result.value, key).filter((record) => belongsToSubject(record, dependantId))
          : [];
      setRecords({
        consultations: newestFirst(pick(consultations, 'consultations')),
        appointments: pick(appointments, 'appointments').sort((a, b) => appointmentTime(b) - appointmentTime(a)),
        antenatal:
          antenatal.status === 'fulfilled'
            ? unwrapAnteNatalRecords(antenatal.value, { isViewingDependant: isDependant, dependantId })
            : [],
        admissions: newestFirst(pick(admissions, 'admissions')),
        labResults: newestFirst(pick(labResults, 'labResults')),
        latestVital:
          vitals.status === 'fulfilled'
            ? getLatestVital(
                normalizeVitalsResponse(vitals.value).filter((vital) => belongsToSubject(vital, dependantId))
              )
            : null,
      });
      setRecordsLoading(false);
    };
    load();
    return () => {
      current = false;
    };
  }, [patientId, dependantId, isDependant, withRecords, withAdmissions, withLabResults]);

  /** Everything about the person on the page. A dependant borrows contact details from the guardian. */
  const subject = useMemo(() => {
    const guardian = patient || {};
    if (!isDependant) {
      return {
        ...guardian,
        id: guardian.id || patientId,
        fullName: [guardian.firstName, guardian.lastName].filter(Boolean).join(' ') || guardian.name || 'Unknown',
        phone: guardian.phone || guardian.phoneNumber,
        hmos: (guardian.hmos || []).filter((hmo) => !hmo.dependantId),
      };
    }
    const listed = (guardian.dependants || []).find((item) => String(item.id || item._id) === String(dependantId));
    const fetched = String(fetchedDependant?.id) === String(dependantId) ? fetchedDependant : null;
    const dependant = fetched || listed || dependantSnapshot || {};
    return {
      ...guardian,
      id: dependant.id || dependantId,
      firstName: dependant.firstName,
      lastName: dependant.lastName,
      middleName: dependant.middleName,
      fullName: [dependant.firstName, dependant.lastName].filter(Boolean).join(' ') || 'Dependant',
      dob: dependant.dob || dependant.dateOfBirth || dependant.birthDate,
      // Never the guardian's: age is only trusted when it is the dependant's own
      dateOfBirth: undefined,
      birthDate: undefined,
      age: dependant.age,
      gender: dependant.gender,
      phone: dependant.phone || guardian.phone || guardian.phoneNumber,
      hospitalId: dependant.hospitalId || guardian.hospitalId,
      photo: dependant.photo,
      profilePicture: dependant.profilePicture,
      consultationType: dependant.consultationType,
      status: dependant.status || 'Unknown',
      statusSenderName: dependant.statusSenderName,
      statusUser: dependant.statusUser,
      createdAt: dependant.createdAt,
      updatedAt: dependant.updatedAt,
      relationshipType: dependant.relationshipType,
      cardType: activeCardOf(dependant, guardian),
      cardTypes: dependant.cardTypes || (dependant.cardType ? [dependant.cardType] : guardian.cardTypes),
      individualCardType: dependant.cardType || null,
      familyName: dependant.familyName || guardian.familyName,
      companyName: dependant.companyName || guardian.companyName,
      hmos: (guardian.hmos || []).filter((hmo) => String(hmo.dependantId) === String(dependantId)),
      dependants: [],
    };
  }, [patient, patientId, isDependant, dependantId, dependantSnapshot, fetchedDependant]);

  const updateAppointmentStatus = useCallback((updated) => {
    const idOf = (item) => item?.id || item?._id || item?.appointmentId;
    setRecords((previous) => ({
      ...previous,
      appointments: previous.appointments.map((item) =>
        idOf(item) === idOf(updated) ? { ...item, status: updated?.status } : item
      ),
    }));
  }, []);

  /** Takes one record off the page after it was deleted. `list` is a key of the records, such as consultations. */
  const removeRecord = useCallback((list, id) => {
    setRecords((previous) => ({
      ...previous,
      [list]: previous[list].filter((item) => (item.id || item._id) !== id),
    }));
  }, []);

  return {
    patientId,
    dependantId,
    isDependant,
    patient,
    subject,
    records,
    recordsLoading,
    notFound: !patient && !isLoading && requestedId === patientId,
    refresh,
    updateAppointmentStatus,
    removeRecord,
  };
};

export default usePatientProfile;

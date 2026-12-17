/* eslint-disable no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { FrontdeskLayout } from '@/layouts/frontdesk';
import { EditPatientModal, AddHmoModal, EditHmoModal, AddDependantModal, EditDependantModal, NurseActionModal, CashierActionModal } from '@/components/modals';
import SendToHmoModal from '@/components/modals/SendToHmoModal';
import PharmacyActionModal from '@/components/modals/PharmacyActionModal';
import LabActionModal from '@/components/modals/labActionModal';
import DoctorActionModal from '@/components/modals/doctorActionModal';
import { PATIENT_STATUS } from '@/constants/patientStatus';
import CreateBillModal from '@/components/modals/CreateBillModal';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { fetchPatientById, clearPatientsError } from '../../../store/slices/patientsSlice';
import toast from 'react-hot-toast';
import { getErrorMessage } from '@/utils/errorHandler';
// Icons and utilities now handled within extracted components
import PatientPageHeader from '@/components/frontdesk/patients/PatientPageHeader';
import PatientIdentificationCard from '@/components/frontdesk/patients/PatientIdentificationCard';
import GeneralInfoCard from '@/components/frontdesk/patients/GeneralInfoCard';
import AdditionalInfoCard from '@/components/frontdesk/patients/AdditionalInfoCard';
import HmoDependantsSection  from '@/components/frontdesk/patients/HmoDependantsSection';
import PatientBillsHistory from '@/components/frontdesk/patients/PatientBillsHistory';
import AdditionalInformationCard from '@/components/frontdesk/patients/AdditionalInformationCard';
import ActionButtons from '@/components/frontdesk/patients/ActionButtons';
import SendPatientModal from '@/components/modals/SendPatientModal';
import PatientDetailsCard from '@/components/common/PatientDetailsCard';
import KolakLoader from '@/components/common/KolakLoader';
import CurrentVitalsCard from '@/components/doctor/patient/CurrentVitalsCard';
import { AppointmentDetailsModal } from '@/components/modals';
import { getConsultations } from '@/services/api/consultationAPI';
import { getAnteNatalRecordByPatientId, unwrapAnteNatalRecords } from '@/services/api/anteNatalAPI';
import { getPrescriptionByPatientId } from '@/services/api/prescriptionsAPI';
import { getAllAppointments } from '@/services/api/appointmentsAPI';
import {
  getVitalsByPatient,
  getLatestVital,
  normalizeVitalsResponse,
} from '@/services/api/vitalsAPI';
import { formatNigeriaDate, formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import { getDependantById } from '@/services/api/dependantAPI';
import ViewPatientModal from '@/components/frontdesk/modal/ViewPatientModal';
import { ConsultationDetailModal, AntenatalDetailModal } from '@/components/modals';
import { getPendingBabyProfiles, linkBabyToDependant } from '@/services/api/admissionApi';

const PatientDetails = () => {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { currentPatient, isLoading, error } = useAppSelector((state) => state.patients);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddHmoOpen, setIsAddHmoOpen] = useState(false);
  const [hmoTargetDependantId, setHmoTargetDependantId] = useState(null);
  const [isEditHmoOpen, setIsEditHmoOpen] = useState(false);
  const [isAddDependantOpen, setIsAddDependantOpen] = useState(false);
  const [pendingBabyProfiles, setPendingBabyProfiles] = useState([]);
  const [pendingBabyProfilesLoading, setPendingBabyProfilesLoading] = useState(false);
  const [selectedPendingBaby, setSelectedPendingBaby] = useState(null);
  const [isEditDependantOpen, setIsEditDependantOpen] = useState(false);
  const [isSendToCashierOpen, setIsSendToCashierOpen] = useState(false);
  const [isCreateBillOpen, setIsCreateBillOpen] = useState(false);
  const [isSendToHmoOpen, setIsSendToHmoOpen] = useState(false);
  const location = useLocation();
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const queryDependantId = searchParams.get('dependantId');
  const dependantId = location?.state?.dependantId || queryDependantId || null;
  const dependantSnapshot = location?.state?.dependantSnapshot || null;
  const isViewingDependant = !!dependantId;
  const [consultations, setConsultations] = useState([]);
  const [consultationsLoading, setConsultationsLoading] = useState(true);
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [antenatalRecords, setAntenatalRecords] = useState([]);
  const [antenatalLoading, setAntenatalLoading] = useState(true);
  const [selectedAntenatal, setSelectedAntenatal] = useState(null);
  const [prescriptionsByConsultation, setPrescriptionsByConsultation] = useState({});
  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState(null);
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [latestVital, setLatestVital] = useState(null);
  const [vitalsLoading, setVitalsLoading] = useState(true);



    // Prefer snapshot passed from Incoming; fallback to store
    const snapshot = location?.state?.patientSnapshot || null;
    const patient = currentPatient || snapshot || null;

    const loadPendingBabyProfiles = React.useCallback(async () => {
      if (!patientId || isViewingDependant) {
        setPendingBabyProfiles([]);
        setPendingBabyProfilesLoading(false);
        return;
      }

      setPendingBabyProfilesLoading(true);
      try {
        const response = await getPendingBabyProfiles(patientId);
        const records = response?.data?.data ?? response?.data ?? response;
        setPendingBabyProfiles(Array.isArray(records) ? records : []);
      } catch (loadError) {
        console.error('PatientDetails: pending baby profiles load error', loadError);
        toast.error(loadError?.response?.data?.message || loadError?.message || 'Failed to load pending baby profiles');
      } finally {
        setPendingBabyProfilesLoading(false);
      }
    }, [patientId, isViewingDependant]);

    useEffect(() => {
      loadPendingBabyProfiles();
    }, [loadPendingBabyProfiles]);

    const initialBabyDependant = useMemo(() => {
      if (!selectedPendingBaby) return null;
      const deliveryTime = selectedPendingBaby.baby?.deliveryTime || '';
      return {
        firstName: selectedPendingBaby.pendingName,
        middleName: '',
        lastName: selectedPendingBaby.motherLastName || patient?.lastName || '',
        dob: deliveryTime.includes('T') ? deliveryTime.split('T')[0] : deliveryTime,
        gender: ['male', 'female', 'other'].includes(selectedPendingBaby.baby?.sex)
          ? selectedPendingBaby.baby.sex
          : '',
        relationshipType: 'child',
      };
    }, [patient?.lastName, selectedPendingBaby]);
  
     const filterSubjectRecords = (items) => {
      if (!Array.isArray(items)) return [];
      return items.filter((item) => (
        isViewingDependant && dependantId ? item?.dependantId === dependantId : !item?.dependantId
      ));
    };
  
    const [subject, setSubject] = useState(null);
    const [subjectLoading, setSubjectLoading] = useState(true);

    useEffect(() => {
      let mounted = true;
      const loadClinicalData = async () => {
        if (!patientId) return;
        setConsultationsLoading(true);
        setAntenatalLoading(true);
        setAppointmentsLoading(true);
        setVitalsLoading(true);
        const [consultationResult, appointmentResult, vitalResult, antenatalResult] = await Promise.allSettled([
          getConsultations({ patientId }),
          getAllAppointments({ patientId }),
          getVitalsByPatient(patientId),
          getAnteNatalRecordByPatientId(patientId),
        ]);

        if (!mounted) return;
        if (consultationResult.status === 'fulfilled') {
          const raw = consultationResult.value?.data?.data ?? consultationResult.value?.data ?? consultationResult.value ?? [];
          const list = Array.isArray(raw) ? raw : raw?.consultations ?? [];
          const scoped = list.filter((item) => (isViewingDependant ? item.dependantId === dependantId : !item.dependantId));
          setConsultations([...scoped].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
        } else setConsultations([]);
        setConsultationsLoading(false);

        if (appointmentResult.status === 'fulfilled') {
          const raw = appointmentResult.value?.data?.data ?? appointmentResult.value?.data ?? appointmentResult.value ?? [];
          const list = Array.isArray(raw) ? raw : raw?.appointments ?? [];
          const scoped = list.filter((item) => (isViewingDependant ? item.dependantId === dependantId : !item.dependantId));
          setAppointments([...scoped].sort((a, b) => new Date(`${b.appointmentDate || ''} ${b.appointmentTime || ''}`) - new Date(`${a.appointmentDate || ''} ${a.appointmentTime || ''}`)));
        } else setAppointments([]);
        setAppointmentsLoading(false);

        if (vitalResult.status === 'fulfilled') {
          const vitals = normalizeVitalsResponse(vitalResult.value).filter((item) => (isViewingDependant ? item.dependantId === dependantId : !item.dependantId));
          setLatestVital(getLatestVital(vitals));
        } else setLatestVital(null);
        setVitalsLoading(false);

        if (antenatalResult.status === 'fulfilled') {
          setAntenatalRecords(unwrapAnteNatalRecords(antenatalResult.value, { isViewingDependant, dependantId }));
        } else setAntenatalRecords([]);
        setAntenatalLoading(false);
      };
      loadClinicalData();
      return () => { mounted = false; };
    }, [patientId, isViewingDependant, dependantId]);

    useEffect(() => {
      let mounted = true;
      const loadPrescriptions = async () => {
        if (!consultations.length) {
          if (mounted) setPrescriptionsByConsultation({});
          return;
        }

        try {
          const res = await getPrescriptionByPatientId(patientId);
          const raw = res?.data ?? res ?? [];
          const allPrescriptions = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
          
          const grouped = {};
          allPrescriptions.forEach((p) => {
            if (p.consultationId) {
              if (!grouped[p.consultationId]) grouped[p.consultationId] = [];
              grouped[p.consultationId].push(p);
            }
          });

          consultations.forEach((c) => {
            if (!grouped[c.id]) grouped[c.id] = [];
          });

          if (mounted) setPrescriptionsByConsultation(grouped);
        } catch (err) {
          if (mounted) {
            const fallbackGroup = {};
            consultations.forEach((c) => { fallbackGroup[c.id] = []; });
            setPrescriptionsByConsultation(fallbackGroup);
          }
        }
      };
      
      loadPrescriptions();
      return () => { mounted = false; };
    }, [consultations, patientId]);
  
    useEffect(() => {
      let mounted = true;
      const loadSubject = async () => {
        try {
          setSubjectLoading(true);
          if (isViewingDependant && dependantId) {
            try {
              const res = await getDependantById(dependantId);
              const dep = res?.data?.data?.dependant || res?.data?.dependant || dependantSnapshot;
              if (mounted) setSubject(dep || dependantSnapshot);
            } catch {
              if (mounted) {
                const fromPatient = (patient?.dependants || []).find((d) => String(d.id || d._id) === String(dependantId));
                setSubject(fromPatient || dependantSnapshot);
              }
            }
          } else {
            if (mounted) setSubject(patient);
          }
        } finally {
          if (mounted) setSubjectLoading(false);
        }
      };
      loadSubject();
      return () => { mounted = false; };
    }, [isViewingDependant, dependantId, dependantSnapshot, patient]);
  
     const summarySubject = useMemo(() => {
      const guardian = patient || {};
  
      if (!isViewingDependant) {
        return {
          id: guardian.id,
          fullName: `${guardian.firstName || ''} ${guardian.lastName || ''}`.trim() || guardian.name || 'Unknown',
          gender: guardian.gender,
          phone: guardian.phone || guardian.phoneNumber,
          hospitalId: guardian.hospitalId,
          status: guardian.status,
          statusSenderName: guardian.statusSenderName,
          statusUser: guardian.statusUser,
          updatedAt: guardian.updatedAt,
          hmos: Array.isArray(guardian.hmos) ? guardian.hmos.filter((h) => !h.dependantId) : [],
          relationshipType: null,
        };
      }
  
      const dep = subject || dependantSnapshot || {};
  
      // Dependants don't carry their own hmos — pull them out of the guardian's list
      const ownHmos = Array.isArray(guardian.hmos)
        ? guardian.hmos.filter(h => h.dependantId === (dep.id || dependantId))
        : [];
  
      return {
        id: dep.id || dependantId,
        fullName: `${dep.firstName || ''} ${dep.lastName || ''}`.trim() || 'Dependant',
        gender: dep.gender || '—',
        dob: dep.dob || dep.dateOfBirth || dep.birthDate,
        // Dependants don't carry their own phone in this schema — fall back to guardian's
        phone: dep.phone || guardian.phone || guardian.phoneNumber,
        // Hospital ID always belongs to the parent/guardian patient record
        hospitalId: guardian.hospitalId,
        status: dep.status || dependantSnapshot?.status || 'Unknown',
        statusSenderName: dep.statusSenderName || dependantSnapshot?.statusSenderName,
        statusUser: dep.statusUser || dependantSnapshot?.statusUser,
        updatedAt: dep.updatedAt || dependantSnapshot?.updatedAt,
        hmos: ownHmos,
        relationshipType: dep.relationshipType || dependantSnapshot?.relationshipType,
      };
    }, [isViewingDependant, subject, dependantSnapshot, patient, dependantId]);

    const displayPatient = useMemo(() => {
  if (!isViewingDependant) return patient;

  const guardian = patient || {};
  const dep = subject || dependantSnapshot || {};

  return {
    ...guardian, // fallback for fields dependants don't own: phone, email, address, nextOfKin, bloodGroup, maritalStatus, occupation, etc.
    id: dep.id || dependantId,
    firstName: dep.firstName,
    lastName: dep.lastName,
    cardType: dep.cardType || guardian.cardType,
    cardTypes: dep.cardTypes || (dep.cardType ? [dep.cardType] : guardian.cardTypes),
    individualCardType: dep.cardType || null,
    familyName: dep.familyName || guardian.familyName,
    companyName: dep.companyName || guardian.companyName,
    middleName: dep.middleName,
    dob: dep.dob,
    gender: dep.gender,
    status: dep.status || dependantSnapshot?.status,
    statusSenderName: dep.statusSenderName || dependantSnapshot?.statusSenderName,
    statusUser: dep.statusUser || dependantSnapshot?.statusUser,
    updatedAt: dep.updatedAt || dependantSnapshot?.updatedAt,
    relationshipType: dep.relationshipType || dependantSnapshot?.relationshipType,
    hospitalId: guardian.hospitalId, // ← stays the guardian's, as you asked
    hmos: Array.isArray(guardian.hmos)
      ? guardian.hmos.filter((h) => h.dependantId === (dep.id || dependantId))
      : [],
    dependants: [], // avoid showing the guardian's other dependants while viewing one specific dependant
  };
}, [isViewingDependant, patient, subject, dependantSnapshot, dependantId]);
  

  // Fetch patient data from backend
  useEffect(() => {
    if (patientId) {
      console.log('🔄 PatientDetails: Fetching patient by ID:', patientId);
      dispatch(fetchPatientById(patientId));
    }
  }, [patientId, dispatch]);

  // Show error toast if there's an error
  useEffect(() => {
    if (error) {
      toast.error(getErrorMessage(error));
      dispatch(clearPatientsError());
      // Redirect to patients list on error
      navigate('/frontdesk/patients');
    }
  }, [error, dispatch, navigate]);

  // Only redirect on error, not on missing patient (let the component handle it)
  // The component will show "Patient not found" message instead of redirecting

  const handleEditPatient = (updatedData) => {
    console.log('✅ PatientDetails: Patient updated successfully:', updatedData);
    // The modal already handles the update via Redux
    // We can refresh the patient data here if needed
    if (patientId) {
      dispatch(fetchPatientById(patientId));
    }
    setIsEditModalOpen(false);
  };

  const handleDeleteHmo = async (hmo) => {
    if (!window.confirm(`Are you sure you want to delete HMO plan ${hmo.provider}?`)) return;
    try {
      const { deleteHmo } = await import('@/services/api/hmoAPI');
      const promise = deleteHmo(hmo.id);
      toast.promise(promise, {
        loading: 'Deleting HMO...',
        success: 'HMO deleted successfully',
        error: 'Failed to delete HMO',
      });
      await promise;
      if (patientId) dispatch(fetchPatientById(patientId));
    } catch (error) {
      console.error(error);
    }
  };

  // Removed unused helpers to keep file lean

  // Debug logging
  console.log('🔍 PatientDetails: Component render state:', {
    isLoading,
    currentPatient: currentPatient ? 'Present' : 'Missing',
    error,
    patientId
  });

  const isTransitionLoading = isLoading || (currentPatient && String(currentPatient.id) !== String(patientId));
  const patientCardTypes = Array.isArray(patient?.cardTypes)
    ? patient.cardTypes
    : String(patient?.cardTypes || patient?.cardType || '').split(',').map((type) => type.trim());
  const canRegisterDependants = patientCardTypes.some((type) => ['family', 'company'].includes(type));

  // Loading handled via Skeleton overlays; do not early return.

  // Show error state or redirect if no patient (only when not loading)
  if (!currentPatient && !isTransitionLoading) {
    return (
      <FrontdeskLayout>
        <div className="flex justify-center items-center flex-1 h-full min-h-[50vh]">
          <div className="text-center">
            <p className="text-base-content/70">Patient not found</p>
            <p className="text-sm text-base-content/50 mt-2">Patient ID: {patientId}</p>
            <button
              onClick={() => navigate('/frontdesk/patients')}
              className="btn btn-primary mt-4"
            >
              Back to Patients
            </button>
          </div>
        </div>
      </FrontdeskLayout>
    );
  }

  return (
    <FrontdeskLayout>
      {isTransitionLoading && <KolakLoader fullscreen />}

      {/* Page Header */}
      <PatientPageHeader
        onEdit={() => (isViewingDependant ? setIsEditDependantOpen(true) : setIsEditModalOpen(true))}
        onClose={() => navigate('/frontdesk/patients')}
      />

      {/* Patient Information */}
      <div className="space-y-6">
        <div className="space-y-6">
           
            <PatientDetailsCard
              patient={displayPatient}
              summarySubject={summarySubject}
              isViewingDependant={isViewingDependant}
            />

            <CurrentVitalsCard
              patient={summarySubject}
              latest={latestVital}
              loading={vitalsLoading}
              buttonHidden
            />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-start">
           <SendPatientModal
              patientId={patient?.id || patientId}
              patient={displayPatient}
              onUpdated={() => navigate('/frontdesk/dashboard')}
              allowedRoles={['nurse', 'doctor', 'medical-director', 'pharmacist', 'medical-laboratory', 'labtechnician', 'cashier', 'hmo']}
              defaultDependantId={isViewingDependant ? dependantId : null}
              defaultDependantLabel={summarySubject?.fullName}
              lockSubject={isViewingDependant}
            />
            <ViewPatientModal patientId={patient?.id || patientId} patient={patient} />
          </div>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-base-content">Consultations</h2>
              {consultationsLoading ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, index) => <div key={index} className="skeleton h-28 w-full rounded-lg" />)}
                </div>
              ) : consultations.length === 0 ? (
                <div className="rounded-lg border border-dashed border-base-300 py-8 text-center text-sm text-base-content/50">No consultations found.</div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {consultations.map((consultation) => (
                    <button
                      key={consultation.id}
                      type="button"
                      onClick={() => setSelectedConsultation({ ...consultation, prescriptions: prescriptionsByConsultation[consultation.id] || [] })}
                      className="rounded-lg border border-base-300 bg-base-100 p-4 text-left transition-colors hover:border-primary/50 hover:bg-base-200/60"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="badge badge-primary badge-sm">Consultation</span>
                        <span className="text-xs text-base-content/40">{consultation.createdAt ? formatNigeriaDate(consultation.createdAt) : '—'}</span>
                      </div>
                      <p className="line-clamp-1 text-sm font-medium">{consultation.diagnosis || 'Pending diagnosis'}</p>
                      {consultation.visitReason && <span className="badge badge-ghost badge-xs mt-2 capitalize">{consultation.visitReason}</span>}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-base-content">Antenatal</h2>
              {antenatalLoading ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, index) => <div key={index} className="skeleton h-28 w-full rounded-lg" />)}
                </div>
              ) : antenatalRecords.length === 0 ? (
                <div className="rounded-lg border border-dashed border-base-300 py-8 text-center text-sm text-base-content/50">No antenatal records found.</div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {antenatalRecords.map((rec, idx) => {
                    const present = rec.presentPregnancyHistories?.[0] || rec.presentPregnancy;
                    return (
                      <button
                        key={rec.id || rec._id || idx}
                        type="button"
                        onClick={() => setSelectedAntenatal(rec)}
                        className="rounded-lg border border-base-300 bg-base-100 p-4 text-left transition-colors hover:border-accent/50 hover:bg-base-200/60"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="badge badge-accent badge-sm">Antenatal</span>
                          <span className="text-xs text-base-content/40">{rec.createdAt ? formatNigeriaDate(rec.createdAt) : '—'}</span>
                        </div>
                        <p className="line-clamp-1 text-sm font-medium">
                          {present?.EDD ? `EDD: ${formatNigeriaDate(present.EDD)}` : `Antenatal Record #${antenatalRecords.length - idx}`}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {present?.durationOfPregnancyInWeek != null && (
                            <span className="badge badge-ghost badge-xs">{present.durationOfPregnancyInWeek} wks</span>
                          )}
                          {(rec.createdByName || rec.doctorName || rec.nurseName) && (
                            <span className="badge badge-outline badge-xs">{rec.createdByName || rec.doctorName || rec.nurseName}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-base-content">Appointments</h2>
              {appointmentsLoading ? (
                <div className="flex justify-center py-6"><KolakLoader size="sm" /></div>
              ) : appointments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-base-300 py-8 text-center text-sm text-base-content/50">No appointments found.</div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {appointments.map((appointment) => {
                    const appointmentId = appointment.id || appointment._id || appointment.appointmentId;
                    const status = String(appointment.status || '').toLowerCase();
                    const statusClass = status === 'completed' ? 'badge-primary' : status === 'scheduled' ? 'badge-info' : status === 'cancelled' ? 'badge-error' : 'badge-neutral';
                    return (
                      <button
                        key={appointmentId}
                        type="button"
                        onClick={() => { if (appointmentId) { setSelectedAppointmentId(appointmentId); setIsAppointmentModalOpen(true); } }}
                        className="rounded-lg border border-base-300 bg-base-100 p-4 text-left transition-colors hover:border-primary/50 hover:bg-base-200/60"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className={`badge badge-sm ${statusClass}`}>{appointment.status || 'Unknown'}</span>
                          <span className="text-xs text-base-content/40">{appointment.appointmentDate ? formatNigeriaDate(appointment.appointmentDate) : '—'}{appointment.appointmentTime ? ` · ${appointment.appointmentTime}` : ''}</span>
                        </div>
                        <p className="line-clamp-1 text-sm font-medium">{appointment.procedureName || appointment.appointmentType || 'General appointment'}</p>
                        {appointment.department && <p className="mt-1 text-xs capitalize text-base-content/60">{appointment.department}</p>}
                        {appointment.notes && <p className="mt-1 line-clamp-2 text-xs text-base-content/50">{appointment.notes}</p>}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
              

           

              {/* General Info */}
              <GeneralInfoCard patient={displayPatient} isTransitionLoading={isTransitionLoading} />

              {/* Additional Info */}
              <AdditionalInfoCard patient={displayPatient} isTransitionLoading={isTransitionLoading} />

              {!isViewingDependant && (pendingBabyProfilesLoading || pendingBabyProfiles.length > 0) && (
                <section className="space-y-3 rounded-2xl border border-warning/30 bg-warning/5 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold">Pending Baby Profiles</h2>
                      <p className="text-sm text-base-content/60">
                        Complete each newborn’s dependant registration under this mother.
                      </p>
                    </div>
                    <span className="badge badge-warning badge-lg">
                      {pendingBabyProfilesLoading ? 'Loading...' : `${pendingBabyProfiles.length} pending`}
                    </span>
                  </div>
                  {!pendingBabyProfilesLoading && (
                    <div className="grid gap-3 md:grid-cols-2">
                      {pendingBabyProfiles.map((baby) => (
                        <article
                          key={`${baby.reportId}-${baby.babyId}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-base-200 bg-base-100 p-4 shadow-sm"
                        >
                          <div className="min-w-0">
                            <h3 className="truncate font-semibold">{baby.pendingName}</h3>
                            <p className="mt-1 text-xs text-base-content/60">
                              {baby.baby?.sex ? `${baby.baby.sex} · ` : ''}
                              {baby.baby?.weight ? `Weight ${baby.baby.weight} · ` : ''}
                              {baby.operationDate || 'Delivery date not recorded'}
                            </p>
                            <span className="badge badge-warning badge-sm mt-2">Awaiting registration</span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm shrink-0"
                            disabled={!canRegisterDependants}
                            title={!canRegisterDependants ? 'A family or company card is required to register dependants' : undefined}
                            onClick={() => {
                              setSelectedPendingBaby(baby);
                              setIsAddDependantOpen(true);
                            }}
                          >
                            {canRegisterDependants ? 'Complete Profile' : 'Family Card Required'}
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* HMO & Dependants Info */}
              <HmoDependantsSection
                patient={patient}
                isTransitionLoading={isTransitionLoading}
                viewingDependantId={isViewingDependant ? dependantId : null}
                onAddHmo={() => {
                  setHmoTargetDependantId(null);
                  setIsAddHmoOpen(true);
                }}
                onEditHmo={() => {
                  setHmoTargetDependantId(null);
                  setIsEditHmoOpen(true);
                }}
                onAddDependant={() => setIsAddDependantOpen(true)}
                onEditDependant={() => setIsEditDependantOpen(true)}
                onAddHmoForDependant={(dep) => {
                  setHmoTargetDependantId(dep.id);
                  setIsAddHmoOpen(true);
                }}
                onEditHmoForDependant={(dep) => {
                  setHmoTargetDependantId(dep.id);
                  setIsEditHmoOpen(true);
                }}
                onDeleteHmo={handleDeleteHmo}
              />
            </div>

            {/* Patient Bills History */}
            <PatientBillsHistory
              patientId={patientId}
              dependantId={isViewingDependant ? dependantId : null}
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {/* Action Buttons */}
              <ActionButtons
                onSendToCashier={() => setIsCreateBillOpen(true)}
                onSendToHmo={() => setIsSendToHmoOpen(true)}
              />
            </div>
          </div>

      {/* Edit Patient Modal */}
      <EditPatientModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        patient={patient}
        onSave={handleEditPatient}
      />
      <AddHmoModal
        isOpen={isAddHmoOpen}
        onClose={() => {
          setIsAddHmoOpen(false);
          setHmoTargetDependantId(null);
        }}
        patient={patient}
        dependantId={hmoTargetDependantId}
        onSuccess={() => {
          if (patientId) {
            dispatch(fetchPatientById(patientId));
          }
          setIsAddHmoOpen(false);
          setHmoTargetDependantId(null);
        }}
      />
      <EditHmoModal
        isOpen={isEditHmoOpen}
        onClose={() => {
          setIsEditHmoOpen(false);
          setHmoTargetDependantId(null);
        }}
        patient={{
          ...patient,
          hmos: hmoTargetDependantId
            ? (patient?.hmos || []).filter(h => h.dependantId === hmoTargetDependantId)
            : (patient?.hmos || []).filter(h => !h.dependantId)
        }}
        onSuccess={() => {
          if (patientId) {
            dispatch(fetchPatientById(patientId));
          }
          setIsEditHmoOpen(false);
        }}
      />
      <AddDependantModal
        isOpen={isAddDependantOpen}
        onClose={() => {
          setIsAddDependantOpen(false);
          setSelectedPendingBaby(null);
        }}
        patient={patient}
        initialDependant={initialBabyDependant}
        singleDependant={!!selectedPendingBaby}
        dialogTitle={selectedPendingBaby ? `Complete ${selectedPendingBaby.pendingName} Profile` : 'Add Dependant'}
        submitLabel={selectedPendingBaby ? 'Create Baby Profile' : 'Save Dependant(s)'}
        onSuccess={async (createdDependants) => {
          if (patientId) dispatch(fetchPatientById(patientId));
          if (selectedPendingBaby) {
            const response = createdDependants?.[0];
            const createdDependant = response?.data?.data ?? response?.data ?? response;
            const createdDependantId = createdDependant?.id || createdDependant?._id;
            if (!createdDependantId) {
              throw new Error('Baby profile was created, but its dependant ID was not returned');
            }
            await linkBabyToDependant(
              patientId,
              selectedPendingBaby.reportId,
              selectedPendingBaby.babyId,
              createdDependantId
            );
            await loadPendingBabyProfiles();
          }
        }}
      />
      <EditDependantModal
        isOpen={isEditDependantOpen}
        onClose={() => setIsEditDependantOpen(false)}
        patient={patient}
        initialDependantId={dependantId}
        onSuccess={() => {
          if (patientId) {
            dispatch(fetchPatientById(patientId));
          }
          setIsEditDependantOpen(false);
        }}
      />


        
      {/* Send to Nurse Modal */}
      {/* <NurseActionModal
        isOpen={isSendToNurseOpen}
        onClose={() => setIsSendToNurseOpen(false)}
        patientId={patient?.id || patientId}
        currentStatus={patient?.status || ''}
        defaultAction={PATIENT_STATUS.AWAITING_VITALS}
        onUpdated={() => patientId && dispatch(fetchPatientById(patientId))}
      /> */}

   

      {/* Create Bill Modal - Intercepts "Send to Cashier" */}
      <CreateBillModal
        isOpen={isCreateBillOpen}
        onClose={() => setIsCreateBillOpen(false)}
        patientId={patientId}
        dependantId={isViewingDependant ? dependantId : null}
        onSuccess={() => {
          setIsSendToCashierOpen(true);
        }}
        defaultItems={[]}
      />
      {/* Send to HMO Modal */}
      <SendToHmoModal
        isOpen={isSendToHmoOpen}
        onClose={() => setIsSendToHmoOpen(false)}
        patientId={patient?.id || patientId}
        dependantId={isViewingDependant ? dependantId : null}
        patientName={summarySubject?.fullName}
        doctorName="Doctor"
        consultationDate={new Date().toLocaleDateString()}
        visitReason=""
        diagnosis=""
        defaultItems={[]}
        onSentSuccessfully={() => {
          setIsSendToHmoOpen(false);
          patientId && dispatch(fetchPatientById(patientId));
        }}
      />

      {selectedConsultation && (
        <ConsultationDetailModal
          consultation={selectedConsultation}
          onClose={() => setSelectedConsultation(null)}
        />
      )}

      {selectedAntenatal && (
        <AntenatalDetailModal
          antenatalRecord={selectedAntenatal}
          patientId={patientId}
          patient={patient}
          onClose={() => setSelectedAntenatal(null)}
        />
      )}

      <AppointmentDetailsModal
        isOpen={isAppointmentModalOpen}
        onClose={() => setIsAppointmentModalOpen(false)}
        appointmentId={selectedAppointmentId}
        onUpdated={(updated) => {
          const updatedId = updated?.id || updated?._id || updated?.appointmentId;
          setAppointments((previous) => previous.map((appointment) => (
            (appointment.id || appointment._id || appointment.appointmentId) === updatedId
              ? { ...appointment, status: updated?.status }
              : appointment
          )));
        }}
      />

      {/* Send to Pharmacy Modal */}
      {/* <PharmacyActionModal
        isOpen={isSendToPharmacyOpen}
        onClose={() => setIsSendToPharmacyOpen(false)}
        patientId={patient?.id || patientId}
        currentStatus={patient?.status || ''}
        defaultStatus={PATIENT_STATUS.AWAITING_PHARMACY}
        onUpdated={() => patientId && dispatch(fetchPatientById(patientId))}
        itemsCount={0}
        medicationNames={[]}
        patientLabel={patient?.fullName || `${patient?.firstName || ""} ${patient?.lastName || ""}`.trim()}
      /> */}

      {/* Send to Lab Modal */}
      {/* <LabActionModal
        isOpen={isSendToLabOpen}
        onClose={() => setIsSendToLabOpen(false)}
        patientId={patient?.id || patientId}
        currentStatus={patient?.status || ''}
        defaultAction={{ status: PATIENT_STATUS.AWAITING_LAB }}
        onUpdated={() => patientId && dispatch(fetchPatientById(patientId))}
      /> */}

      {/* Send to Doctor Modal */}
      {/* <DoctorActionModal
        isOpen={isSendToDoctorOpen}
        onClose={() => setIsSendToDoctorOpen(false)}
        patientId={patient?.id || patientId}
        currentStatus={patient?.status || ''}
        defaultAction={PATIENT_STATUS.AWAITING_CONSULTATION}
        onUpdated={() => patientId && dispatch(fetchPatientById(patientId))}
      /> */}
    </FrontdeskLayout>
  );
};

export default PatientDetails;

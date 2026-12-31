import WhatChanged from '@/components/patient-details/WhatChanged';
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaFlask, FaPlus, FaEdit, FaPlay, FaEye, FaTint } from 'react-icons/fa';
import LaboratoryLayout from '@/layouts/laboratory';
import KolakLoader from '@/components/common/KolakLoader';
import { getDependantById } from '@/services/api/dependantAPI';
import { getPatientById } from '@/services/api/patientsAPI';
import { getInvestigationByPatientId, updateInvestigation } from '@/services/api/investigationRequestAPI';
import { getAllBillings } from '@/services/api/billingAPI';
import { getLabResultsByRequest } from '@/services/api/labResultsAPI';
import { getBloodDispenseByPatient, createBloodDispense } from '@/services/api/bloodDispenseApi';
import bloodTransfusionApi from '@/services/api/bloodTransfusionApi';
import { enrichInvestigationTestPayment } from '@/utils/investigationVisibility';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import toast from 'react-hot-toast';
import BloodDispenseModal from './BloodDispenseModal';
import CrossMatchModal from './CrossMatchModal';
import AdmissionClinicalSummaryTab from '@/components/admitted/AdmissionClinicalSummaryTab';
import DischargeLockNote from '@/components/admitted/DischargeLockNote';
import useAdmissionLock from '@/hooks/useAdmissionLock';

const unwrapRecord = (response) => response?.data?.data || response?.data || response;

const unwrapList = (response) => {
  const payload = unwrapRecord(response);
  return Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
};

const getId = (value) => {
  if (typeof value === 'string') return value;
  return value?.id || value?._id || '';
};

const getStatusClass = (status) => {
  switch (String(status || '').toLowerCase()) {
    case 'completed': return 'badge-success';
    case 'cancelled': return 'badge-error';
    case 'processing':
    case 'in_progress': return 'badge-info';
    case 'pending':
    case 'awaiting_lab':
    case 'requested': return 'badge-warning';
    default: return 'badge-ghost';
  }
};

const normalizeRequestStatus = (status) => {
  const currentStatus = Array.isArray(status) ? status[status.length - 1] : status;
  return String(currentStatus || '').toLowerCase();
};

const isInvestigationClosed = (status) => ['completed', 'cancelled'].includes(normalizeRequestStatus(status));

const isTestPaymentReady = (test) => {
  const testInfo = test && typeof test === 'object' ? test : {};
  const paymentStatus = String(testInfo.paymentStatus || '').toLowerCase();
  const hmoStatus = String(testInfo.hmoStatus || '').toLowerCase();
  return testInfo.isPaid === true || testInfo.isCleared === true || paymentStatus === 'paid' || hmoStatus === 'approved';
};

const hasPaymentReadyTest = (request) => (
  Array.isArray(request.tests) && request.tests.some(isTestPaymentReady)
);

const TestPaymentBadge = ({ test }) => {
  const testInfo = test && typeof test === 'object' ? test : {};
  if (testInfo.isBilled === false) {
    return <span className="badge badge-ghost badge-sm whitespace-nowrap">Not billed</span>;
  }
  const hmoStatus = String(testInfo.hmoStatus || '').toLowerCase();
  if (hmoStatus) {
    const hmoBadgeClass = hmoStatus === 'approved'
      ? 'badge-success'
      : hmoStatus === 'rejected'
        ? 'badge-error'
        : 'badge-warning';
    const hmoLabel = hmoStatus.charAt(0).toUpperCase() + hmoStatus.slice(1);
    return <span className={`badge ${hmoBadgeClass} badge-sm whitespace-nowrap`}>{hmoLabel}</span>;
  }

  const paymentStatus = String(testInfo.paymentStatus || '').toLowerCase();
  const isPaid = testInfo.isPaid === true || testInfo.isCleared === true || paymentStatus === 'paid';
  return (
    <span className={`badge badge-sm whitespace-nowrap ${isPaid ? 'badge-success' : 'badge-warning'}`}>
      {isPaid ? 'Paid' : 'Unpaid'}
    </span>
  );
};

const LabAdmittedPatientDetails = () => {
  const { patientId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const dependantId = searchParams.get('dependantId') || location.state?.dependantId;
  const admission = location.state?.admission;
  const admissionConsultationId = admission?.consultationId || admission?.consultation?.id || admission?.consultation;
  const admissionAntenatalId = admission?.antenatalId || admission?.antenatalRecord?.id || admission?.antenatalRecord?._id;
  const currentAdmissionId = getId(
    admission?._id || admission?.id || location.state?.admissionId || searchParams.get('admissionId')
  );
  const { isLocked, locksAt } = useAdmissionLock(currentAdmissionId);
  const [patient, setPatient] = useState(null);
  const [dependant, setDependant] = useState(null);
  const [investigations, setInvestigations] = useState([]);
  const [labResultsByInvestigationId, setLabResultsByInvestigationId] = useState({});
  const [labResultLookupFailed, setLabResultLookupFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updatingInvestigationId, setUpdatingInvestigationId] = useState(null);
  const [activeTab, setActiveTab] = useState('investigations');
  const [isBloodModalOpen, setIsBloodModalOpen] = useState(false);
  const [isCrossMatchModalOpen, setIsCrossMatchModalOpen] = useState(false);
  const [bloodRecords, setBloodRecords] = useState([]);
  const [transfusionOrders, setTransfusionOrders] = useState([]);
  const [selectedTransfusion, setSelectedTransfusion] = useState(null);

  useEffect(() => {
    let active = true;

    const loadDetails = async () => {
      setLoading(true);
      try {
        const [patientResponse, investigationResponse, billingResponse, bloodRecordsResponse, transfusionResponse] = await Promise.all([
          getPatientById(patientId),
          getInvestigationByPatientId(patientId).catch((error) => {
            if (error?.response?.status !== 404) throw error;
            return [];
          }),
          getAllBillings({ patientId }).catch(() => []),
          getBloodDispenseByPatient(patientId).catch(() => ({ data: [] })),
          bloodTransfusionApi.getBloodTransfusionsByPatient(patientId, { dependantId: dependantId || undefined }).catch(() => ({ data: [] })),
        ]);
        const patientRecord = unwrapRecord(patientResponse);
        const patientData = Array.isArray(patientRecord) ? patientRecord[0] : patientRecord;
        const billingRecord = billingResponse?.data?.data ?? billingResponse?.data ?? billingResponse;
        const billings = Array.isArray(billingRecord) ? billingRecord : [];
        let dependantData = null;

        if (dependantId) {
          const dependantResponse = await getDependantById(dependantId);
          const dependantRecord = unwrapRecord(dependantResponse);
          dependantData = dependantRecord?.dependant || dependantRecord;
        }

        const labRequests = unwrapList(investigationResponse)
          .filter((request) => {
            const type = String(request.type || '').toLowerCase();
            const requestDependantId = getId(request.dependantId || request.dependant);
            const requestPatientId = getId(request.patientId || request.patient);
            const reqConsultationId = getId(request.consultationId || request.consultation);
            const reqAdmissionId = getId(request.admissionId || request.admission);
            const reqAntenatalId = getId(request.antenatalId);

            if (currentAdmissionId) {
              const matchesAdmission =
                reqAdmissionId === currentAdmissionId ||
                (admissionConsultationId && reqConsultationId === getId(admissionConsultationId)) ||
                (admissionAntenatalId && reqAntenatalId === getId(admissionAntenatalId));
              if (!matchesAdmission) return false;
            }

            const matchesSubject = dependantId
              ? requestDependantId === dependantId
              : requestPatientId === patientId && !requestDependantId;
            return matchesSubject && (type === 'lab' || type === 'laboratory');
          })
          .map((request) => ({
            ...request,
            tests: (Array.isArray(request.tests) ? request.tests : []).map((test) => (
              enrichInvestigationTestPayment(request, test, billings)
            )),
          }))
          .sort((first, second) => new Date(second.createdAt || 0) - new Date(first.createdAt || 0));

        const resultsByInvestigationId = await getLabResultsByRequest(
          labRequests.map((request) => request._id || request.id)
        ).catch((error) => {
          console.warn('Could not check existing lab results:', error);
          return null;
        });

        if (!active) return;
        setPatient(patientData || null);
        setDependant(dependantData);
        setInvestigations(labRequests);
        setLabResultsByInvestigationId(resultsByInvestigationId || {});
        setLabResultLookupFailed(resultsByInvestigationId === null);
        const bloodList = unwrapList(bloodRecordsResponse);
        setBloodRecords(bloodList.filter((record) => {
          const recordDependantId = getId(record.dependantId || record.dependant);
          const matchesSubject = dependantId
            ? recordDependantId === String(dependantId)
            : !recordDependantId;
          const recordAdmissionId = getId(record.admissionId || record.admission);
          return matchesSubject &&
            (!currentAdmissionId || !recordAdmissionId || recordAdmissionId === currentAdmissionId);
        }));
        const transfusions = unwrapList(transfusionResponse);
        setTransfusionOrders(transfusions.filter((record) => {
          const recordDependantId = getId(record.dependantId || record.dependant);
          const matchesSubject = dependantId
            ? recordDependantId === String(dependantId)
            : !recordDependantId;
          const recordAdmissionId = getId(record.admissionId || record.admission);
          return matchesSubject &&
            (!currentAdmissionId || !recordAdmissionId || recordAdmissionId === currentAdmissionId);
        }));
      } catch (error) {
        if (!active) return;
        console.error('Failed to load laboratory patient details:', error);
        toast.error('Failed to load patient details and lab requests.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDetails();
    return () => {
      active = false;
    };
  }, [admissionAntenatalId, admissionConsultationId, currentAdmissionId, dependantId, patientId]);

  const subject = dependant || patient;
  const fullName = subject?.fullName || `${subject?.firstName || ''} ${subject?.lastName || ''}`.trim() || 'Patient';

  const crossMatchRecords = bloodRecords.filter((record) => (record.recordType || 'cross_match') === 'cross_match');
  const bloodDispenseRecords = bloodRecords.filter((record) => record.recordType === 'dispense');

  const saveBloodRecord = async (formPayload) => {
    try {
      const payload = {
        ...formPayload,
        patientId: patient?.id || patient?._id || patientId,
        dependantId: dependant?.id || dependant?._id || dependantId || undefined,
        admissionId: admission?.id || admission?._id || undefined,
      };
      const response = await createBloodDispense(payload);
      if (!response.success) return false;
      setBloodRecords((current) => [response.data, ...current]);
      return true;
    } catch (error) {
      console.error('Failed to save blood record', error);
      toast.error(error?.response?.data?.message || 'Failed to save record');
      return false;
    }
  };

  const handleLabResultAction = (request) => {
    if (labResultLookupFailed) {
      toast.error('Could not check whether a lab result already exists.');
      return;
    }
    const investigationId = request._id || request.id;
    if (!investigationId) {
      toast.error('Investigation request ID is missing.');
      return;
    }
    const existingResult = labResultsByInvestigationId[investigationId];
    const resultPageState = {
      from: 'admitted',
      admission,
      admissionId: currentAdmissionId,
      dependantId,
      dependantSnapshot: dependant,
      patientSnapshot: patient,
    };
    if (existingResult) {
      const labResultId = existingResult._id || existingResult.id;
      if (!labResultId) {
        toast.error('The existing lab result could not be opened.');
        return;
      }
      navigate(`/dashboard/laboratory/results/edit/${labResultId}`, { state: resultPageState });
      return;
    }
    navigate(`/dashboard/laboratory/results/add/${investigationId}`, { state: resultPageState });
  };

  const handleStartProcessing = async (request) => {
    const investigationId = request._id || request.id;
    if (!investigationId || updatingInvestigationId) return;

    try {
      setUpdatingInvestigationId(investigationId);
      await updateInvestigation(investigationId, { status: 'in_progress' });
      setInvestigations((current) => current.map((item) => (
        (item._id || item.id) === investigationId ? { ...item, status: 'in_progress' } : item
      )));
      toast.success('Lab request moved to in progress.');
    } catch (error) {
      console.error('Failed to start lab request:', error);
      toast.error(error?.response?.data?.message || 'Failed to start lab request.');
    } finally {
      setUpdatingInvestigationId(null);
    }
  };

  return (
    <LaboratoryLayout>
      {loading && !patient && (
        <KolakLoader fullscreen text="Loading admitted patient laboratory details..." />
      )}

      <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Patient Details</h1>
            <p className="text-sm text-base-content/60">{fullName}{dependantId ? ' · Dependant' : ''}</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/dashboard/laboratory/admitted')}>
            <FaArrowLeft aria-hidden="true" /> Back to Admitted
          </button>
        </div>

        <section className="grid gap-4 rounded-lg border border-base-300 bg-base-100 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-xs text-base-content/60">Hospital ID</p><p className="font-medium">{patient?.hospitalId || '—'}</p></div>
          <div><p className="text-xs text-base-content/60">Gender</p><p className="font-medium capitalize">{subject?.gender || '—'}</p></div>
          <div><p className="text-xs text-base-content/60">Phone</p><p className="font-medium">{subject?.phone || subject?.phoneNumber || patient?.phone || '—'}</p></div>
          <div><p className="text-xs text-base-content/60">Status</p><p className="font-medium capitalize">{subject?.status || patient?.status || 'Unknown'}</p></div>
        </section>

        <div className="tabs tabs-boxed bg-base-100 p-1 w-fit">
          <button
            className={`tab tab-lg ${activeTab === 'investigations' ? 'tab-active font-semibold' : ''}`}
            onClick={() => setActiveTab('investigations')}
          >
            Lab Requests {investigations.length > 0 && <span className="badge badge-sm badge-primary ml-1.5">{investigations.length}</span>}
          </button>
          <button
            className={`tab tab-lg ${activeTab === 'blood' ? 'tab-active font-semibold text-error' : ''}`}
            onClick={() => setActiveTab('blood')}
          >
            Blood Transfusion & Dispense {(transfusionOrders.length > 0 || bloodRecords.length > 0) && (
              <span className="badge badge-sm badge-error text-white ml-1.5">{transfusionOrders.length + bloodRecords.length}</span>
            )}
          </button>
          <button
            className={`tab tab-lg ${activeTab === 'clinical' ? 'tab-active font-semibold' : ''}`}
            onClick={() => setActiveTab('clinical')}
          >
            Doctor's Clinical Summary
          </button>
        </div>

        <DischargeLockNote isLocked={isLocked} locksAt={locksAt} stillAllowed="Tests ordered before discharge can still get their results." />

        {activeTab === 'clinical' && <AdmissionClinicalSummaryTab admission={admission} />}

        {activeTab === 'investigations' && (
          <section className="overflow-hidden rounded-lg border border-base-300 bg-base-100">
            <div className="flex items-center gap-2 border-b border-base-200 px-4 py-3">
              <FaFlask className="text-primary" aria-hidden="true" />
              <h2 className="font-semibold">Laboratory Investigation Requests</h2>
              <span className="badge badge-ghost badge-sm">{investigations.length}</span>
            </div>
            {loading ? (
              <div className="py-12">
                <KolakLoader text="Loading investigations..." />
              </div>
            ) : investigations.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-base-content/60">No laboratory investigation requests found.</p>
            ) : (
              <div className="overflow-x-auto max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]">
                <table className="table table-zebra w-full">
                  <thead className="sticky top-0 bg-base-200 z-10">
                    <tr><th>Investigation</th><th>Ordered Tests</th><th>Status</th><th>Priority</th><th>Requested</th></tr>
                  </thead>
                  <tbody>
                    {investigations.map((request) => (
                      <tr key={request._id || request.id}>
                        <td className="font-medium">{request.investigationType || request.type || 'Laboratory'}</td>
                        <td>
                          {Array.isArray(request.tests) && request.tests.length > 0 ? (
                            <div className="flex min-w-max items-start gap-2">
                              {(hasPaymentReadyTest(request) || (
                                currentAdmissionId &&
                                getId(request.admissionId || request.admission) === currentAdmissionId
                              )) && (
                                <div className="flex items-center gap-2">
                                  {!isInvestigationClosed(request.status) ? (
                                    <button
                                      type="button"
                                      className={`btn btn-outline btn-xs whitespace-nowrap ${labResultLookupFailed ? 'btn-disabled' : labResultsByInvestigationId[request._id || request.id] ? 'btn-warning' : 'btn-primary'}`}
                                      disabled={labResultLookupFailed}
                                      onClick={() => handleLabResultAction(request)}
                                    >
                                      {labResultsByInvestigationId[request._id || request.id]
                                        ? <FaEdit aria-hidden="true" />
                                        : <FaPlus aria-hidden="true" />}
                                      {labResultLookupFailed
                                        ? 'Unable to Check Result'
                                        : labResultsByInvestigationId[request._id || request.id]
                                          ? 'Edit Lab Result'
                                          : 'Add Lab Result'}
                                    </button>
                                  ) : normalizeRequestStatus(request.status) === 'cancelled' ? (
                                    <span className="badge badge-sm badge-ghost">Cancelled</span>
                                  ) : normalizeRequestStatus(request.status) === 'completed' && !labResultsByInvestigationId[request._id || request.id] ? (
                                    <span className="badge badge-sm badge-success">Completed</span>
                                  ) : null}
                                  
                                  {labResultsByInvestigationId[request._id || request.id] && (
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-success btn-xs whitespace-nowrap"
                                      onClick={() => {
                                        const res = labResultsByInvestigationId[request._id || request.id];
                                        navigate(`/dashboard/laboratory/results/${res._id || res.id}`);
                                      }}
                                    >
                                      <FaEye aria-hidden="true" /> View Lab Result
                                    </button>
                                  )}
                                </div>
                              )}
                              <details className="group min-w-48">
                                <summary className="cursor-pointer select-none font-medium hover:text-primary">
                                  {request.tests.length} ordered {request.tests.length === 1 ? 'test' : 'tests'}
                                </summary>
                                <ul className="mt-2 space-y-2">
                                  {request.tests.map((test, index) => (
                                    <li key={test?.id || test?._id || test?.code || index} className="flex min-w-64 items-center justify-between gap-3 rounded-md border border-base-200 bg-base-100 px-2 py-1.5">
                                      <span className="min-w-0 text-sm">{typeof test === 'string' ? test : test.name || test.code || 'Test'}</span>
                                      <TestPaymentBadge test={test} />
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            </div>
                          ) : '—'}
                        </td>
                        <td>
                          <div className="flex min-w-max items-center gap-2">
                            <span className={`badge badge-sm ${getStatusClass(request.status)}`}>{String(request.status || 'Unknown').replace(/_/g, ' ')}</span>
                            {normalizeRequestStatus(request.status) === 'requested' && (
                              <button
                                type="button"
                                className="btn btn-primary btn-xs whitespace-nowrap"
                                disabled={updatingInvestigationId !== null}
                                onClick={() => handleStartProcessing(request)}
                              >
                                {updatingInvestigationId === (request._id || request.id)
                                  ? <span className="loading loading-spinner loading-xs" />
                                  : <FaPlay aria-hidden="true" />}
                                Start Processing
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="capitalize">{request.priority || 'Normal'}</td>
                        <td>{request.createdAt ? formatNigeriaDateTime(request.createdAt) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'blood' && (
          <div className="space-y-5">
            {/* Blood Transfusion Requests from Doctor / Surgeon */}
            <section className="overflow-hidden rounded-lg border border-base-300 bg-base-100 shadow-sm">
              <div className="flex items-center justify-between gap-2 border-b border-base-200 px-4 py-3 bg-red-50/60">
                <div className="flex items-center gap-2">
                  <FaTint className="text-error" aria-hidden="true" />
                  <h2 className="font-semibold text-error">Blood Transfusion Requests (Doctor / Surgeon)</h2>
                  <span className="badge badge-error text-white badge-sm">{transfusionOrders.length}</span>
                </div>
              </div>
              {transfusionOrders.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-base-content/60">No blood transfusion requests ordered for this patient.</p>
              ) : (
                <div className="overflow-x-auto max-h-[60vh] sm:max-h-[65vh]">
                  <table className="table table-zebra w-full">
                    <thead className="sticky top-0 bg-base-200 z-10">
                      <tr>
                        <th>Date & Time</th>
                        <th>Blood Group</th>
                        <th>Units</th>
                        <th>Ordered By</th>
                        <th>Clinical Notes</th>
                        <th>Prepping Meds</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transfusionOrders.map((order) => (
                        <tr key={order._id || order.id}>
                          <td className="text-xs whitespace-nowrap">
                            {order.orderedAt || order.createdAt ? formatNigeriaDateTime(order.orderedAt || order.createdAt) : '—'}
                          </td>
                          <td>
                            <span className="badge badge-error text-white font-bold">
                              {order.bloodGroup || 'Any / Unspecified'}
                            </span>
                          </td>
                          <td className="font-semibold">{order.units || 1} Unit{(order.units || 1) > 1 ? 's' : ''}</td>
                          <td className="text-xs">{order.doctorName || 'Doctor / Surgeon'}</td>
                          <td className="max-w-xs truncate text-xs" title={order.note}>{order.note || '—'}</td>
                          <td className="text-xs">
                            {order.preppingMedications?.length
                              ? order.preppingMedications.map((m) => m.medicationName || m.name).join(', ')
                              : 'None'}
                          </td>
                          <td>
                            <span className={`badge badge-sm capitalize ${
                              order.status === 'completed'
                                ? 'badge-success'
                                : order.status === 'reaction'
                                ? 'badge-error'
                                : order.status === 'in_progress'
                                ? 'badge-info'
                                : 'badge-warning'
                            }`}>
                              {order.status || 'Pending'}
                            </span>
                          </td>
                          <td>
                            <div className={isLocked ? 'hidden' : 'flex items-center gap-1.5'}>
                              <button
                                type="button"
                                className="btn btn-primary btn-xs whitespace-nowrap"
                                onClick={() => {
                                  setSelectedTransfusion(order);
                                  setIsCrossMatchModalOpen(true);
                                }}
                              >
                                Cross-Match
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-error btn-xs whitespace-nowrap"
                                onClick={() => {
                                  setSelectedTransfusion(order);
                                  setIsBloodModalOpen(true);
                                }}
                              >
                                Dispense Blood
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-lg border border-base-300 bg-base-100">
              <div className="flex items-center justify-between gap-2 border-b border-base-200 px-4 py-3">
                <div className="flex items-center gap-2">
                  <FaTint className="text-primary" aria-hidden="true" />
                  <h2 className="font-semibold">Cross-Matching List</h2>
                  <span className="badge badge-ghost badge-sm">{crossMatchRecords.length}</span>
                </div>
                {!isLocked && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setIsCrossMatchModalOpen(true)}>
                    <FaPlus /> Add Cross-Match
                  </button>
                )}
              </div>
              {crossMatchRecords.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-base-content/60">No cross-matching records found.</p>
              ) : (
                <div className="overflow-x-auto max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]">
                  <table className="table table-zebra w-full">
                    <thead className="sticky top-0 bg-base-200 z-10">
                      <tr><th>Date</th><th>Patient Blood Group</th><th>Compatibility Results</th><th>Lab Representative</th></tr>
                    </thead>
                    <tbody>
                      {crossMatchRecords.map((record) => (
                        <tr key={record._id || record.id}>
                          <td>{record.crossCheckDate ? String(record.crossCheckDate).slice(0, 10) : '—'}</td>
                          <td>{record.patientBloodGroup || '—'}</td>
                          <td>{record.results || '—'}</td>
                          <td>{record.labRepSign || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-lg border border-base-300 bg-base-100">
              <div className="flex items-center justify-between gap-2 border-b border-base-200 px-4 py-3">
                <div className="flex items-center gap-2">
                  <FaTint className="text-error" aria-hidden="true" />
                  <h2 className="font-semibold">Blood Dispense List</h2>
                  <span className="badge badge-ghost badge-sm">{bloodDispenseRecords.length}</span>
                </div>
                {!isLocked && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setIsBloodModalOpen(true)}>
                    <FaPlus /> Add Blood Dispense
                  </button>
                )}
              </div>
              {bloodDispenseRecords.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-base-content/60">No blood dispense records found.</p>
              ) : (
                <div className="overflow-x-auto max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]">
                  <table className="table table-zebra w-full">
                    <thead className="sticky top-0 bg-base-200 z-10">
                      <tr><th>Bag No.</th><th>Donor Group</th><th>Expires</th><th>Delivered By</th><th>Date Out</th><th>Status</th><th>Lab Representative</th><th>Nurse Representative</th></tr>
                    </thead>
                    <tbody>
                      {bloodDispenseRecords.map((record) => (
                        <tr key={record._id || record.id}>
                          <td className="font-medium">{record.bagNo || '—'}</td>
                          <td>{record.donorGroup || '—'}</td>
                          <td>{record.expiredDate ? String(record.expiredDate).slice(0, 10) : '—'}</td>
                          <td>{record.deliveredBy || '—'}</td>
                          <td>{record.dateOut ? String(record.dateOut).slice(0, 10) : '—'}</td>
                          <td>
                            {record.status ? (
                              <span className={`badge badge-sm ${record.status === 'Dispensed' ? 'badge-success' : record.status === 'Available' ? 'badge-info' : 'badge-error'}`}>
                                {record.status}
                              </span>
                            ) : '—'}
                          </td>
                          <td>{record.labRep || '—'}</td>
                          <td>{record.nurseRep || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        <BloodDispenseModal
          isOpen={isBloodModalOpen && !isLocked}
          onClose={() => {
            setIsBloodModalOpen(false);
            setSelectedTransfusion(null);
          }}
          patient={subject}
          defaultBloodGroup={selectedTransfusion?.bloodGroup || ''}
          onSave={saveBloodRecord}
        />
        <CrossMatchModal
          isOpen={isCrossMatchModalOpen && !isLocked}
          onClose={() => {
            setIsCrossMatchModalOpen(false);
            setSelectedTransfusion(null);
          }}
          patient={subject}
          defaultBloodGroup={selectedTransfusion?.bloodGroup || ''}
          onSave={saveBloodRecord}
        />
        <WhatChanged patientId={patientId} dependantId={dependantId} />
      </div>
    </LaboratoryLayout>
  );
};

export default LabAdmittedPatientDetails;

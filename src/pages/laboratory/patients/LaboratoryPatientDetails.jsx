import React, { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaFlask, FaPlus, FaEdit, FaPlay, FaEye, FaUserMd } from 'react-icons/fa';
import LaboratoryLayout from '@/layouts/laboratory';
import KolakLoader from '@/components/common/KolakLoader';
import SendPatientModal from '@/components/modals/SendPatientModal';
import PatientDetailsCard from '@/components/common/PatientDetailsCard';
import ConsultationAntenatalHistory from '@/components/common/ConsultationAntenatalHistory';
import { useNotifications } from '@/contexts/NotificationContext';
import { getDependantById } from '@/services/api/dependantAPI';
import { getPatientById } from '@/services/api/patientsAPI';
import { getInvestigationByPatientId, updateInvestigation } from '@/services/api/investigationRequestAPI';
import { getAllBillings } from '@/services/api/billingAPI';
import { getLabResults } from '@/services/api/labResultsAPI';
import { enrichInvestigationTestPayment } from '@/utils/investigationVisibility';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import toast from 'react-hot-toast';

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

const LaboratoryPatientDetails = () => {
  const { patientId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dependantId = location.state?.dependantId;
  const [patient, setPatient] = useState(null);
  const [dependant, setDependant] = useState(null);
  const [investigations, setInvestigations] = useState([]);
  const [labResultsByInvestigationId, setLabResultsByInvestigationId] = useState({});
  const [labResultLookupFailed, setLabResultLookupFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updatingInvestigationId, setUpdatingInvestigationId] = useState(null);
  const { refreshQueueCount } = useNotifications();

  const loadDetails = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const [patientResponse, investigationResponse, billingResponse, labResultsResponse] = await Promise.all([
        getPatientById(patientId),
        getInvestigationByPatientId(patientId).catch((error) => {
          if (error?.response?.status !== 404) throw error;
          return [];
        }),
        getAllBillings({ patientId }).catch(() => []),
        getLabResults().catch((error) => {
          console.warn('Could not check existing lab results:', error);
          return null;
        }),
      ]);
      const patientRecord = unwrapRecord(patientResponse);
      const patientData = Array.isArray(patientRecord) ? patientRecord[0] : patientRecord;
      const billingRecord = billingResponse?.data?.data ?? billingResponse?.data ?? billingResponse;
      const billings = Array.isArray(billingRecord) ? billingRecord : [];
      const labResults = labResultsResponse === null ? [] : unwrapList(labResultsResponse);
      const resultsByInvestigationId = {};
      labResults
        .slice()
        .sort((first, second) => new Date(second.createdAt || 0) - new Date(first.createdAt || 0))
        .forEach((result) => {
          const linkedInvestigationId = getId(result.investigationRequestId || result.investigationId || result.investigation);
          if (linkedInvestigationId && !resultsByInvestigationId[linkedInvestigationId]) {
            resultsByInvestigationId[linkedInvestigationId] = result;
          }
        });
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

      setPatient(patientData || null);
      setDependant(dependantData);
      setInvestigations(labRequests);
      setLabResultsByInvestigationId(resultsByInvestigationId);
      setLabResultLookupFailed(labResultsResponse === null);
    } catch (error) {
      console.error('Failed to load laboratory patient details:', error);
      toast.error('Failed to load patient details and lab requests.');
    } finally {
      setLoading(false);
    }
  }, [dependantId, patientId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handlePatientUpdated = () => {
    refreshQueueCount?.();
    loadDetails({ quiet: true });
  };

  const subject = dependant || patient;
  const fullName = subject?.fullName || `${subject?.firstName || ''} ${subject?.lastName || ''}`.trim() || 'Patient';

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
    if (existingResult) {
      const labResultId = existingResult._id || existingResult.id;
      if (!labResultId) {
        toast.error('The existing lab result could not be opened.');
        return;
      }
      navigate(`/dashboard/laboratory/results/edit/${labResultId}`);
      return;
    }
    navigate(`/dashboard/laboratory/results/add/${investigationId}`);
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
        <KolakLoader fullscreen text="Loading patient laboratory details..." />
      )}

      <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6 lg:p-8">
        {/* Header Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-base-content">Patient Laboratory Details</h1>
            <p className="text-sm text-base-content/60">{fullName}{dependantId ? ' · Dependant' : ''}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {patient && (
              <SendPatientModal
                patientId={patient?.id || patient?._id || patientId}
                patient={patient}
                currentStatus={subject?.status || patient?.status || ''}
                defaultDependantId={dependantId}
                defaultDependantLabel={dependant ? fullName : undefined}
                lockSubject
                onUpdated={handlePatientUpdated}
                allowedRoles={[
                  'doctor',
                  'medical-director',
                  'nurse',
                  'pharmacist',
                  'cashier',
                  'hmo',
                  'sonographer',
                ]}
                containerClass="inline-flex"
                buttonClassName="btn btn-primary btn-sm flex items-center gap-2"
              />
            )}
            <button
              type="button"
              className="btn btn-outline border-base-300 btn-sm gap-1.5"
              onClick={() => navigate('/dashboard/laboratory/incoming')}
            >
              <FaArrowLeft aria-hidden="true" />
              <span>Back to Incoming</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm gap-1.5"
              onClick={() => navigate('/dashboard/laboratory/patients')}
            >
              <FaArrowLeft aria-hidden="true" />
              <span>Back to Patients</span>
            </button>
          </div>
        </div>

        {/* Standard Patient Details Card */}
        <PatientDetailsCard
          patient={patient}
          summarySubject={dependant || patient}
          subject={dependant || patient}
          isViewingDependant={Boolean(dependantId)}
          guardian={dependant ? patient : null}
        />

        <ConsultationAntenatalHistory
          patientId={patientId}
          patient={patient}
          subject={dependant || patient}
          dependantId={dependantId}
          enabled={Boolean(patient)}
        />

        {/* Investigation Requests Section */}
        <section className="overflow-hidden rounded-2xl border border-base-200 bg-base-100 shadow-sm">
          <div className="flex items-center justify-between border-b border-base-200 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <FaFlask className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-bold text-base text-base-content">Laboratory Investigation Requests</h2>
                <p className="text-xs text-base-content/60">Ordered tests, clinician notes, and laboratory results</p>
              </div>
            </div>
            <span className="badge badge-primary badge-outline font-bold text-xs">{investigations.length} requests</span>
          </div>

          {loading ? (
            <div className="py-12">
              <KolakLoader text="Loading investigations..." />
            </div>
          ) : investigations.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-base-content/60">No laboratory investigation requests found for this patient.</p>
          ) : (
            <div className="overflow-x-auto max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]">
              <table className="table table-zebra w-full text-xs">
                <thead className="sticky top-0 bg-base-200/90 backdrop-blur-xs z-10 uppercase text-xs text-base-content/70">
                  <tr>
                    <th>Investigation</th>
                    <th>Ordered Tests</th>
                    <th>Requested By</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Requested Date</th>
                  </tr>
                </thead>
                <tbody>
                  {investigations.map((request) => {
                    const reqDoctor =
                      request.doctorName ||
                      (request.doctor ? `${request.doctor.firstName || ''} ${request.doctor.lastName || ''}`.trim() : null) ||
                      patient?.statusSenderName ||
                      patient?.statusUser?.name ||
                      'Attending Clinician';

                    return (
                      <tr key={request._id || request.id} className="hover:bg-base-200/40">
                        <td className="font-bold text-base-content">
                          {request.investigationType || request.type || 'Laboratory'}
                        </td>
                        <td>
                          {Array.isArray(request.tests) && request.tests.length > 0 ? (
                            <div className="flex min-w-max items-start gap-2">
                              {hasPaymentReadyTest(request) && (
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
                                      <FaEye aria-hidden="true" /> View Result
                                    </button>
                                  )}
                                </div>
                              )}
                              <details className="group min-w-48">
                                <summary className="cursor-pointer select-none font-medium text-primary hover:underline">
                                  {request.tests.length} ordered {request.tests.length === 1 ? 'test' : 'tests'}
                                </summary>
                                <ul className="mt-2 space-y-2">
                                  {request.tests.map((test, index) => (
                                    <li key={test?.id || test?._id || test?.code || index} className="flex min-w-64 items-center justify-between gap-3 rounded-md border border-base-200 bg-base-100 px-2 py-1.5 shadow-2xs">
                                      <span className="min-w-0 text-xs font-medium text-base-content">{typeof test === 'string' ? test : test.name || test.code || 'Test'}</span>
                                      <TestPaymentBadge test={test} />
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            </div>
                          ) : '—'}
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5 font-semibold text-xs text-base-content">
                            <FaUserMd className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>{reqDoctor}</span>
                          </div>
                        </td>
                        <td>
                          <div className="flex min-w-max items-center gap-2">
                            <span className={`badge badge-sm font-semibold ${getStatusClass(request.status)}`}>
                              {String(request.status || 'Unknown').replace(/_/g, ' ')}
                            </span>
                            {normalizeRequestStatus(request.status) === 'requested' && (
                              <button
                                type="button"
                                className="btn btn-primary btn-xs whitespace-nowrap gap-1 shadow-2xs"
                                disabled={updatingInvestigationId !== null}
                                onClick={() => handleStartProcessing(request)}
                              >
                                {updatingInvestigationId === (request._id || request.id)
                                  ? <span className="loading loading-spinner loading-xs" />
                                  : <FaPlay className="w-2.5 h-2.5" aria-hidden="true" />}
                                Start Processing
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="capitalize">
                          <span className={`badge badge-xs font-semibold ${String(request.priority).toLowerCase() === 'urgent' ? 'badge-error' : 'badge-ghost'}`}>
                            {request.priority || 'Normal'}
                          </span>
                        </td>
                        <td className="text-base-content/70">
                          {request.createdAt ? formatNigeriaDateTime(request.createdAt) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </LaboratoryLayout>
  );
};

export default LaboratoryPatientDetails;

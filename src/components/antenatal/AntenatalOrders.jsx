import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaEdit, FaEye, FaFlask, FaHospital, FaPrescriptionBottleAlt, FaSyringe, FaTrash } from 'react-icons/fa';
import { LabResultDetailsModal } from '@/components/modals';
import AdmissionDetailsModal from '@/components/modals/AdmissionDetailsModal';
import AdmissionModal from '@/components/modals/admissionModal';
import AppointmentDetailsModal from '@/components/modals/AppointmentDetailsModal';
import AddProcedureModal from '@/pages/doctor/incoming/modals/AddProcedureModal';
import OrderInvestigationModalAntenatal from '@/pages/doctor/incoming/modals/OrderInvestigationModalAntenatal';
import { getAdmissionsByAntenatalId } from '@/services/api/admissionApi';
import { deleteInvestigation } from '@/services/api/investigationAPI';
import { getInvestigationsByAntenatalId } from '@/services/api/investigationRequestAPI';
import { getLabResults } from '@/services/api/labResultsAPI';
import { deletePrescription, getPrescriptionsByAntenatalId } from '@/services/api/prescriptionsAPI';
import { getAllSurgeries } from '@/services/api/surgeryAPI';
import { antenatalIdOf } from '@/utils/antenatalRecord';
import { getErrorMessage } from '@/utils/errorHandler';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { belongsToSubject, newestFirst, recordId, toList } from '@/utils/patientBills';

const lower = (value) => String(value || '').toLowerCase();

const STATUS_BADGES = {
  completed: 'badge-success',
  dispensed: 'badge-success',
  discharged: 'badge-neutral',
  active: 'badge-info',
  in_progress: 'badge-info',
  pending: 'badge-warning',
  requested: 'badge-warning',
  cancelled: 'badge-error',
};

const Status = ({ value }) => (
  <span className={`badge badge-sm capitalize ${STATUS_BADGES[lower(value)] || 'badge-ghost'}`}>
    {lower(value).replace(/_/g, ' ')}
  </span>
);

const canChange = (order) => !order.isBilled && lower(order.paymentStatus) !== 'paid';

const ChangeButtons = ({ label, onEdit, onDelete }) => (
  <div className="flex shrink-0">
    <button type="button" className="btn btn-xs btn-ghost text-warning" aria-label={`Edit ${label}`} title="Edit" onClick={onEdit}>
      <FaEdit />
    </button>
    <button type="button" className="btn btn-xs btn-ghost text-error" aria-label={`Delete ${label}`} title="Delete" onClick={onDelete}>
      <FaTrash />
    </button>
  </div>
);

const Group = ({ title, dot, items, failed, loading, empty, action, children }) => (
  <div>
    <div className="mb-3 flex items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 text-sm font-bold text-base-content">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {title}
        {items.length > 0 && <span className="font-normal text-base-content/60">{items.length}</span>}
      </h4>
      {action}
    </div>
    {loading ? (
      <div className="skeleton h-14 w-full" />
    ) : items.length > 0 ? (
      <div className="grid gap-3">{items.map(children)}</div>
    ) : (
      <p className="rounded-lg border border-dashed border-base-300 bg-base-200/20 py-5 text-center text-sm text-base-content/60">
        {failed ? 'Could not load these. Reload the page to try again.' : empty}
      </p>
    )}
  </div>
);

const EMPTY = { labs: [], prescriptions: [], procedures: [], admissions: [], results: [] };

/** Lab and scan orders, prescriptions, procedures and admissions made from one antenatal record. */
const AntenatalOrders = ({ record, patientId, patient, basePath, showPrices }) => {
  const navigate = useNavigate();
  const antenatalId = antenatalIdOf(record);
  const dependantId = record.dependantId || null;
  const [orders, setOrders] = useState(EMPTY);
  const [failed, setFailed] = useState({});
  const [loading, setLoading] = useState(true);
  const [showAllResults, setShowAllResults] = useState(false);
  // The window that is open: { name, item }
  const [opened, setOpened] = useState(null);
  const open = (name, item = null) => setOpened({ name, item });
  const close = () => setOpened(null);
  const itemOf = (name) => (opened?.name === name ? opened.item : null);

  const load = useCallback(async () => {
    const sources = {
      labs: getInvestigationsByAntenatalId(antenatalId),
      prescriptions: getPrescriptionsByAntenatalId(antenatalId),
      procedures: getAllSurgeries({ antenatalId }),
      admissions: getAdmissionsByAntenatalId(antenatalId),
      results: getLabResults({ patientId }),
    };
    const names = Object.keys(sources);
    const answers = await Promise.allSettled(Object.values(sources));
    const next = {};
    const problems = {};
    answers.forEach((answer, index) => {
      const name = names[index];
      problems[name] = answer.status === 'rejected';
      next[name] = answer.status === 'fulfilled' ? newestFirst(toList(answer.value)) : [];
    });
    next.results = next.results.filter((result) => belongsToSubject(result, dependantId));
    return { next, problems };
  }, [antenatalId, patientId, dependantId]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    load().then(({ next, problems }) => {
      if (!current) return;
      setOrders(next);
      setFailed(problems);
      setLoading(false);
    });
    return () => {
      current = false;
    };
  }, [load]);

  const refresh = async () => {
    const { next, problems } = await load();
    setOrders(next);
    setFailed(problems);
  };

  const remove = async (question, request, done) => {
    if (!window.confirm(question)) return;
    try {
      await request();
      toast.success(done);
      refresh();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const writePrescription = (prescription) =>
    navigate(`${basePath}/medical-history/${patientId}/antenatal/${antenatalId}/prescription`, {
      state: { antenatalId, dependantId, ...(prescription ? { prescription } : {}) },
    });

  const resultByOrder = useMemo(() => {
    const byOrder = new Map();
    orders.results.forEach((result) =>
      [result.investigationRequestId, result.investigationId].filter(Boolean).forEach((id) => byOrder.set(String(id), result))
    );
    return byOrder;
  }, [orders.results]);

  const onAdmission = orders.admissions.some((admission) => lower(admission.status) === 'active');
  const openedProcedure = itemOf('procedure');
  const openedResult = itemOf('result');

  return (
    <section id="orders" className="card scroll-mt-20 border border-base-200 bg-base-100 shadow-sm">
      <div className="flex flex-col gap-3 border-b border-base-200 p-3 sm:p-4">
        <div className="flex items-center gap-2">
          <FaPrescriptionBottleAlt className="h-5 w-5 text-success" />
          <h3 className="text-base font-bold text-base-content sm:text-lg">Treatment Plan & Orders</h3>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button type="button" className="btn btn-sm btn-outline btn-primary gap-2" onClick={() => open('order')}>
            <FaFlask /> Order Lab / Scan
          </button>
          <button type="button" className="btn btn-sm btn-primary gap-2" onClick={() => writePrescription()}>
            <FaPrescriptionBottleAlt /> Prescribe
          </button>
          <button type="button" className="btn btn-sm btn-outline gap-2" onClick={() => open('addProcedure')}>
            <FaSyringe /> Procedure
          </button>
          <button type="button" className="btn btn-sm btn-outline gap-2" disabled={onAdmission} onClick={() => open('admit')}>
            <FaHospital /> {onAdmission ? 'On Admission' : 'Admission'}
          </button>
        </div>
      </div>

      <div className="space-y-6 p-3 sm:p-6">
        <Group
          title="Lab and Scan Orders"
          dot="bg-info"
          items={orders.labs}
          failed={failed.labs}
          loading={loading}
          empty="No lab or scan ordered yet"
          action={
            orders.results.length > 0 && (
              <button type="button" className="btn btn-xs btn-ghost text-primary" onClick={() => setShowAllResults(!showAllResults)}>
                {showAllResults ? 'Hide all results' : `All results for this patient (${orders.results.length})`}
              </button>
            )
          }
        >
          {(lab) => {
            const result = resultByOrder.get(String(recordId(lab)));
            const names = (lab.tests || []).map((test) => test.name || test.code).filter(Boolean).join(', ');
            return (
              <div key={recordId(lab)} className="rounded-lg border border-base-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <Status value={result ? 'completed' : lab.status || 'pending'} />
                      <span className="badge badge-ghost badge-sm">{lower(lab.type) === 'radiology' ? 'Scan' : 'Lab'}</span>
                      {['urgent', 'high'].includes(lower(lab.priority)) && (
                        <span className="badge badge-error badge-sm capitalize">{lab.priority}</span>
                      )}
                      <span className="text-xs text-base-content/60">Ordered {formatNigeriaDate(lab.createdAt)}</span>
                    </div>
                    <p className="text-sm font-medium [overflow-wrap:anywhere]">{names || 'Investigation'}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {result && (
                      <button type="button" className="btn btn-xs btn-primary gap-1" onClick={() => open('result', result)}>
                        <FaEye /> View result
                      </button>
                    )}
                    {!result && canChange(lab) && (
                      <ChangeButtons
                        label="this order"
                        onEdit={() => open('order', lab)}
                        onDelete={() =>
                          remove('Delete this lab or scan order?', () => deleteInvestigation(recordId(lab)), 'Order deleted')
                        }
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          }}
        </Group>

        {showAllResults && (
          <ul className="max-h-72 divide-y divide-base-200 overflow-y-auto rounded-lg border border-base-200">
            {orders.results.map((result) => (
              <li key={recordId(result)} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {result.form?.testName || result.testName || result.investigationName || result.result?.[0]?.code || 'Lab result'}
                  </span>
                  <span className="text-xs text-base-content/60">{formatNigeriaDate(result.createdAt)}</span>
                </span>
                <button type="button" className="btn btn-xs btn-outline btn-primary" onClick={() => open('result', result)}>View</button>
              </li>
            ))}
          </ul>
        )}

        <Group
          title="Prescriptions"
          dot="bg-success"
          items={orders.prescriptions}
          failed={failed.prescriptions}
          loading={loading}
          empty="No prescription yet"
        >
          {(prescription) => (
            <div key={recordId(prescription)} className="rounded-lg border border-base-200 p-3">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Status value={prescription.status || 'pending'} />
                  <span className="text-xs text-base-content/60">Prescribed {formatNigeriaDate(prescription.createdAt)}</span>
                </div>
                {canChange(prescription) && (
                  <ChangeButtons
                    label="this prescription"
                    onEdit={() => writePrescription(prescription)}
                    onDelete={() =>
                      remove('Delete this prescription?', () => deletePrescription(recordId(prescription)), 'Prescription deleted')
                    }
                  />
                )}
              </div>
              <ul className="space-y-1 text-sm">
                {(prescription.medications || []).map((medicine, index) => (
                  <li key={index}>
                    <span className="font-medium">{medicine.drugName}</span>
                    <span className="text-base-content/70">
                      {[medicine.dosage, medicine.frequency, medicine.duration, medicine.availability].filter(Boolean).map((part) => ` • ${part}`).join('')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Group>

        <Group
          title="Procedures"
          dot="bg-secondary"
          items={orders.procedures}
          failed={failed.procedures}
          loading={loading}
          empty="No procedure yet"
        >
          {(procedure) => (
            <button
              key={recordId(procedure)}
              type="button"
              className="rounded-lg border border-base-200 p-3 text-left transition-colors hover:border-primary"
              onClick={() => open('procedure', procedure)}
            >
              <span className="mb-1 flex flex-wrap items-center gap-2">
                <Status value={procedure.status || 'scheduled'} />
                <span className="text-xs text-base-content/60">
                  {formatNigeriaDate(procedure.scheduledDate || procedure.createdAt)}
                </span>
              </span>
              <span className="block text-sm font-medium">{procedure.procedureName || 'Procedure'}</span>
            </button>
          )}
        </Group>

        <Group
          title="Admissions"
          dot="bg-primary"
          items={orders.admissions}
          failed={failed.admissions}
          loading={loading}
          empty="No admission yet"
        >
          {(admission) => (
            <button
              key={recordId(admission)}
              type="button"
              className="rounded-lg border border-base-200 p-3 text-left transition-colors hover:border-primary"
              onClick={() => open('admission', admission)}
            >
              <span className="mb-1 flex flex-wrap items-center gap-2">
                <Status value={admission.status || 'active'} />
                <span className="text-xs text-base-content/60">
                  {formatNigeriaDate(admission.admittedAt || admission.createdAt)}
                </span>
              </span>
              <span className="block text-sm font-medium [overflow-wrap:anywhere]">
                {admission.reason || admission.procedureName || 'Admission'}
              </span>
              <span className="text-xs text-base-content/60">
                Ward: {admission.ward || 'Not assigned'} • Bed: {admission.bedNumber || 'Not assigned'}
              </span>
            </button>
          )}
        </Group>
      </div>

      <OrderInvestigationModalAntenatal
        isOpen={opened?.name === 'order'}
        onClose={close}
        patientId={patientId}
        antenatalId={antenatalId}
        dependantId={dependantId || undefined}
        investigation={itemOf('order')}
        onOrderCreated={refresh}
      />
      <AddProcedureModal
        isOpen={opened?.name === 'addProcedure'}
        onClose={close}
        patientId={patientId}
        dependantId={dependantId || undefined}
        antenatalId={antenatalId}
        patient={patient}
        onProcedureCreated={async (created) => {
          await refresh();
          // The list of procedures can be a few seconds behind
          if (recordId(created)) {
            setOrders((previous) =>
              previous.procedures.some((item) => recordId(item) === recordId(created))
                ? previous
                : { ...previous, procedures: [created, ...previous.procedures] }
            );
          }
        }}
      />
      <AdmissionModal
        isOpen={opened?.name === 'admit'}
        onClose={close}
        patientId={patientId}
        dependantId={dependantId || undefined}
        antenatalId={antenatalId}
        antenatalRecord={record}
        antenatalPrescriptions={orders.prescriptions}
        antenatalInvestigations={orders.labs}
        loadingAntenatalOrders={loading}
        onAdmissionCreated={refresh}
      />
      <AdmissionDetailsModal admission={itemOf('admission')} showPrices={showPrices} onClose={close} />
      <AppointmentDetailsModal
        isOpen={Boolean(openedProcedure)}
        onClose={close}
        appointmentId={recordId(openedProcedure)}
        procedureData={
          openedProcedure && {
            ...openedProcedure,
            appointmentDate: openedProcedure.scheduledDate || openedProcedure.createdAt,
            appointmentTime: openedProcedure.startTime || '',
          }
        }
        onUpdated={refresh}
      />
      <LabResultDetailsModal
        isOpen={Boolean(openedResult)}
        onClose={close}
        labResult={openedResult}
        labResultId={recordId(openedResult)}
      />
    </section>
  );
};

export default AntenatalOrders;

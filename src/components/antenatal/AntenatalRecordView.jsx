import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { FaBaby, FaEdit, FaHistory, FaNotesMedical, FaStethoscope, FaUserFriends } from 'react-icons/fa';
import { MdPregnantWoman } from 'react-icons/md';
import KolakLoader from '@/components/common/KolakLoader';
import SendPatientModal from '@/components/modals/SendPatientModal';
import { SectionNav } from '@/components/patient-details/Section';
import { CARD_TYPE } from '@/constants/cardTypes';
import { useNotifications } from '@/contexts/NotificationContext';
import { getAnteNatalRecordByPatientId, unwrapAnteNatalRecords } from '@/services/api/anteNatalAPI';
import { getDependantById } from '@/services/api/dependantAPI';
import { getPatientById } from '@/services/api/patientsAPI';
import { normalizeAntenatalComplaints } from '@/utils/antenatalComplaints';
import { antenatalIdOf, dateOrText, pregnancyOf, staffName, visitsOf, weeksOf } from '@/utils/antenatalRecord';
import { getErrorMessage } from '@/utils/errorHandler';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import WhatChanged from '@/components/patient-details/WhatChanged';
import AntenatalOrders from './AntenatalOrders';
import DeliverySummary from './DeliverySummary';

const NEEDS_ATTENTION = /^\s*(yes|pos|reactive|\+)/i;
const fullName = (person) =>
  person?.fullName || [person?.firstName, person?.lastName].filter(Boolean).join(' ');

const Card = ({ id, icon: Icon, title, note, children }) => (
  <section id={id} className="card scroll-mt-20 border border-base-200 bg-base-100 shadow-sm">
    <div className="flex items-center justify-between gap-2 border-b border-base-200 p-3 sm:px-4">
      <h3 className="flex items-center gap-2 text-base font-bold text-base-content">
        <Icon className="h-4 w-4 shrink-0 text-primary" /> {title}
      </h3>
      {note && <span className="text-sm text-base-content/60">{note}</span>}
    </div>
    <div className="p-3 sm:p-4">{children}</div>
  </section>
);

const Nothing = ({ children }) => <p className="py-3 text-center text-sm text-base-content/60">{children}</p>;

/** Label and answer pairs. Anything not filled in says so, rather than reading as a "No". */
const Answers = ({ items }) => (
  <dl className="divide-y divide-base-200 text-sm">
    {items.map(([label, value]) => (
      <div key={label} className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
        <dt className="shrink-0 text-base-content/70">{label}</dt>
        <dd
          className={`min-w-0 text-right [overflow-wrap:anywhere] ${
            !value ? 'text-base-content/50' : NEEDS_ATTENTION.test(value) ? 'font-bold text-error' : 'font-medium'
          }`}
        >
          {value || 'Not recorded'}
        </dd>
      </div>
    ))}
  </dl>
);

const VISIT_COLUMNS = [
  ['Date', (visit) => visit.Date && formatNigeriaDate(visit.Date)],
  ['EGA', (visit) => visit.EGA],
  ['BP', (visit) => visit.bloodPressure],
  ['Weight (kg)', (visit) => visit.weight],
  ['Fundal height', (visit) => visit.heightOfFundus],
  ['Presentation & lie', (visit) => visit.presentationAndLife],
  ['P.P to brim', (visit) => visit.relationOfPPToBrim],
  ['Foetal heart', (visit) => visit.foetalHeart],
  ['Urine', (visit) => visit.urine],
  ['Next visit', (visit) => dateOrText(visit.nextVisit)],
  ['Seen by', (visit) => visit.signature || visit.recordedByName],
];

const OBSTETRIC_COLUMNS = [
  ['Date', (item) => item.Date && formatNigeriaDate(item.Date)],
  ['Duration of pregnancy', (item) => item.durationOfPregnancy],
  ['Birth weight', (item) => item.birthWeight],
  ['Complication', (item) => item.complicationInPregnancy],
  ['Delivery', (item) => item.delivery],
  ['Alive / dead', (item) => item.aliveOrDead],
  ['Age at death', (item) => item.ageAtDeath],
  ['Cause of death', (item) => item.causeOfDeath],
];

/** A table on wide screens and a card per row on phones. */
const Rows = ({ columns, rows, remarkOf = () => null }) => (
  <>
    <div className="hidden overflow-x-auto sm:block">
      <table className="table table-sm w-full">
        <thead>
          <tr>
            {columns.map(([label]) => (
              <th key={label} className="whitespace-nowrap font-semibold text-base-content/70">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <React.Fragment key={index}>
              <tr className={remarkOf(row) ? 'border-b-0' : ''}>
                {columns.map(([label, read], column) => (
                  <td key={label} className={column === 0 ? 'whitespace-nowrap font-semibold' : ''}>{read(row) || '—'}</td>
                ))}
              </tr>
              {remarkOf(row) && (
                <tr>
                  <td colSpan={columns.length} className="pt-0">
                    <p className="whitespace-pre-wrap rounded-lg bg-base-200/50 p-2 [overflow-wrap:anywhere]">
                      <span className="font-semibold">Remark: </span>{remarkOf(row)}
                    </p>
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
    <div className="space-y-3 sm:hidden">
      {rows.map((row, index) => (
        <div key={index} className="rounded-lg border border-base-200 p-3">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
            {columns.map(([label, read]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-base-content/60">{label}</dt>
                <dd className="font-medium [overflow-wrap:anywhere]">{read(row) || '—'}</dd>
              </div>
            ))}
          </dl>
          {remarkOf(row) && (
            <p className="mt-3 whitespace-pre-wrap rounded-lg bg-base-200/50 p-2 text-sm [overflow-wrap:anywhere]">
              <span className="font-semibold">Remark: </span>{remarkOf(row)}
            </p>
          )}
        </div>
      ))}
    </div>
  </>
);

/**
 * One antenatal record, shared by the doctor and medical director pages.
 * `basePath` is where that role's pages start, such as /dashboard/doctor.
 */
const AntenatalRecordView = ({ basePath }) => {
  const { patientId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { refreshQueueCount } = useNotifications();
  const dependantId = state?.dependantId || null;
  const [patient, setPatient] = useState(null);
  const [dependant, setDependant] = useState(state?.dependantSnapshot || null);
  const [records, setRecords] = useState([]);
  const [selectedId, setSelectedId] = useState(state?.recordId || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [patientResponse, recordsResponse, dependantResponse] = await Promise.all([
      getPatientById(patientId),
      getAnteNatalRecordByPatientId(patientId),
      dependantId ? getDependantById(dependantId).catch(() => null) : null,
    ]);
    const body = dependantResponse?.data?.data ?? dependantResponse?.data;
    return {
      patient: patientResponse?.data ?? patientResponse,
      records: unwrapAnteNatalRecords(recordsResponse, { isViewingDependant: Boolean(dependantId), dependantId }),
      dependant: body?.dependant || (body?.firstName ? body : null),
    };
  }, [patientId, dependantId]);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    load()
      .then((loaded) => {
        if (!current) return;
        setPatient(loaded.patient);
        setRecords(loaded.records);
        if (loaded.dependant) setDependant(loaded.dependant);
      })
      .catch((problem) => current && setError(getErrorMessage(problem)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [load, attempt]);

  const goTo = (path, extra = {}) =>
    navigate(`${basePath}${path}`, {
      state: {
        from: state?.from || 'patients',
        patientSnapshot: patient,
        dependantId,
        dependantSnapshot: dependantId ? dependant : null,
        ...extra,
      },
    });
  const backToPatient = () => goTo(`/medical-history/${patientId}`);

  if (loading) return <KolakLoader fullscreen text="Loading antenatal record..." />;
  if (error) {
    return (
      <div className="card mx-auto max-w-md border border-base-200 bg-base-100 p-6 text-center">
        <p>{error}</p>
        <button type="button" className="btn btn-primary btn-sm mt-4" onClick={() => setAttempt(attempt + 1)}>Try again</button>
      </div>
    );
  }

  const subject = dependantId ? dependant : patient;
  const subjectName = fullName(subject) || 'Patient';
  const record = records.find((item) => antenatalIdOf(item) === selectedId) || records[0];

  if (!record) {
    const canAdd =
      String(subject?.gender || '').toLowerCase() === 'female' &&
      String(subject?.cardType || '').toLowerCase() === CARD_TYPE.ANTENATAL;
    return (
      <div className="card border border-base-200 bg-base-100 p-8 text-center shadow-sm">
        <h1 className="text-lg font-bold">No antenatal record yet</h1>
        <p className="mt-1 text-sm text-base-content/70">{subjectName} does not have an antenatal record.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={backToPatient}>Back to Patient</button>
          {canAdd && (
            <button type="button" className="btn btn-success btn-sm" onClick={() => goTo(`/antenatal-records/${patientId}/new`)}>
              + Add Antenatal Record
            </button>
          )}
        </div>
      </div>
    );
  }

  const pregnancy = pregnancyOf(record);
  const visits = visitsOf(record);
  const [lastVisit = {}] = visits;
  const tests = (Array.isArray(record.routineTest) ? record.routineTest[0] : record.routineTest) || {};
  const medical = record.medicalHistories?.[0] || {};
  const family = record.familyHistories?.[0] || {};
  const obstetric = record.obstetricHistories || [];
  const complaints = normalizeAntenatalComplaints(record)
    .filter((item) => item.complaint || item.complaintHistory || item.diagnosis)
    .sort((a, b) => b.date.localeCompare(a.date));
  const hmos = (patient?.hmos || []).filter((hmo) => (dependantId ? hmo.dependantId === dependantId : !hmo.dependantId));
  const delivered = record.delivery?.deliveryAt;

  const keyFacts = [
    ['Due date (EDD)', pregnancy.EDD && formatNigeriaDate(pregnancy.EDD)],
    ['Last period (LMP)', pregnancy.LMP && formatNigeriaDate(pregnancy.LMP)],
    ['Weeks when recorded', weeksOf(record)],
    ['Visits', String(visits.length)],
    ['Last BP', lastVisit.bloodPressure],
    ['Next visit', dateOrText(lastVisit.nextVisit)],
  ];

  const sections = [
    { id: 'orders', label: 'Orders' },
    { id: 'visits', label: 'Visits', count: visits.length },
    { id: 'complaints', label: 'Complaints', count: complaints.length },
    { id: 'pregnancy', label: 'Pregnancy' },
    { id: 'tests', label: 'Routine tests' },
    { id: 'history', label: 'History' },
    { id: 'delivery', label: 'Delivery' },
    { id: 'changes', label: 'What changed' },
  ];

  return (
    <div className="space-y-4 pb-6">
      <div className="rounded-xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="hidden rounded-full bg-primary/10 p-3 text-primary sm:block"><MdPregnantWoman className="h-6 w-6" /></span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold sm:text-2xl">{subjectName}</h1>
                <span className={`badge badge-sm ${delivered ? 'badge-success' : 'badge-info'}`}>
                  {delivered ? 'Delivered' : 'Pregnant'}
                </span>
              </div>
              <p className="text-sm text-base-content/70">
                Antenatal record{patient?.hospitalId ? ` • ${patient.hospitalId}` : ''}
                {dependantId ? ` • Dependant of ${fullName(patient)}` : ''}
              </p>
              <p className="text-sm text-base-content/70">
                Created by {staffName(record.createdByName, record.createdByRole)} on {formatNigeriaDate(record.createdAt)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-outline btn-sm" onClick={backToPatient}>Back to Patient</button>
            <SendPatientModal
              patientId={patientId}
              patient={patient}
              defaultDependantId={dependantId}
              defaultDependantLabel={subjectName}
              lockSubject
              buttonLabel="Send Patient"
              onUpdated={() => {
                refreshQueueCount();
                navigate(basePath);
              }}
              allowedRoles={['nurse', 'pharmacist', 'cashier', 'hmo']}
              containerClass=""
              buttonClassName="btn btn-outline btn-primary btn-sm"
            />
            <button
              type="button"
              className="btn btn-primary btn-sm gap-2"
              onClick={() => goTo(`/antenatal-records/${patientId}/edit/${record.__originalIndex}`)}
            >
              <FaEdit /> Edit Record
            </button>
          </div>
        </div>

        {records.length > 1 && (
          <label className="mt-4 flex flex-col gap-1 rounded-lg bg-warning/10 p-3 text-sm sm:flex-row sm:items-center sm:gap-3">
            <span className="font-medium">This patient has {records.length} antenatal records. Showing:</span>
            <select
              className="select select-bordered select-sm"
              value={antenatalIdOf(record)}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {records.map((item, index) => (
                <option key={antenatalIdOf(item)} value={antenatalIdOf(item)}>
                  Record {records.length - index}, created {formatNigeriaDate(item.createdAt)}
                </option>
              ))}
            </select>
          </label>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {keyFacts.map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-lg bg-base-200/60 p-3">
              <dt className="text-xs text-base-content/70">{label}</dt>
              <dd className="mt-0.5 font-bold [overflow-wrap:anywhere]">{value || '—'}</dd>
            </div>
          ))}
        </dl>
      </div>

      <SectionNav sections={sections} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 space-y-4 xl:col-span-2">
          <AntenatalOrders
            key={antenatalIdOf(record)}
            record={record}
            patientId={patientId}
            patient={patient}
            basePath={basePath}
            showPrices={hmos.length === 0}
          />

          <Card id="complaints" icon={FaNotesMedical} title="Complaints and Diagnosis">
            {complaints.length > 0 ? (
              <div className="space-y-3">
                {complaints.map((item, index) => (
                  <div key={index} className="rounded-lg border border-base-200 p-3 text-sm">
                    {item.date && <p className="mb-2 font-semibold">{formatNigeriaDate(item.date)}</p>}
                    <dl className="space-y-2">
                      {[
                        ['Complaint', item.complaint],
                        ['History of complaint', item.complaintHistory],
                        ['Diagnosis', item.diagnosis],
                      ].map(([label, value]) => value && (
                        <div key={label}>
                          <dt className="text-xs text-base-content/70">{label}</dt>
                          <dd className="whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            ) : (
              <Nothing>No complaint recorded</Nothing>
            )}
          </Card>

          <Card id="delivery" icon={FaBaby} title="Delivery and Postnatal">
            <DeliverySummary delivery={record.delivery} />
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card id="pregnancy" icon={MdPregnantWoman} title="Present Pregnancy">
            <Answers
              items={[
                ['Date of booking', dateOrText(pregnancy.dateOfBooking)],
                ['Bleeding', pregnancy.bleeding],
                ['Headache', pregnancy.headache],
                ['Vomiting', pregnancy.vomiting],
                ['Oedema', pregnancy.oedema],
                ['Constipation', pregnancy.constipation],
                ['Urinary symptoms', pregnancy.urinarySymptoms],
                ['Jaundice', pregnancy.jaundice],
                ['Vaginal discharge', pregnancy.vaginalDischarge],
                ['F.M.F', pregnancy.FMF],
                ['Other symptoms', pregnancy.otherSymptoms],
              ]}
            />
          </Card>

          <Card id="tests" icon={FaNotesMedical} title="Routine Tests">
            <Answers
              items={[
                ['Blood group (ABO)', tests.ABO || tests.abo],
                ['Genotype', tests.GENOTYPE || tests.genotype],
                ['PCV', tests.PCV || tests.pcv],
                ['RVS', tests.RVS || tests.rvs],
                ['HBV', tests.HBV || tests.hbv],
                ['VDRL', tests.VDRL || tests.vdrl],
              ]}
            />
          </Card>

          <Card id="history" icon={FaHistory} title="Previous Medical History">
            <Answers
              items={[
                ['Heart disease', medical.heartDisease],
                ['Hypertension', medical.hypertension],
                ['Kidney', medical.kidney],
                ['Yaws or syphilis', medical.yawnOrSyphilis],
                ['Previous operation', medical.previousOperation],
                ['Others', medical.other],
              ]}
            />
          </Card>

          <Card icon={FaUserFriends} title="Family History">
            <Answers
              items={[
                ['Twins', family.twins],
                ['Malformation', family.malformation],
                ['Tuberculosis', family.tuberculosis],
              ]}
            />
          </Card>
        </div>
      </div>

      <Card id="visits" icon={FaStethoscope} title="Visits and Examinations" note={visits.length > 1 ? 'Newest first' : ''}>
        {visits.length > 0 ? (
          <Rows columns={VISIT_COLUMNS} rows={visits} remarkOf={(visit) => visit.remark} />
        ) : (
          <Nothing>No examination yet. Use Edit Record to add one.</Nothing>
        )}
      </Card>

      <Card icon={FaBaby} title="Previous Pregnancies">
        {obstetric.length > 0 ? <Rows columns={OBSTETRIC_COLUMNS} rows={obstetric} /> : <Nothing>No previous pregnancy recorded</Nothing>}
      </Card>

      <WhatChanged id="changes" antenatalId={antenatalIdOf(record)} />
    </div>
  );
};

export default AntenatalRecordView;

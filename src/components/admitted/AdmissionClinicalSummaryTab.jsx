import React, { useEffect, useState } from 'react';
import { getConsultationById } from '@/services/api/consultationAPI';
import { getExaminationByConsultationId } from '@/services/api/examinationAPI';
import { getReviewOfSystemsByConsultationId } from '@/services/api/reviewOfSystemAPI';
import { getPrescriptionsForConsultation } from '@/services/api/prescriptionsAPI';
import { getInvestigationsForConsultation } from '@/services/api/investigationRequestAPI';
import { getLabResults } from '@/services/api/labResultsAPI';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

const asList = (value) => {
  const result = unwrap(value);
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.data)) return result.data;
  return [];
};

const getId = (value) => {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return value?.id || value?._id || '';
};

const formatValue = (value) => {
  if (value === null || value === undefined || value === '') return '';
  if (Array.isArray(value)) return value.map(formatValue).filter(Boolean).join(', ');
  if (typeof value !== 'object') return String(value);

  const visibleFields = Object.entries(value)
    .filter(([key, item]) => (
      !['_id', 'id', 'createdAt', 'updatedAt', 'consultationId', 'patientId', 'dependantId'].includes(key) &&
      item !== null &&
      item !== undefined &&
      item !== ''
    ))
    .map(([key, item]) => `${key.replace(/([A-Z])/g, ' $1')}: ${formatValue(item)}`);
  return visibleFields.join(' · ');
};

const SummarySection = ({ title, children, emptyText = 'No information documented.' }) => (
  <section className="rounded-xl border border-base-300 bg-base-100">
    <h3 className="border-b border-base-200 px-4 py-3 font-semibold">{title}</h3>
    <div className="space-y-3 p-4">
      {children || <p className="text-sm text-base-content/60">{emptyText}</p>}
    </div>
  </section>
);

const SummaryList = ({ items, renderItem, emptyText = 'No information documented.' }) => {
  if (!items?.length) {
    return emptyText ? <p className="text-sm text-base-content/60">{emptyText}</p> : null;
  }
  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={item?._id || item?.id || index} className="rounded-lg bg-base-200/60 px-3 py-2 text-sm">
          {renderItem(item)}
        </li>
      ))}
    </ul>
  );
};

const LabResultDetails = ({ labResult }) => {
  if (!labResult) {
    return <p className="mt-2 text-sm text-base-content/60">No lab result recorded yet.</p>;
  }

  const formFields = Object.entries(labResult.form || {}).filter(([key, value]) => (
    !['attachments', 'attachedFiles', 'labTechnicianId', 'labTechnicianName', 'patientNames'].includes(key) &&
    value !== null &&
    value !== undefined &&
    value !== ''
  ));
  const resultRows = Array.isArray(labResult.result) ? labResult.result : [];

  if (!resultRows.length && !formFields.length && !labResult.remarks) {
    return <p className="text-sm text-base-content/60">No result details have been entered yet.</p>;
  }

  return (
    <div className="mt-2 space-y-3 rounded-lg border border-success/30 bg-success/5 p-3">
      <p className="text-sm font-semibold text-success">
        Lab result{labResult.createdAt ? ` · ${new Date(labResult.createdAt).toLocaleString()}` : ''}
      </p>
      {resultRows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="table table-xs w-full">
            <thead>
              <tr><th>Test</th><th>Result</th><th>Unit</th><th>Reference range</th><th>Flag</th></tr>
            </thead>
            <tbody>
              {resultRows.map((row, index) => (
                <tr key={`${row.code || 'result'}-${index}`}>
                  <td>{row.code || '—'}</td>
                  <td className="font-semibold">{row.value || '—'}</td>
                  <td>{row.unit || '—'}</td>
                  <td>{row.range || '—'}</td>
                  <td>{row.flag || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {formFields.length > 0 && (
        <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          {formFields.map(([key, value]) => (
            <div key={key} className="text-sm">
              <dt className="font-medium capitalize text-base-content/70">{key.replace(/([A-Z])/g, ' $1')}</dt>
              <dd className="whitespace-pre-wrap">{formatValue(value) || '—'}</dd>
            </div>
          ))}
        </dl>
      )}
      {labResult.remarks && <p className="whitespace-pre-wrap text-sm"><strong>Remarks:</strong> {labResult.remarks}</p>}
    </div>
  );
};

const AdmissionClinicalSummaryTab = ({ admission, showPrices = true, showAdmissionServices = true }) => {
  const consultationValue = admission?.consultationId || admission?.consultation;
  const consultationId = typeof consultationValue === 'object'
    ? consultationValue?.id || consultationValue?._id
    : consultationValue;
  const [clinicalData, setClinicalData] = useState(null);
  const [loading, setLoading] = useState(Boolean(consultationId));
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!consultationId) {
      setClinicalData(null);
      setLoading(false);
      setError('');
      return () => { active = false; };
    }

    setLoading(true);
    setError('');
    Promise.all([
      getConsultationById(consultationId),
      getExaminationByConsultationId(consultationId),
      getReviewOfSystemsByConsultationId(consultationId),
      getPrescriptionsForConsultation(consultationId),
      getInvestigationsForConsultation(consultationId),
    ])
      .then(async ([consultation, examination, reviews, prescriptions, investigations]) => {
        if (!active) return;
        const investigationList = asList(investigations);
        const labRequests = investigationList.filter((request) =>
          ['lab', 'laboratory'].includes(String(request.type || '').toLowerCase())
        );
        const labResultResponses = await Promise.allSettled(
          labRequests.map((request) => {
            const investigationId = getId(request._id || request.id);
            return investigationId
              ? getLabResults({ investigationRequestId: investigationId })
              : Promise.resolve([]);
          })
        );
        const labResultsByInvestigationId = {};
        let labResultsLoadError = false;
        labResultResponses.forEach((resultResponse, index) => {
          const investigationId = getId(labRequests[index]._id || labRequests[index].id);
          if (resultResponse.status === 'rejected') {
            labResultsLoadError = true;
            return;
          }
          const matchingResults = asList(resultResponse.value)
            .filter((labResult) => getId(
              labResult.investigationRequestId || labResult.investigationId || labResult.investigation
            ) === investigationId)
            .sort((first, second) =>
              new Date(second.createdAt || 0).getTime() - new Date(first.createdAt || 0).getTime()
            );
          if (matchingResults.length > 0) {
            labResultsByInvestigationId[investigationId] = matchingResults[0];
          }
        });
        if (!active) return;
        setClinicalData({
          consultation: unwrap(consultation),
          examination: unwrap(examination),
          reviews: asList(reviews),
          prescriptions: asList(prescriptions),
          investigations: investigationList,
          labResultsByInvestigationId,
          labResultsLoadError,
        });
      })
      .catch((requestError) => {
        if (!active) return;
        setError(
          requestError?.response?.data?.message ||
          requestError?.response?.data?.error ||
          'Could not load the consultation clinical details.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [consultationId]);

  if (loading) {
    return <div className="rounded-xl border border-base-300 bg-base-100 p-8 text-center text-sm">Loading doctor's clinical summary...</div>;
  }

  if (error) {
    return (
      <div role="alert" className="alert alert-error">
        <span>{error}</span>
      </div>
    );
  }

  const consultation = clinicalData?.consultation || {};
  const examination = clinicalData?.examination || {};
  const diagnosis = consultation.diagnosis || admission?.diagnosis;
  const complaints = Array.isArray(consultation.complaint) ? consultation.complaint : [];
  const hasExaminationDetails = Boolean(
    examination.generalAppearance ||
    examination.febrileStatus ||
    examination.generalNotes ||
    examination.findings?.length
  );
  const historyGroups = [
    ['Medical history', consultation.medicalHistory],
    ['Surgical history', consultation.surgicalHistory],
    ['Family history', consultation.familyHistory],
    ['Social history', consultation.socialHistory],
    ['Allergies', consultation.allergicHistory],
    ['Gynaecological history', consultation.gynaecologicalHistory],
    ['Obstetric history', consultation.obstetricHistory || consultation.obstetricsHistory],
  ].filter(([, entries]) => Array.isArray(entries) && entries.length > 0);

  return (
    <div className="space-y-4">
      {!consultationId && (
        <div className="alert alert-info">
          <span>This admission is not linked to a consultation.</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <SummarySection title="Admission instructions">
          {(admission?.reason || admission?.admissionReason) && (
            <p className="text-sm"><strong>Admission reason:</strong> {admission.reason || admission.admissionReason}</p>
          )}
          {consultation.visitReason && (
            <p className="text-sm"><strong>Visit reason:</strong> {consultation.visitReason}</p>
          )}
          {admission?.doctorInstructions && (
            <p className="whitespace-pre-wrap text-sm"><strong>Doctor's instructions:</strong> {admission.doctorInstructions}</p>
          )}
          {consultation.notes && (
            <p className="whitespace-pre-wrap text-sm"><strong>Consultation notes:</strong> {consultation.notes}</p>
          )}
          {consultation.additionalNotes && (
            <p className="whitespace-pre-wrap text-sm"><strong>Additional notes:</strong> {consultation.additionalNotes}</p>
          )}
          {!admission?.reason && !admission?.admissionReason && !consultation.visitReason &&
            !admission?.doctorInstructions && !consultation.notes && !consultation.additionalNotes &&
            <p className="text-sm text-base-content/60">No admission instructions documented.</p>}
        </SummarySection>
        <SummarySection title="Diagnosis">
          <p className="whitespace-pre-wrap text-sm">{diagnosis || 'No diagnosis documented.'}</p>
        </SummarySection>
      </div>

      {showAdmissionServices && (
        <SummarySection title="Admission services & instructions">
          <SummaryList
            items={Array.isArray(admission?.admissions) ? admission.admissions : []}
            renderItem={(item) => (
              <div className="space-y-1">
                <p className="font-semibold">{item.name || 'Admission service'}</p>
                {showPrices && item.amount != null && (
                  <p className="text-xs text-base-content/60">₦{Number(item.amount).toLocaleString()} / day</p>
                )}
                {item.coverageDays && (
                  <p className="text-xs text-base-content/60">Care-plan duration: {item.coverageDays} day(s)</p>
                )}
                {item.clinicalInstructions && (
                  <p className="whitespace-pre-wrap text-sm">
                    <strong>Doctor&apos;s instructions:</strong> {item.clinicalInstructions}
                  </p>
                )}
              </div>
            )}
            emptyText="No admission services documented."
          />
        </SummarySection>
      )}

      <SummarySection title="Presenting complaints">
        <SummaryList
          items={complaints}
          renderItem={(item) => (
            <span>
              <strong>{item.symptom || 'Complaint'}</strong>
              {item.durationInDays ? ` · ${item.durationInDays} day(s)` : ''}
              {item.notes ? ` · ${item.notes}` : ''}
            </span>
          )}
        />
      </SummarySection>

      {historyGroups.length > 0 && (
        <SummarySection title="Relevant history">
          <div className="grid gap-4 sm:grid-cols-2">
            {historyGroups.map(([title, entries]) => (
              <div key={title}>
                <h4 className="mb-2 text-sm font-semibold">{title}</h4>
                <SummaryList items={entries} renderItem={formatValue} />
              </div>
            ))}
          </div>
        </SummarySection>
      )}

      <SummarySection title="Review of systems">
        <SummaryList
          items={clinicalData?.reviews}
          renderItem={(item) => (
            <span>
              <strong>{item.system || 'System'}:</strong> {item.findings || (item.isNormal ? 'Normal' : '—')}
            </span>
          )}
        />
      </SummarySection>

      <SummarySection title="Examination findings">
        {examination.generalAppearance && <p className="text-sm"><strong>General appearance:</strong> {examination.generalAppearance}</p>}
        {examination.febrileStatus && <p className="text-sm"><strong>Febrile status:</strong> {examination.febrileStatus}</p>}
        {examination.generalNotes && <p className="whitespace-pre-wrap text-sm"><strong>Notes:</strong> {examination.generalNotes}</p>}
        {examination.findings?.length ? (
          <SummaryList
            items={examination.findings}
            renderItem={(item) => (
              <span>
                <strong>{item.system || 'Finding'}:</strong> {item.findings || (item.isNormal ? 'Normal' : '—')}
              </span>
            )}
          />
        ) : !hasExaminationDetails ? (
          <p className="text-sm text-base-content/60">No information documented.</p>
        ) : null}
      </SummarySection>

      <SummarySection title="Consultation prescriptions">
        <SummaryList
          items={clinicalData?.prescriptions?.filter((prescription) => Array.isArray(prescription.medications) && prescription.medications.length)}
          renderItem={(prescription) => (
            <div className="space-y-1">
              {(prescription.medications || []).map((medication, index) => (
                <p key={medication._id || index}>
                  <strong>{medication.drugName || medication.name || 'Medication'}</strong>
                  {' '}{[medication.dosage, medication.frequency, medication.duration, medication.instructions].filter(Boolean).join(' · ')}
                </p>
              ))}
            </div>
          )}
        />
      </SummarySection>

      <SummarySection title="Laboratory and imaging orders">
        {clinicalData?.labResultsLoadError && (
          <p role="alert" className="text-sm text-error">
            Some lab results could not be loaded. Please try again.
          </p>
        )}
        <SummaryList
          items={clinicalData?.investigations}
          renderItem={(request) => (
            <div>
              <strong className="capitalize">{request.type || 'Investigation'}</strong>
              <p>{(request.tests || []).map((test) => test.name || formatValue(test)).join(', ') || 'No tests listed'}</p>
              {request.priority && <p className="text-xs text-base-content/60">Priority: {request.priority}</p>}
              {['lab', 'laboratory'].includes(String(request.type || '').toLowerCase()) && (
                <LabResultDetails
                  labResult={clinicalData?.labResultsByInvestigationId?.[getId(request._id || request.id)]}
                />
              )}
            </div>
          )}
        />
      </SummarySection>
    </div>
  );
};

export default AdmissionClinicalSummaryTab;

import SystemFindings from './SystemFindings';
import { getReviewOfSystemsTemplates } from '@/services/api/reviewOfSystemAPI';
import { getExaminationTemplates } from '@/services/api/examinationAPI';
import { REVIEW_OF_SYSTEMS } from '@/constants/reviewOfSystem';
import { EXAMINATION_SYSTEMS } from '@/utils/clinicalAssessment';

const Section = ({ title, children }) => (
  <div className="card bg-base-100 shadow-sm">
    <div className="card-body p-4">
      <h3 className="card-title text-lg font-semibold text-base-content mb-3">
        {title} <span className="text-sm font-normal text-base-content/60">(optional)</span>
      </h3>
      {children}
    </div>
  </div>
);

/** Review of Systems and Examination, filled in on the new consultation form itself. */
const ClinicalAssessmentFields = ({ reviews, onReviewsChange, examination, onExaminationChange, disabled }) => (
  <>
    <Section title="Review of Systems">
      <SystemFindings
        entries={reviews}
        onChange={onReviewsChange}
        systems={Object.values(REVIEW_OF_SYSTEMS)}
        getTemplates={getReviewOfSystemsTemplates}
        addLabel="Add another system"
        disabled={disabled}
      />
    </Section>
    <Section title="Examination">
      <textarea
        aria-label="General examination notes"
        className="textarea textarea-bordered w-full text-base mb-3"
        placeholder="General examination notes"
        value={examination.generalNotes}
        onChange={(event) => onExaminationChange({ ...examination, generalNotes: event.target.value })}
        disabled={disabled}
      />
      <SystemFindings
        entries={examination.findings}
        onChange={(findings) => onExaminationChange({ ...examination, findings })}
        systems={EXAMINATION_SYSTEMS}
        getTemplates={getExaminationTemplates}
        addLabel="Add another finding"
        disabled={disabled}
      />
    </Section>
  </>
);

export default ClinicalAssessmentFields;

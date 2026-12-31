import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import SwitchPrincipalModal from '@/components/modals/SwitchPrincipalModal';

const initials = (firstName = '', lastName = '') =>
  `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || '?';

const ViewPatientModal = ({
  patientId,
  patient,
  enableTransfer = false,
  onTransferSuccess,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [switchSubject, setSwitchSubject] = useState(null);

  const dependants = patient?.dependants || [];

  const goTo = (subject) => {
    setIsOpen(false);
    if (subject.type === 'dependant') {
      navigate(`${location.pathname}?dependantId=${subject.id}`, {
        state: { dependantId: subject.id, dependantSnapshot: subject.raw },
      });
    } else {
      navigate(location.pathname, { state: {} });
    }
  };

  const open = () => {
    if (dependants.length === 0 && !enableTransfer) {
      goTo({ type: 'patient', id: patientId });
      return;
    }
    setIsOpen(true);
  };

  const subjects = [
    {
      id: patientId,
      type: 'patient',
      firstName: patient?.firstName,
      lastName: patient?.lastName,
      description: patient?.hospitalId || 'Principal patient',
      raw: patient,
    },
    ...dependants.map((dependant) => ({
      id: dependant.id,
      type: 'dependant',
      firstName: dependant.firstName,
      lastName: dependant.lastName,
      description: dependant.relationshipType || 'Dependant',
      raw: dependant,
    })),
  ];

  return (
    <>
      <button type="button" className="btn btn-outline btn-primary btn-sm rounded-xl" onClick={open}>
        View Patient
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="fixed inset-0 cursor-default bg-black/60"
            aria-label="Close patient selector"
            onClick={() => setIsOpen(false)}
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="patient-selector-title"
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
          >
            <header className="border-b border-base-200 bg-base-200/40 px-6 py-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                    Patient profiles
                  </p>
                  <h2 id="patient-selector-title" className="mt-1 text-xl font-bold text-base-content">
                    Choose a profile
                  </h2>
                  <p className="mt-1 text-sm text-base-content/60">
                    Open a profile, or change who the principal is. Everyone stays on the same card.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-circle"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
            </header>

            <div className="max-h-[65vh] space-y-3 overflow-y-auto p-5">
              {subjects.map((subject) => {
                const isPatient = subject.type === 'patient';
                return (
                  <article
                    key={`${subject.type}-${subject.id}`}
                    className="flex flex-col gap-3 rounded-xl border border-base-300 bg-base-100 p-4 transition-colors hover:border-primary/40 sm:flex-row sm:items-center"
                  >
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${isPatient ? 'bg-primary/10 text-primary' : 'bg-secondary/10 text-secondary'}`}>
                      {initials(subject.firstName, subject.lastName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-semibold text-base-content">
                        {`${subject.firstName || ''} ${subject.lastName || ''}`.trim() || 'Patient'}
                      </h3>
                      <p className="mt-0.5 truncate text-sm capitalize text-base-content/60">
                        {subject.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => goTo(subject)}
                      >
                        View
                      </button>
                      {enableTransfer && (!isPatient || dependants.length > 0) && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          title={isPatient
                            ? 'Switch roles with one of the dependants on this family card'
                            : 'Switch roles: this dependant becomes the principal on the same family card'}
                          onClick={() => {
                            setIsOpen(false);
                            setSwitchSubject(subject);
                          }}
                        >
                          Switch principal
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      <SwitchPrincipalModal
        isOpen={Boolean(switchSubject)}
        onClose={() => setSwitchSubject(null)}
        patient={patient}
        dependant={switchSubject?.type === 'dependant' ? switchSubject.raw : null}
        dependants={dependants}
        // Either way the result is a new principal, so open their profile.
        onSuccess={(result) => onTransferSuccess?.({ type: 'dependant' }, result)}
      />
    </>
  );
};

export default ViewPatientModal;

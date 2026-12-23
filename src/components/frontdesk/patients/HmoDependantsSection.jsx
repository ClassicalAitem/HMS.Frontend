import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MdDeleteOutline } from 'react-icons/md';
import { FaShieldAlt } from 'react-icons/fa';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { normalizeCardTypes } from '@/constants/cardTypes';
import { EmptyLine, Section, StatusPill } from '@/components/patient-details/Section';

const initials = (person) =>
  `${(person.firstName || '').charAt(0)}${(person.lastName || '').charAt(0)}`.toUpperCase() || '?';

const HmoPlans = ({ plans, onDelete }) => {
  if (plans.length === 0) return <p className="text-sm text-base-content/60">No HMO plan</p>;
  return (
    <ul className="space-y-3">
      {plans.map((hmo) => {
        const expired = hmo.expiresAt && new Date(hmo.expiresAt) < new Date();
        return (
          <li key={hmo.id} className="flex items-start justify-between gap-2 text-sm">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {hmo.provider || 'Unknown provider'}
                <StatusPill tone={expired ? 'bad' : 'good'}>{expired ? 'Expired' : 'Active'}</StatusPill>
              </p>
              <p className="mt-0.5 text-base-content/60">
                {[
                  hmo.plan,
                  hmo.memberId && `Member ID ${hmo.memberId}`,
                  hmo.expiresAt && `${expired ? 'Expired' : 'Expires'} ${formatNigeriaDate(hmo.expiresAt)}`,
                ].filter(Boolean).join(', ')}
              </p>
            </div>
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(hmo)}
                className="btn btn-ghost btn-sm btn-circle shrink-0 text-error"
                aria-label={`Delete ${hmo.provider || 'HMO'} plan`}
                title="Delete HMO plan"
              >
                <MdDeleteOutline size={18} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
};

const PersonCard = ({ person, subtitle, isViewing, onOpen, plans, onDeleteHmo, actions }) => {
  const name = [person.firstName, person.middleName && `${person.middleName.charAt(0)}.`, person.lastName]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={`flex flex-col rounded-xl border p-4 ${isViewing ? 'border-primary bg-primary/5' : 'border-base-300'}`}>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
          {initials(person)}
        </span>
        <div className="min-w-0 flex-1">
          {isViewing ? (
            <p className="font-semibold">{name}</p>
          ) : (
            <button type="button" onClick={onOpen} className="text-left font-semibold hover:text-primary hover:underline">
              {name}
            </button>
          )}
          <p className="text-sm text-base-content/60 first-letter:uppercase">{subtitle}</p>
        </div>
        {isViewing && <span className="text-sm font-medium text-primary">Viewing</span>}
      </div>
      <div className="mt-3 flex-1 border-t border-base-300 pt-3">
        <HmoPlans plans={plans} onDelete={onDeleteHmo} />
      </div>
      {actions && <div className="-mb-1 -ml-3 mt-2 flex flex-wrap">{actions}</div>}
    </div>
  );
};

const SmallAction = ({ danger, ...props }) => (
  <button type="button" className={`btn btn-ghost btn-sm ${danger ? 'text-error' : 'text-primary'}`} {...props} />
);

const HmoDependantsSection = ({
  id,
  patient,
  isTransitionLoading,
  viewingDependantId,
  readOnly = false,
  baseRoute,
  onAddHmo,
  onEditHmo,
  onAddDependant,
  onEditDependant,
  onAddHmoForDependant,
  onEditHmoForDependant,
  onDeleteHmo,
  onDeleteDependant,
}) => {
  const navigate = useNavigate();
  if (!patient || isTransitionLoading) {
    return (
      <Section id={id} icon={FaShieldAlt} title="HMO and dependants">
        <div className="skeleton h-32 w-full" />
      </Section>
    );
  }

  const patientId = patient.id || patient._id;
  const dependants = patient.dependants || [];
  const plansOf = (dependantId) =>
    (patient.hmos || []).filter((hmo) =>
      dependantId ? String(hmo.dependantId) === String(dependantId) : !hmo.dependantId
    );
  const canAddDependant = normalizeCardTypes(patient.cardTypes, patient.cardType)
    .some((type) => type === 'family' || type === 'company');
  const canManage = !readOnly && !viewingDependantId;
  const deleteHmo = readOnly ? undefined : onDeleteHmo;

  return (
    <Section
      id={id}
      icon={FaShieldAlt}
      title="HMO and dependants"
      action={canManage && (
        <div className="flex flex-wrap items-center gap-2">
          {dependants.length > 0 && <SmallAction onClick={onEditDependant}>Edit dependant</SmallAction>}
          <button
            type="button"
            disabled={!canAddDependant}
            onClick={onAddDependant}
            className="btn btn-outline btn-primary btn-sm rounded-xl"
          >
            Add dependant
          </button>
        </div>
      )}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <PersonCard
          person={patient}
          subtitle={`Main patient, ${patient.hospitalId || 'no hospital ID'}`}
          isViewing={!viewingDependantId}
          onOpen={() => navigate(`${baseRoute}/${patientId}`)}
          plans={plansOf(null)}
          onDeleteHmo={deleteHmo}
          actions={canManage && (
            <>
              <SmallAction onClick={onAddHmo}>Add HMO</SmallAction>
              {plansOf(null).length > 0 && <SmallAction onClick={onEditHmo}>Edit HMO</SmallAction>}
            </>
          )}
        />
        {dependants.map((dependant) => (
          <PersonCard
            key={dependant.id}
            person={dependant}
            subtitle={[
              dependant.relationshipType || 'Dependant',
              dependant.gender,
              dependant.dob && `born ${formatNigeriaDate(dependant.dob)}`,
            ].filter(Boolean).join(', ')}
            isViewing={String(dependant.id) === String(viewingDependantId)}
            onOpen={() =>
              navigate(`${baseRoute}/${patientId}?dependantId=${dependant.id}`, {
                state: { patientSnapshot: patient, dependantId: dependant.id, dependantSnapshot: dependant },
              })
            }
            plans={plansOf(dependant.id)}
            onDeleteHmo={deleteHmo}
            actions={!readOnly && (
              <>
                <SmallAction onClick={() => onAddHmoForDependant(dependant)}>Add HMO</SmallAction>
                {plansOf(dependant.id).length > 0 && (
                  <SmallAction onClick={() => onEditHmoForDependant(dependant)}>Edit HMO</SmallAction>
                )}
                {onDeleteDependant && (
                  <SmallAction danger onClick={() => onDeleteDependant(dependant)}>Delete</SmallAction>
                )}
              </>
            )}
          />
        ))}
      </div>
      {dependants.length === 0 && (
        <EmptyLine>
          No dependants.{canManage && !canAddDependant && ' Add a family or company card to this patient first.'}
        </EmptyLine>
      )}
    </Section>
  );
};

export default HmoDependantsSection;

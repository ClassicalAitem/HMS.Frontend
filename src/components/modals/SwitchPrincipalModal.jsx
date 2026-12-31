import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { swapPrincipal } from '@/services/api/profileTransferAPI';
import { getErrorMessage } from '@/utils/errorHandler';

const relationshipOptions = [
  ['mother', 'Mother'],
  ['father', 'Father'],
  ['spouse', 'Spouse'],
  ['child', 'Child'],
  ['sibling', 'Sibling'],
  ['others', 'Other'],
];

const fullName = (person) =>
  [person?.firstName, person?.lastName].filter(Boolean).join(' ');

const initials = (person) =>
  `${person?.firstName?.charAt(0) || ''}${person?.lastName?.charAt(0) || ''}`.toUpperCase() || '?';

const PersonRow = ({ person, from, to, tone }) => (
  <div className="flex items-center gap-3">
    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${tone}`}>
      {initials(person)}
    </div>
    <div className="min-w-0 flex-1">
      <p className="truncate font-semibold text-base-content">{fullName(person) || 'Patient'}</p>
      <p className="text-xs text-base-content/60">
        {from} <span className="mx-1">→</span>
        <span className="font-semibold text-base-content">{to}</span>
      </p>
    </div>
  </div>
);

const SwitchPrincipalModal = ({
  isOpen,
  onClose,
  patient,
  dependant: presetDependant,
  dependants = [],
  onSuccess,
}) => {
  const [selectedId, setSelectedId] = useState('');
  const [phone, setPhone] = useState('');
  const [relationshipType, setRelationshipType] = useState('spouse');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Only members of this principal's own family list can take over as principal.
  const familyMembers = presetDependant ? [presetDependant] : dependants;
  const dependant = familyMembers.find((member) => member.id === selectedId) || null;

  useEffect(() => {
    if (isOpen) {
      setSelectedId(presetDependant?.id || '');
      setRelationshipType('spouse');
    }
  }, [isOpen, presetDependant?.id]);

  useEffect(() => {
    setPhone(dependant?.phone || '');
  }, [dependant?.id, dependant?.phone]);

  if (!isOpen) return null;

  const principalName = fullName(patient) || 'Current principal';
  const dependantName = fullName(dependant) || 'Dependant';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const result = await swapPrincipal({
        patientId: patient?.id,
        dependantId: dependant?.id,
        phone: phone.trim() || undefined,
        relationshipType,
      });
      toast.success(`${dependantName} is now the principal patient`);
      onSuccess?.(result);
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not switch roles'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="fixed inset-0 cursor-default bg-black/60"
        aria-label="Close switch dialog"
        onClick={() => !isSubmitting && onClose()}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="switch-principal-title"
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
      >
        <header className="border-b border-base-200 bg-base-200/40 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Same card
              </p>
              <h2 id="switch-principal-title" className="mt-1 text-xl font-bold text-base-content">
                Switch principal patient
              </h2>
              <p className="mt-1 text-sm text-base-content/60">
                Both stay on the same family card. Only their roles change.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-circle"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 p-6">
            {!presetDependant && (
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-base-content">
                  Who becomes the principal patient?
                </p>
                {familyMembers.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-base-300 p-3 text-sm text-base-content/60">
                    This family card has no dependants to switch with.
                  </p>
                ) : (
                  <div className="max-h-52 space-y-2 overflow-y-auto">
                    {familyMembers.map((member) => {
                      const selected = selectedId === member.id;
                      return (
                        <label
                          key={member.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${selected ? 'border-primary bg-primary/5' : 'border-base-300 hover:border-primary/40'}`}
                        >
                          <input
                            type="radio"
                            className="radio radio-primary radio-sm"
                            name="newPrincipal"
                            value={member.id}
                            checked={selected}
                            onChange={() => setSelectedId(member.id)}
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-base-content">
                              {fullName(member) || 'Dependant'}
                            </span>
                            <span className="block truncate text-xs capitalize text-base-content/60">
                              {member.relationshipType || 'Dependant'}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {dependant && (
            <>
            <div className="space-y-3 rounded-xl border border-base-300 bg-base-200/30 p-4">
              <PersonRow
                person={dependant}
                from="Dependant"
                to="Principal patient"
                tone="bg-primary/10 text-primary"
              />
              <div className="border-t border-dashed border-base-300" />
              <PersonRow
                person={patient}
                from="Principal patient"
                to="Dependant"
                tone="bg-secondary/10 text-secondary"
              />
              <p className="pt-1 text-xs text-base-content/60">
                Other dependants move under {dependantName}. Everyone keeps their own records and history.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="switch-relationship" className="block text-sm font-medium text-base-content">
                {principalName} is {dependantName}'s
              </label>
              <select
                id="switch-relationship"
                className="select select-bordered w-full"
                value={relationshipType}
                onChange={(event) => setRelationshipType(event.target.value)}
              >
                {relationshipOptions.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="switch-phone" className="block text-sm font-medium text-base-content">
                {dependantName}'s phone number{' '}
                <span className="font-normal text-base-content/50">(optional)</span>
              </label>
              <input
                id="switch-phone"
                className="input input-bordered w-full"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                maxLength={20}
                placeholder="Phone number"
                autoComplete="tel"
              />
              <p className="text-xs text-base-content/50">
                If left blank, their saved number is kept, or {principalName}'s number is used.
              </p>
            </div>
            </>
            )}
          </div>

          <footer className="flex justify-end gap-2 border-t border-base-200 bg-base-200/30 px-6 py-4">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting || !dependant}>
              {isSubmitting && <span className="loading loading-spinner loading-sm" />}
              {isSubmitting ? 'Switching...' : 'Switch roles'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
};

export default SwitchPrincipalModal;

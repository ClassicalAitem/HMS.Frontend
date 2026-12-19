import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { getPatients } from '@/services/api/patientsAPI';
import {
  transferDependantToPatient,
  transferPatientToDependant,
} from '@/services/api/profileTransferAPI';
import { getErrorMessage } from '@/utils/errorHandler';
import { CARD_TYPE, normalizeCardTypes } from '@/constants/cardTypes';

const relationshipOptions = [
  ['mother', 'Mother'],
  ['father', 'Father'],
  ['spouse', 'Spouse'],
  ['child', 'Child'],
  ['sibling', 'Sibling'],
  ['others', 'Other'],
];

const ProfileTransferModal = ({
  isOpen,
  onClose,
  isViewingDependant,
  patient,
  dependant,
  onSuccess,
}) => {
  const [search, setSearch] = useState('');
  const [principals, setPrincipals] = useState([]);
  const [selectedPrincipalId, setSelectedPrincipalId] = useState('');
  const [relationshipType, setRelationshipType] = useState('spouse');
  const [phone, setPhone] = useState('');
  const [isLoadingPrincipals, setIsLoadingPrincipals] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || isViewingDependant || search.trim().length < 2) {
      setPrincipals([]);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setIsLoadingPrincipals(true);
      try {
        const result = await getPatients({ search: search.trim(), limit: 10 });
        if (active) {
          setPrincipals(
            (result?.data || []).filter((item) => {
              const cardTypes = normalizeCardTypes(item.cardTypes, item.cardType);
              return item.id !== patient?.id &&
                (cardTypes.includes(CARD_TYPE.FAMILY) || cardTypes.includes(CARD_TYPE.COMPANY));
            }),
          );
        }
      } catch (error) {
        if (active) toast.error(getErrorMessage(error, 'Could not search patients'));
      } finally {
        if (active) setIsLoadingPrincipals(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, isViewingDependant, search, patient?.id]);

  useEffect(() => {
    if (isOpen) return;
    setSearch('');
    setPrincipals([]);
    setSelectedPrincipalId('');
    setRelationshipType('spouse');
    setPhone('');
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && isViewingDependant) {
      setPhone(dependant?.phone || '');
    }
  }, [isOpen, isViewingDependant, dependant?.phone]);

  if (!isOpen) return null;

  const subject = isViewingDependant ? dependant : patient;
  const subjectName = [subject?.firstName, subject?.lastName].filter(Boolean).join(' ');

  const handleSubmit = async (event) => {
    event.preventDefault();
    const warning = isViewingDependant
      ? 'This will make this dependant a principal patient. Their clinical and payment history will remain linked to the same person.'
      : 'This will move this patient under the selected principal. Their existing dependants will also move to that principal, and the patient history will stay with this person.';
    if (!window.confirm(`${warning}\n\nContinue?`)) return;

    setIsSubmitting(true);
    try {
      const result = isViewingDependant
        ? await transferDependantToPatient({
            dependantId: dependant?.id,
            phone,
          })
        : await transferPatientToDependant({
            patientId: patient?.id,
            guardianPatientId: selectedPrincipalId,
            relationshipType,
          });
      toast.success(
        isViewingDependant
          ? 'Dependant is now a principal patient'
          : 'Patient has been transferred to the selected principal',
      );
      onSuccess?.(result);
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Profile transfer failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="fixed inset-0 cursor-default bg-black/60"
        aria-label="Close transfer dialog"
        onClick={() => !isSubmitting && onClose()}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-transfer-title"
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
      >
        <header className="border-b border-base-200 bg-base-200/40 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Transfer</p>
              <h2 id="profile-transfer-title" className="mt-1 text-xl font-bold text-base-content">
                {isViewingDependant
                  ? 'Make dependant a principal patient'
                  : 'Move patient under another principal'}
              </h2>
              <p className="mt-1 text-sm text-base-content/60">
                {subjectName || 'This profile'} keeps the same identity and history.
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
            {isViewingDependant ? (
              <div className="space-y-1.5">
                <label htmlFor="transfer-phone" className="block text-sm font-medium text-base-content">
                  Patient phone number
                </label>
                <input
                  id="transfer-phone"
                  className="input input-bordered w-full"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  maxLength={20}
                  required
                  autoComplete="tel"
                />
                <p className="text-xs text-base-content/50">
                  A principal patient profile requires its own contact number.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="transfer-search" className="block text-sm font-medium text-base-content">
                    Find receiving principal
                  </label>
                  <input
                    id="transfer-search"
                    className="input input-bordered w-full"
                    type="search"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setSelectedPrincipalId('');
                    }}
                    placeholder="Search by name, phone, or hospital number"
                    required
                  />
                </div>

                {(isLoadingPrincipals || search.trim().length >= 2) && (
                  <div className="max-h-52 space-y-2 overflow-y-auto">
                    {isLoadingPrincipals && (
                      <p className="flex items-center gap-2 text-sm text-base-content/60">
                        <span className="loading loading-spinner loading-xs" /> Searching...
                      </p>
                    )}
                    {!isLoadingPrincipals && principals.length === 0 && (
                      <p className="rounded-lg border border-dashed border-base-300 p-3 text-sm text-base-content/60">
                        No matching principal with family or company coverage was found.
                      </p>
                    )}
                    {principals.map((principal) => {
                      const selected = selectedPrincipalId === principal.id;
                      return (
                        <label
                          key={principal.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${selected ? 'border-primary bg-primary/5' : 'border-base-300 hover:border-primary/40'}`}
                        >
                          <input
                            type="radio"
                            className="radio radio-primary radio-sm"
                            name="receivingPrincipal"
                            value={principal.id}
                            checked={selected}
                            onChange={() => setSelectedPrincipalId(principal.id)}
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-base-content">
                              {principal.firstName} {principal.lastName}
                            </span>
                            <span className="block truncate text-xs text-base-content/60">
                              {principal.hospitalId} · {principal.phone}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="transfer-relationship" className="block text-sm font-medium text-base-content">
                    Relationship to principal
                  </label>
                  <select
                    id="transfer-relationship"
                    className="select select-bordered w-full"
                    value={relationshipType}
                    onChange={(event) => setRelationshipType(event.target.value)}
                  >
                    {relationshipOptions.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          <footer className="flex justify-end gap-2 border-t border-base-200 bg-base-200/30 px-6 py-4">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={
                isSubmitting ||
                (isViewingDependant ? !phone.trim() : !selectedPrincipalId)
              }
            >
              {isSubmitting && <span className="loading loading-spinner loading-sm" />}
              {isSubmitting ? 'Transferring...' : 'Confirm transfer'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
};

export default ProfileTransferModal;

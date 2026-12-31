import React, { useMemo, useState, useEffect } from 'react';
import { FaTimes } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { updateDependant } from '@/services/api/dependantAPI';
import { getErrorMessage } from '@/utils/errorHandler';
import { useAppSelector } from '@/store/hooks';
import {
  CARD_TYPE,
  CARD_TYPE_LABELS,
  MAX_CARD_LIMIT,
  getDependantCardTypes,
  canAddCard,
  getDependantFirstCard,
  normalizeCardTypes,
} from '@/constants/cardTypes';

const EditDependantModal = ({ isOpen, onClose, patient, initialDependantId, onSuccess }) => {
  const { user } = useAppSelector((state) => state.auth);
  const userRole = (user?.role || user?.accountType || '').toLowerCase().trim().replace(/_/g, '-');
  const canEditCardType = ['frontdesk', 'front-desk', 'super-admin', 'admin', 'developer'].includes(userRole) || !userRole;
  const dependants = useMemo(() => patient?.dependants || [], [patient]);
  const [selectedDependantId, setSelectedDependantId] = useState('');
  const selectedDependant = dependants.find((d) => (d.id || d._id) === selectedDependantId) || {};
  const guardianCardTypes = useMemo(
    () => normalizeCardTypes(patient?.cardTypes, patient?.cardType),
    [patient?.cardTypes, patient?.cardType],
  );
  const existingCardTypes = getDependantCardTypes(selectedDependant);
  const firstCard = getDependantFirstCard(getDependantCardTypes(selectedDependant, guardianCardTypes));
  const [form, setForm] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    dob: '',
    gender: '',
    relationshipType: '',
    cardType: '',
    cardTypes: [],
    familyName: '',
    companyName: ''
  });
  const addedCardTypes = form.cardTypes.filter((type) =>
    !existingCardTypes.includes(type) &&
    !(type === CARD_TYPE.FAMILY && guardianCardTypes.includes(CARD_TYPE.FAMILY))
  );
  // Cards they hold already, plus the ones they are allowed to add
  const heldCards = getDependantCardTypes(selectedDependant, guardianCardTypes);
  const offeredCards = Object.entries(CARD_TYPE_LABELS).filter(([type]) =>
    form.cardTypes.includes(type) ||
    heldCards.includes(type) ||
    canAddCard(type, heldCards, form.gender, getDependantFirstCard(guardianCardTypes) || null)
  );
  const cardTypesChanged =
    form.cardTypes.length !== existingCardTypes.length ||
    form.cardTypes.some((type) => !existingCardTypes.includes(type));
  const cardSelectionChanged =
    form.cardType !== (selectedDependant.cardType || existingCardTypes[0] || '');
  const inheritedFamilyRegistered =
    guardianCardTypes.includes(CARD_TYPE.FAMILY) &&
    form.cardTypes.includes(CARD_TYPE.FAMILY);
  const [isLoading, setIsLoading] = useState(false);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  useEffect(() => {
    if (isOpen && dependants.length > 0) {
      const targetId = (initialDependantId && dependants.find(d => (d.id || d._id) === initialDependantId))
        ? initialDependantId
        : (dependants[0]?.id || dependants[0]?._id || '');
      setSelectedDependantId(targetId);
      const initial = dependants.find(d => (d.id || d._id) === targetId) || dependants[0] || {};
      const initialCardTypes = getDependantCardTypes(initial, guardianCardTypes);
      setForm({
        firstName: initial.firstName || '',
        middleName: initial.middleName || '',
        lastName: initial.lastName || '',
        dob: initial.dob ? String(initial.dob).split('T')[0] : '',
        gender: (initial.gender || '').toLowerCase(),
        relationshipType: initial.relationshipType || '',
        cardType: initialCardTypes.includes(initial.cardType)
          ? initial.cardType
          : initialCardTypes[0] || '',
        cardTypes: initialCardTypes,
        familyName: initial.familyName || '',
        companyName: initial.companyName || ''
      });
      setPaymentConfirmed(false);
    } else {
      setSelectedDependantId('');
      setForm({ firstName: '', middleName: '', lastName: '', dob: '', gender: '', relationshipType: '', cardType: '', cardTypes: [], familyName: '', companyName: '' });
      setPaymentConfirmed(false);
    }
  }, [isOpen, dependants, initialDependantId, guardianCardTypes]);

  if (!isOpen || !patient) return null;

  const onSelectChange = (id) => {
    setSelectedDependantId(id);
    const selected = dependants.find(d => (d.id || d._id) === id) || {};
    const selectedCardTypes = getDependantCardTypes(selected, guardianCardTypes);
    setForm({
      firstName: selected.firstName || '',
      middleName: selected.middleName || '',
      lastName: selected.lastName || '',
      dob: selected.dob || '',
      gender: (selected.gender || '').toLowerCase(),
      relationshipType: selected.relationshipType || '',
      cardType: selectedCardTypes.includes(selected.cardType)
        ? selected.cardType
        : selectedCardTypes[0] || '',
      cardTypes: selectedCardTypes,
      familyName: selected.familyName || '',
      companyName: selected.companyName || ''
    });
    setPaymentConfirmed(false);
  };

const handleChange = (field, value) =>
  setForm(prev => ({ ...prev, [field]: value }));

  const validate = () => {
    if (!selectedDependantId) return 'Please select a dependant to update';
    if (!form.firstName || !form.lastName || !form.relationshipType) {
      return 'First name, last name, and relationship type are required';
    }
    if (canEditCardType && (form.cardTypes.length === 0 || form.cardTypes.length > MAX_CARD_LIMIT)) {
      return `A dependant profile must have between 1 and ${MAX_CARD_LIMIT} card types`;
    }
    const inheritedFamilySelected =
      form.cardType === CARD_TYPE.FAMILY &&
      guardianCardTypes.includes(CARD_TYPE.FAMILY) &&
      !form.cardTypes.includes(CARD_TYPE.FAMILY);
    if (canEditCardType && !form.cardTypes.includes(form.cardType) && !inheritedFamilySelected) {
      return 'The active card type must be registered';
    }
    if (canEditCardType && addedCardTypes.length > 0 && !paymentConfirmed) {
      return 'Confirm that payment for the added card types was verified outside HMS';
    }
    if (canEditCardType && form.cardTypes.includes(CARD_TYPE.FAMILY) && !inheritedFamilyRegistered && !form.familyName.trim()) return 'Family name is required for a family card';
    if (canEditCardType && form.cardTypes.includes(CARD_TYPE.COMPANY) && !form.companyName.trim()) return 'Company name is required for a company card';
    if (form.dob) {
      const isoPattern = /^\d{4}-\d{2}-\d{2}$/; // YYYY-MM-DD
      if (!isoPattern.test(form.dob)) return 'Date of birth must be in YYYY-MM-DD format';
      const d = new Date(form.dob);
      if (Number.isNaN(d.getTime())) return 'Invalid date of birth';
    }
    return null;
  };

  const collectChangedFields = () => {
    const original = dependants.find(d => (d.id || d._id) === selectedDependantId) || {};
    const payload = {};
    Object.entries(form).forEach(([key, val]) => {
      if (['cardType', 'cardTypes', 'familyName', 'companyName'].includes(key)) return;
      const origVal = (original[key] || '').toString().toLowerCase();
      const newVal = (val || '').toString().toLowerCase();
      if (val !== undefined && newVal !== origVal) payload[key] = val || null;
    });
    if (canEditCardType && (cardTypesChanged || cardSelectionChanged)) {
      payload.cardTypes = form.cardTypes;
      payload.cardType = form.cardType;
      if (form.cardTypes.includes(CARD_TYPE.FAMILY) && !inheritedFamilyRegistered) payload.familyName = form.familyName || null;
      if (form.cardTypes.includes(CARD_TYPE.COMPANY)) payload.companyName = form.companyName || null;
      if (addedCardTypes.length > 0) payload.paymentConfirmed = true;
    }
    return payload;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate();
    if (err) { toast.error(getErrorMessage(err)); return; }

    const updates = collectChangedFields();
    if (Object.keys(updates).length === 0) {
      toast('No changes detected', { icon: 'ℹ️' });
      return;
    }
    setIsLoading(true);
    try {
      const promise = updateDependant(selectedDependantId, updates);
      toast.promise(promise, {
        loading: 'Updating dependant...',
        success: 'Dependant updated successfully',
        error: (e) => getErrorMessage(e, 'Failed to update dependant'),
      }, { duration: 3000 });

      await promise;
      onSuccess && onSuccess();
      onClose();
    } catch (e) {
      console.error('EditDependantModal error', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => onClose();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={handleCancel} />

      {/* Modal */}
      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl card bg-base-100">
        <div className="p-6 card-body">
          {/* Header */}
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-base-content">Edit Dependant</h2>
            <button type="button" onClick={handleCancel} className="btn btn-ghost btn-sm btn-circle">
              <FaTimes className="w-4 h-4" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Dependant selection */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="block mb-1 text-sm text-base-content/70">Dependant</label>
                <select
                  className="w-full select select-bordered"
                  value={selectedDependantId}
                  onChange={(e) => onSelectChange(e.target.value)}
                  required
                  disabled={dependants.length === 0}
                >
                  {dependants.length === 0 && <option value="">No dependants</option>}
                  {dependants.map((d) => (
                    <option key={d.id || d._id || `${d.firstName}-${d.lastName}`} value={d.id || d._id || ''}>
                      {d.firstName} {d.middleName ? d.middleName + ' ' : ''}{d.lastName} ({d.relationshipType || 'N/A'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 text-sm text-base-content/70">Date of Birth</label>
                <input
                  type="date"
                  className="w-full input input-bordered"
                  value={form.dob}
                  onChange={(e) => handleChange('dob', e.target.value)}
                />
              </div>
            </div>

            {/* Editable fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block mb-1 text-sm text-base-content/70">First Name</label>
                <input
                  type="text"
                  className="w-full input input-bordered"
                  value={form.firstName}
                  onChange={(e) => handleChange('firstName', e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block mb-1 text-sm text-base-content/70">Middle Name</label>
                <input
                  type="text"
                  className="w-full input input-bordered"
                  value={form.middleName}
                  onChange={(e) => handleChange('middleName', e.target.value)}
                />
              </div>
              <div>
                <label className="block mb-1 text-sm text-base-content/70">Last Name</label>
                <input
                  type="text"
                  className="w-full input input-bordered"
                  value={form.lastName}
                  onChange={(e) => handleChange('lastName', e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block mb-1 text-sm text-base-content/70">Gender</label>
                <select
                  className="w-full select select-bordered"
                  value={form.gender}
                  onChange={(e) => handleChange('gender', e.target.value)}
                >
                  <option value="">Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                      <label className="block mb-1 text-sm text-base-content/70">Relationship Type</label>
                      <select
                        className="w-full select select-bordered"
                        value={form.relationshipType}
                        onChange={(e) => handleChange( 'relationshipType', e.target.value)}
                      >
                        <option value="">Select relationship type</option>
                        <option value="father">Father</option>
                        <option value="mother">Mother</option>
                        <option value="child">Child</option>
                        <option value="others">Others</option>
                        <option value="spouse">Spouse</option>
                        <option value="sibling">Sibling</option>
                      </select>
                    </div>
            </div>

            {canEditCardType && (
              <div className="space-y-4">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm font-medium text-base-content">Registered card types</label>
                    <span className="text-xs text-base-content/60">{form.cardTypes.length}/{Math.min(offeredCards.length, MAX_CARD_LIMIT)}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {offeredCards.map(([type, label]) => {
                      const registered = form.cardTypes.includes(type);
                      const limitReached = !registered && form.cardTypes.length >= MAX_CARD_LIMIT;
                      const lastCard = registered && form.cardTypes.length === 1;
                      return (
                        <label key={type} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            className="checkbox checkbox-sm checkbox-primary"
                            checked={registered}
                            disabled={
                              limitReached ||
                              lastCard ||
                              (registered && type === firstCard)
                            }
                            onChange={(e) => {
                              const nextCardTypes = e.target.checked
                                ? [...form.cardTypes, type]
                                : form.cardTypes.filter((cardType) => cardType !== type);
                              setForm((current) => ({
                                ...current,
                                cardTypes: nextCardTypes,
                                cardType: nextCardTypes.includes(current.cardType)
                                  ? current.cardType
                                  : nextCardTypes[0],
                              }));
                              if (e.target.checked) setPaymentConfirmed(false);
                            }}
                          />
                          <span className={registered ? 'font-semibold text-primary' : ''}>{label} Card</span>
                          {type === firstCard && <span className="badge badge-ghost badge-sm">Main card</span>}
                        </label>
                      );
                    })}
                  </div>
                  {firstCard && (
                    <p className="mt-2 text-xs text-base-content/60">
                      The {CARD_TYPE_LABELS[firstCard]} card always stays. Choose which card is active below.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block mb-1 text-sm text-base-content/70">Active card for future visits</label>
                  <select
                    className="w-full select select-bordered"
                    value={form.cardType}
                    onChange={(e) => handleChange('cardType', e.target.value)}
                  >
                    {form.cardTypes.map((type) => (
                      <option key={type} value={type}>
                        {CARD_TYPE_LABELS[type]} Card
                        {type === CARD_TYPE.FAMILY && guardianCardTypes.includes(CARD_TYPE.FAMILY)
                          ? ' (guardian coverage)'
                          : ''}
                      </option>
                    ))}
                  </select>
                </div>
                {inheritedFamilyRegistered && form.cardType === CARD_TYPE.FAMILY && (
                  <p className="text-xs text-base-content/60">
                    This dependant uses the guardian's family card.
                  </p>
                )}
                {form.cardTypes.includes(CARD_TYPE.FAMILY) && !inheritedFamilyRegistered && (
                  <input
                    type="text"
                    className="mt-2 w-full input input-bordered"
                    placeholder="Family name"
                    value={form.familyName}
                    onChange={(e) => handleChange('familyName', e.target.value)}
                  />
                )}
                {form.cardTypes.includes(CARD_TYPE.COMPANY) && (
                  <input
                    type="text"
                    className="mt-2 w-full input input-bordered"
                    placeholder="Company name"
                    value={form.companyName}
                    onChange={(e) => handleChange('companyName', e.target.value)}
                  />
                )}
                {addedCardTypes.length > 0 && (
                  <label className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/10 p-3 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5 checkbox checkbox-sm checkbox-primary"
                      checked={paymentConfirmed}
                      onChange={(e) => setPaymentConfirmed(e.target.checked)}
                    />
                    <span>I confirm payment for the added card types was verified outside HMS.</span>
                  </label>
                )}
              </div>
            )}

            <div className="flex justify-end space-x-2">
              <button type="button" className="btn" onClick={handleCancel} disabled={isLoading}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={isLoading || dependants.length === 0}>
                {isLoading ? 'Saving...' : 'Update Dependant'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default EditDependantModal;
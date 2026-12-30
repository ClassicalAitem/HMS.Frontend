import React, { useState, useEffect } from 'react';
import { IoMdAdd, IoMdTrash } from 'react-icons/io';
import { FaPrescriptionBottleAlt, FaSyringe, FaPills, FaTint, FaBoxOpen } from 'react-icons/fa';
import { useForm, useFieldArray } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { getInventories } from '@/services/api/inventoryAPI';
import {
  calculatePrescriptionLine,
  hasConcentrationData,
  buildDurationString,
} from '@/utils/prescriptionsCalculator';
import { formatStock } from '@/utils/stockLabel';

const ORAL_FREQUENCIES = ['STAT', 'dly', 'b.d', 'tds', 'qds', 'mane', 'nocte', 'prn', 'alt die'];
const INJECTION_FREQUENCIES = ['STAT', 'dly', 'hly', '4hly', '6hly', '8hly', '12hly', '24hly', 'mane', 'nocte', 'prn'];

const MEDICATION_TABS = [
  { value: 'tablet', label: 'Tab/Cap', icon: FaPills },
  { value: 'syrup', label: 'Syr/Susp', icon: FaPrescriptionBottleAlt },
  { value: 'sublingual', label: 'Sublingual', icon: FaPills },
  { value: 'rectal', label: 'Rectal Form', icon: FaBoxOpen },
  { value: 'subcutaneous', label: 'Subcutaneous', icon: FaSyringe },
  { value: 'gutt', label: 'Gutt', icon: FaTint },
  { value: 'cream', label: 'Cream', icon: FaBoxOpen },
  { value: 'infusion', label: 'Infusion', icon: FaTint },
  { value: 'injection', label: 'Injection', icon: FaSyringe },
];

const currency = (n) => `₦${(Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

const getUnitOptions = (medicationType, selectedDrug) => {
  const hasConcentration = hasConcentrationData(selectedDrug);
  if (medicationType === 'tablet' || medicationType === 'sublingual') {
    return hasConcentration
      ? [{ value: 'mg', label: 'mg' }, { value: 'tablet', label: 'tablet(s)/cap(s)' }]
      : [{ value: 'tablet', label: 'tablet(s)/cap(s)' }];
  }
  if (medicationType === 'rectal') {
    return hasConcentration
      ? [{ value: 'mg', label: 'mg' }, { value: 'suppository', label: 'suppository/suppositories' }, { value: 'enema', label: 'enema' }, { value: 'piece', label: 'piece(s)' }, { value: 'tablet', label: 'tablet(s)' }]
      : [{ value: 'suppository', label: 'suppository/suppositories' }, { value: 'enema', label: 'enema' }, { value: 'piece', label: 'piece(s)' }, { value: 'tablet', label: 'tablet(s)' }];
  }
  if (medicationType === 'syrup') {
    return hasConcentration
      ? [{ value: 'mg', label: 'mg' }, { value: 'ml', label: 'ml' }]
      : [{ value: 'ml', label: 'ml' }];
  }
  if (medicationType === 'gutt') return [{ value: 'ml', label: 'ml' }];
  if (medicationType === 'infusion') return [{ value: 'ml', label: 'ml' }];
  if (medicationType === 'cream') return [{ value: 'tablet', label: 'tube(s)' }];
  if (medicationType === 'injection' || medicationType === 'subcutaneous') {
    const options = [
      { value: 'ml', label: 'ml' },
      { value: 'mg', label: 'mg' },
    ];
    if (selectedDrug?.unit === 'iu') {
      options.unshift({ value: 'iu', label: 'IU' });
    } else if (selectedDrug?.unit === 'ampoule') {
      options.push({ value: 'ampoule', label: 'ampoule(s)' });
    }
    return options;
  }
  return [{ value: 'unit', label: 'unit' }];
};

const matchesMedicationType = (drug, medicationType) => {
  const form = (drug.form || '').toLowerCase();
  if (medicationType === 'tablet') return form.includes('tablet') || form.includes('caplet') || form.includes('capsule');
  if (medicationType === 'sublingual') return form.includes('sublingual') || form.includes('buccal') || form.includes('lozenge') || form.includes('tablet');
  if (medicationType === 'rectal') return form.includes('rectal') || form.includes('suppository') || form.includes('enema') || form.includes('pessary');
  if (medicationType === 'syrup') return form.includes('syrup') || form.includes('suspension');
  if (medicationType === 'injection') return form.includes('injection');
  if (medicationType === 'subcutaneous') return form.includes('subcutaneous') || form.includes('sc') || form.includes('injection') || form.includes('vial') || form.includes('ampoule');
  if (medicationType === 'gutt') return form.includes('gutt') || form.includes('drop') || form.includes('spray');
  if (medicationType === 'cream') return form.includes('cream') || form.includes('ointment') || form.includes('gel');
  if (medicationType === 'infusion') return form.includes('infusion');
  return false;
};

const medicationSchema = yup.object().shape({
  medicationType: yup.string().oneOf(['tablet', 'syrup', 'injection', 'gutt', 'cream', 'infusion', 'sublingual', 'rectal', 'subcutaneous']).required(),
  drugName: yup.string().required('Drug name is required'),
  dosageAmount: yup.number().typeError('Enter a number').positive('Must be greater than 0').required('Dose amount is required'),
  dosageUnit: yup.string().required('Select a unit'),
  frequency: yup.string().required('Frequency is required'),
  instructions: yup.string(),
  inventoryId: yup.string().nullable(),
  availability: yup.string().oneOf(['available', 'unavailable']).required('Please select the drug from the list or mark it unavailable'),
});

const schema = yup.object().shape({
  medications: yup.array().of(medicationSchema).min(1, 'At least one medication is required'),
});

const emptyMedication = {
  medicationType: 'tablet',
  drugName: '',
  dosageAmount: '',
  dosageUnit: 'tablet',
  frequency: '',
  instructions: '',
  inventoryId: null,
  _selectedDrug: null,
  availability: undefined,
};

/**
 * Prescription writer that opens inside the ward round form (no pop-up).
 * It does NOT call the prescriptions API: "Add to round" hands the finished
 * medication lines to the parent via onQueue, and the parent saves them with
 * the ward round. onDraftChange tells the parent whether anything is typed
 * but not yet added, so the round is not saved with medicines left behind.
 */
const WardRoundPrescribeForm = ({ onClose, onQueue, onDraftChange, typed, onTyped }) => {
  const [drugList, setDrugList] = useState([]);
  const [drugDropdownIndex, setDrugDropdownIndex] = useState(null);
  const [drugSearch, setDrugSearch] = useState('');

  const { control, setValue, handleSubmit, watch, formState: { errors } } = useForm({
    resolver: yupResolver(schema),
    defaultValues: { medications: typed?.length ? typed : [emptyMedication] },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'medications' });

  useEffect(() => {
    const fetchDrugs = async () => {
      try {
        const res = await getInventories();
        setDrugList(res?.data || res || []);
      } catch (err) {
        console.error(err);
      }
    };
    fetchDrugs();
  }, []);

  useEffect(() => {
    const handleClick = (e) => {
      if (!e.target.closest?.('[data-drug-picker]')) {
        setDrugDropdownIndex(null);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // The parent keeps what is typed here, so it survives a logout
  useEffect(() => {
    if (!onTyped) return undefined;
    const watching = watch((values) => onTyped(JSON.parse(JSON.stringify(values.medications || []))));
    return () => watching.unsubscribe();
  }, [watch, onTyped]);

  const watchedMedications = watch('medications');
  const hasDraft = (watchedMedications || []).some((m) => String(m?.drugName || '').trim());
  useEffect(() => {
    onDraftChange?.(hasDraft);
  }, [hasDraft, onDraftChange]);
  useEffect(() => () => onDraftChange?.(false), [onDraftChange]);

  const getLinePreview = (index) => {
    const medicationType = watch(`medications.${index}.medicationType`);
    const dosageAmount = watch(`medications.${index}.dosageAmount`);
    const dosageUnit = watch(`medications.${index}.dosageUnit`);
    const frequency = watch(`medications.${index}.frequency`);
    const duration = watch(`medications.${index}.duration`);
    const availability = watch(`medications.${index}.availability`);
    const selectedDrug = watch(`medications.${index}._selectedDrug`);

    if (availability === 'unavailable' || !selectedDrug || !dosageAmount || !frequency) return null;

    return calculatePrescriptionLine({
      medicationType, dosageAmount, dosageUnit, frequency, duration, inventory: selectedDrug,
    });
  };

  const grandTotal = fields.reduce((sum, _item, index) => {
    const preview = getLinePreview(index);
    return sum + (preview?.lineTotal || 0);
  }, 0);

  const onSubmit = (data) => {
    const medications = data.medications.map((med) => {
      const { _selectedDrug, durationAmount, durationUnit, ...medData } = med;
      const normalizedDuration = buildDurationString(durationAmount, durationUnit) || medData.duration;
      const preview = _selectedDrug && medData.availability === 'available'
        ? calculatePrescriptionLine({
          medicationType: medData.medicationType,
          dosageAmount: medData.dosageAmount,
          dosageUnit: medData.dosageUnit,
          frequency: medData.frequency,
          duration: normalizedDuration,
          inventory: _selectedDrug,
        })
        : null;
      const dosageUnitLabel = medData.dosageUnit === 'tablet'
        ? (Number(medData.dosageAmount) === 1 ? 'tablet' : 'tablets')
        : medData.dosageUnit;

      return {
        ...medData,
        dosage: `${medData.dosageAmount} ${dosageUnitLabel}`,
        instructions: medData.instructions || undefined,
        prescribedQuantity: preview?.prescribedQuantity ?? null,
        billedQuantity: preview?.billedQuantity ?? null,
        unitPrice: preview?.unitPrice ?? null,
        lineTotal: preview?.lineTotal ?? null,
      };
    });

    onQueue(medications);
    onClose();
  };

  return (
    <div
      className="space-y-3 rounded-xl border border-primary/30 bg-base-100 p-3 sm:p-4"
      onKeyDown={(e) => {
        // Enter in a field must not save the whole ward round
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();
      }}
    >
          {fields.map((item, index) => {
            const medicationType = watch(`medications.${index}.medicationType`);
            const selectedDrug = watch(`medications.${index}._selectedDrug`);
            const availability = watch(`medications.${index}.availability`);
            const unitOptions = getUnitOptions(medicationType, selectedDrug);
            const preview = getLinePreview(index);

            return (
              <div key={item.id} className="relative overflow-visible rounded-lg bg-base-200/40 p-3">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-semibold text-base-content">Medicine {index + 1}</p>
                    {fields.length > 1 && (
                      <button type="button" className="btn btn-ghost btn-xs text-error" onClick={() => remove(index)} aria-label={`Remove medicine ${index + 1}`}>
                        <IoMdTrash className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="mb-3 flex max-w-full flex-wrap gap-1">
                    {MEDICATION_TABS.map((tab) => {
                      const Icon = tab.icon;
                      const active = medicationType === tab.value;
                      return (
                        <button
                          key={tab.value}
                          type="button"
                          className={`btn btn-xs gap-1 ${active ? 'btn-primary' : 'btn-ghost bg-base-100'}`}
                          onClick={() => {
                            setValue(`medications.${index}.medicationType`, tab.value);
                            setValue(`medications.${index}.frequency`, '');
                            setValue(`medications.${index}.drugName`, '');
                            setValue(`medications.${index}._selectedDrug`, null);
                            setValue(`medications.${index}.inventoryId`, null);
                            setValue(`medications.${index}.availability`, undefined);
                            setValue(`medications.${index}.dosageAmount`, '');
                            setValue(`medications.${index}.duration`, '');
                            setValue(`medications.${index}.durationAmount`, '');
                            setValue(`medications.${index}.durationUnit`, 'day');
                            const opts = getUnitOptions(tab.value, null);
                            setValue(`medications.${index}.dosageUnit`, opts[0]?.value || '');
                          }}
                        >
                          <Icon /> {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="form-control relative md:col-span-2" data-drug-picker>
                      <label className="label"><span className="label-text">Medicine</span></label>
                      <input
                        type="text"
                        placeholder="Search medicine…"
                        className={`input input-bordered w-full ${errors.medications?.[index]?.drugName ? 'input-error' : ''}`}
                        value={drugDropdownIndex === index ? drugSearch : watch(`medications.${index}.drugName`) || ''}
                        onFocus={() => { 
                          setDrugDropdownIndex(index); 
                          setDrugSearch(watch(`medications.${index}.drugName`) || ''); 
                        }}
                        onChange={(e) => {
                          setDrugSearch(e.target.value);
                          setDrugDropdownIndex(index);
                          setValue(`medications.${index}.inventoryId`, null);
                          setValue(`medications.${index}.availability`, undefined);
                          setValue(`medications.${index}._selectedDrug`, null);
                        }}
                        autoComplete="off"
                      />

                      {drugDropdownIndex === index && (
                        <div className="absolute z-50 w-full mt-1 bg-base-100 border border-base-300 rounded-md shadow-lg max-h-60 overflow-auto">
                          <ul className="py-1">
                            {drugList
                              .filter((drug) => matchesMedicationType(drug, medicationType))
                              .filter((drug) => (drugSearch ? drug.name?.toLowerCase().includes(drugSearch.toLowerCase()) : true))
                              .map((drug) => {
                                const allMeds = watch('medications') || [];
                                const isDuplicate = allMeds.some((m, idx) => 
                                  idx !== index && 
                                  m.medicationType === medicationType && 
                                  m.inventoryId && (m.inventoryId === (drug._id || drug.id))
                                );

                                return (
                                <li
                                  key={drug._id || drug.id}
                                  onClick={() => {
                                    if (isDuplicate) return;
                                    setValue(`medications.${index}.drugName`, drug.name);
                                    setValue(`medications.${index}._selectedDrug`, drug);
                                    setValue(`medications.${index}.inventoryId`, drug._id || drug.id);
                                    setValue(`medications.${index}.availability`, 'available');
                                    const opts = getUnitOptions(medicationType, drug);
                                    setValue(`medications.${index}.dosageUnit`, opts[0]?.value || '');
                                    setDrugDropdownIndex(null);
                                    setDrugSearch('');
                                  }}
                                  className={`px-4 py-2 text-sm ${isDuplicate ? 'opacity-50 cursor-not-allowed bg-base-200' : 'hover:bg-gray-100 cursor-pointer'}`}
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <span className="font-medium">{drug.name}</span>
                                      {isDuplicate && <span className="text-[10px] uppercase font-bold text-error bg-error/10 px-1.5 py-0.5 rounded">Already Selected</span>}
                                    </div>
                                    {(drug.form || drug.strength) && (
                                      <span className="text-gray-500 text-xs ml-2">
                                        {[drug.form, drug.strength].filter(Boolean).join(' - ')}
                                      </span>
                                    )}
                                  </div>
                                </li>
                              )})}

                            {(() => {
                              const filteredList = drugList
                                .filter((drug) => matchesMedicationType(drug, medicationType))
                                .filter((drug) => (drugSearch ? drug.name?.toLowerCase().includes(drugSearch.toLowerCase()) : true));

                              if (filteredList.length > 0) return null;

                              const allMeds = watch('medications') || [];
                              const isCustomDuplicate = allMeds.some((m, idx) => 
                                idx !== index && 
                                m.medicationType === medicationType && 
                                !m.inventoryId && m.drugName?.toLowerCase() === drugSearch?.toLowerCase()
                              );

                              return (
                                <li
                                  onClick={() => {
                                    if (isCustomDuplicate) return;
                                    setValue(`medications.${index}.drugName`, drugSearch);
                                    setValue(`medications.${index}._selectedDrug`, null);
                                    setValue(`medications.${index}.inventoryId`, null);
                                    setValue(`medications.${index}.availability`, 'unavailable');
                                    setDrugDropdownIndex(null);
                                    setDrugSearch('');
                                  }}
                                  className={`px-4 py-2 text-sm border-t ${isCustomDuplicate ? 'opacity-50 cursor-not-allowed bg-base-200' : 'hover:bg-warning/10 cursor-pointer'}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium text-warning">+ Prescribe "{drugSearch}" (not in stock)</span>
                                    {isCustomDuplicate && <span className="text-[10px] uppercase font-bold text-error bg-error/10 px-1.5 py-0.5 rounded">Already Selected</span>}
                                  </div>
                                  <p className="text-xs text-base-content/60 mt-0.5">Patient will source this externally</p>
                                </li>
                              );
                            })()}
                          </ul>
                        </div>
                      )}

                      {selectedDrug && (
                        <div className="mt-2 rounded border border-info/30 bg-info/10 p-3 text-sm">
                          <p className="font-medium">
                            Available: {selectedDrug.form || 'N/A'}{selectedDrug.strength ? ` - ${selectedDrug.strength}` : ''}
                          </p>
                          {selectedDrug.stock !== undefined && (
                            <p className="mt-1 text-xs">
                              Stock:{' '}
                              <span className={selectedDrug.stock > 0 ? 'font-semibold text-success' : 'font-semibold text-warning'}>
                                {formatStock(selectedDrug)}
                              </span>
                            </p>
                          )}
                        </div>
                      )}

                      {errors.medications?.[index]?.drugName && (
                        <span className="text-error text-xs mt-1">{errors.medications[index].drugName.message}</span>
                      )}
                    </div>

                    <div className="form-control">
                      <label className="label"><span className="label-text">Dose</span></label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="any"
                          placeholder="e.g. 2"
                          className={`input input-bordered w-full ${errors.medications?.[index]?.dosageAmount ? 'input-error' : ''}`}
                          value={watch(`medications.${index}.dosageAmount`) || ''}
                          onChange={(e) => setValue(`medications.${index}.dosageAmount`, e.target.value)}
                        />
                        <select
                          className="select select-bordered w-32"
                          value={watch(`medications.${index}.dosageUnit`) || ''}
                          onChange={(e) => setValue(`medications.${index}.dosageUnit`, e.target.value)}
                        >
                          {unitOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="form-control">
                      <label className="label"><span className="label-text">Frequency</span></label>
                      <select
                        className="select select-bordered w-full"
                        value={watch(`medications.${index}.frequency`) || ''}
                        onChange={(e) => setValue(`medications.${index}.frequency`, e.target.value)}
                      >
                        <option value="">Select frequency</option>
                        {(['injection', 'infusion', 'subcutaneous'].includes(medicationType) ? INJECTION_FREQUENCIES : ORAL_FREQUENCIES).map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>



                    <div className="form-control md:col-span-2">
                      <label className="label"><span className="label-text">Instructions (optional)</span></label>
                      <input
                        type="text"
                        className="input input-bordered w-full"
                        placeholder="e.g. Take after meals"
                        value={watch(`medications.${index}.instructions`) || ''}
                        onChange={(e) => setValue(`medications.${index}.instructions`, e.target.value)}
                      />
                    </div>
                  </div>

                  {availability === 'unavailable' ? (
                    <div className="mt-3 p-3 rounded-lg bg-warning/10 border border-warning/30 text-sm">
                      Not in stock — no charge, patient sources this externally.
                    </div>
                  ) : preview ? (
                    <div className="mt-3 p-3 rounded-lg bg-success/10 border border-success/30 text-sm flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {preview.displayUnit === 'bag' ? 'Total volume:' : 'Prescribed:'} <span className="font-medium">{Number.isInteger(Number(preview.prescribedQuantity)) ? preview.prescribedQuantity : Number(preview.prescribedQuantity).toFixed(2)} {preview.unit}</span>
                        {preview.bottlesNeeded && (
                          <span className="text-base-content/80 ml-2 font-medium">
                            {preview.displayUnit === 'bag'
                              ? `(Bill: ${preview.bottlesNeeded} bags × ₦${Number(preview.unitPrice || 0).toLocaleString()} = ₦${Number(preview.lineTotal || 0).toLocaleString()})`
                              : `(Dispense: ${preview.bottlesNeeded} ${preview.displayUnit || 'bottle'}${preview.bottlesNeeded > 1 ? 's' : ''})`}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn btn-sm btn-ghost text-primary" onClick={() => append(emptyMedication)}>
              <IoMdAdd className="w-4 h-4" /> Add another medicine
            </button>
            <div className="flex items-center gap-2">
              {grandTotal > 0 && (
                <span className="text-sm text-base-content/60">About {currency(grandTotal)}</span>
              )}
              <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>Cancel</button>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleSubmit(onSubmit)}>
                Add to round
              </button>
            </div>
          </div>
    </div>
  );
};

export default WardRoundPrescribeForm;

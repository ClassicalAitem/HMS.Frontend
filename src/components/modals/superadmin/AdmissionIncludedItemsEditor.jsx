import React, { useEffect, useMemo, useState } from 'react';
import { FaTimes } from 'react-icons/fa';
import { getInventories } from '@/services/api/inventoryAPI';
import { getErrorMessage } from '@/utils/errorHandler';
import { buildDurationString, parseDurationParts } from '@/utils/prescriptionsCalculator';

const unwrapList = (response) => {
  const data = response?.data ?? response;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.data)) return data.data.data;
  return null;
};

const currency = (amount) => `₦${Number(amount || 0).toLocaleString()}`;

const MEDICATION_TYPES = [
  ['tablet', 'Tab/Cap'],
  ['syrup', 'Syrup/Suspension'],
  ['sublingual', 'Sublingual'],
  ['rectal', 'Rectal form'],
  ['subcutaneous', 'Subcutaneous'],
  ['gutt', 'Drops'],
  ['cream', 'Cream'],
  ['infusion', 'Infusion'],
  ['injection', 'Injection'],
];

const ORAL_FREQUENCIES = ['STAT', 'dly', 'b.d', 'tds', 'qds', 'mane', 'nocte', 'prn', 'alt die'];
const INJECTION_FREQUENCIES = ['STAT', 'dly', 'hly', '4hly', '6hly', '8hly', '12hly', '24hly', 'mane', 'nocte', 'prn'];

const getMedicationType = (medication) => {
  const form = `${medication.form || ''} ${medication.name || ''}`.toLowerCase();
  if (form.includes('infusion') || form.includes('iv fluid') || form.includes('normal saline')) return 'infusion';
  if (form.includes('injection') || form.includes('ampoule') || form.includes('vial')) return 'injection';
  if (form.includes('syrup') || form.includes('suspension')) return 'syrup';
  if (form.includes('drop') || form.includes('gutt')) return 'gutt';
  if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) return 'cream';
  if (form.includes('suppository') || form.includes('rectal') || form.includes('enema')) return 'rectal';
  return 'tablet';
};

const getDoseUnits = (medicationType) => {
  if (medicationType === 'infusion') return ['ml'];
  if (medicationType === 'injection' || medicationType === 'subcutaneous') return ['ml', 'mg', 'g', 'ampoule', 'iu'];
  if (medicationType === 'syrup') return ['ml', 'mg', 'g'];
  if (medicationType === 'gutt') return ['drops', 'ml', 'bottle'];
  if (medicationType === 'cream') return ['tube', 'g', 'mg'];
  if (medicationType === 'rectal') return ['suppository', 'enema', 'piece', 'mg'];
  if (medicationType === 'sublingual') return ['tablet', 'mg', 'g'];
  return ['tablet', 'mg', 'g'];
};

const AdmissionIncludedItemsEditor = ({
  items = [],
  onChange,
  disabled = false,
  idPrefix = 'admission',
  showDuration = true,
  showMedications = true,
}) => {
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!showMedications) {
      setInventory([]);
      setLoadError('');
      setLoading(false);
      return undefined;
    }

    const query = search.trim();
    if (!query) {
      setInventory([]);
      setLoadError('');
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);
    setLoadError('');
    const timeoutId = setTimeout(() => {
      getInventories({ search: query })
        .then((response) => {
          const list = unwrapList(response);
          if (!list) throw new Error('Pharmacy inventory search response was not a list');
          if (active) setInventory(list);
        })
        .catch((error) => {
          if (active) setLoadError(getErrorMessage(error, 'Failed to search pharmacy inventory'));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [search, showMedications]);

  const linkedInventoryIds = useMemo(
    () => new Set(items.filter((item) => item.type === 'medication').map((item) => String(item.inventoryId))),
    [items]
  );
  const filteredInventory = useMemo(
    () => inventory.filter((item) => {
      const id = item._id || item.id;
      if (!id || linkedInventoryIds.has(String(id))) return false;
      return true;
    }),
    [inventory, linkedInventoryIds]
  );

  const updateItem = (index, updates) => {
    onChange(items.map((item, itemIndex) => (
      itemIndex === index ? { ...item, ...updates } : item
    )));
  };

  const addInventoryItem = (medication) => {
    const inventoryId = medication._id || medication.id;
    onChange([
      ...items,
      {
        type: 'medication',
        inventoryId: String(inventoryId),
        name: medication.name,
        form: medication.form || '',
        strength: medication.strength || '',
        unit: medication.unit || '',
        packSize: Number(medication.packSize) || 1,
        price: Number(medication.sellingPrice) || 0,
        medicationType: getMedicationType(medication),
        dosageAmount: '',
        dosageUnit: getDoseUnits(getMedicationType(medication))[0],
        frequency: '',
        instructions: '',
      },
    ]);
    setSearch('');
  };

  const removeItem = (index) => onChange(items.filter((_, itemIndex) => itemIndex !== index));

  const medicationReferenceTotal = items
    .filter((item) => item.type === 'medication')
    .reduce((sum, item) => sum + (Number(item.price) || 0), 0);
  const componentDailyTotal = items
    .filter((item) => item.type !== 'medication')
    .reduce((sum, item) => sum + (Number(item.price) || 0), 0);
  const visibleItems = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => showMedications || item.type !== 'medication');

  return (
    <section className="space-y-3 rounded-lg border border-base-300 p-4">
      {showMedications && <div className="space-y-2">
        <label className="label py-0" htmlFor={`${idPrefix}-inventory-search`}>
          <span className="label-text text-sm">Add pharmacy inventory</span>
        </label>
        <input
          id={`${idPrefix}-inventory-search`}
          className="input input-bordered input-sm w-full"
          placeholder="Search medication by name, form, or strength"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          disabled={disabled}
        />
        {!search.trim() && (
          <p className="text-xs text-base-content/60">Type a medication name, form, or strength to search inventory.</p>
        )}
        {loading && <p className="text-xs text-base-content/60">Loading pharmacy inventory...</p>}
        {loadError && <p className="text-xs text-error">{loadError}</p>}
        {search.trim() && !loading && !loadError && (
          <div className="max-h-56 overflow-y-auto rounded-md border border-base-300">
            {filteredInventory.length === 0 ? (
              <p className="p-3 text-xs text-base-content/60">
                {inventory.length ? 'No matching unlinked inventory items.' : 'No inventory items match your search.'}
              </p>
            ) : filteredInventory.map((medication) => {
              const id = medication._id || medication.id;
              const details = [medication.form, medication.strength].filter(Boolean).join(' · ');
              return (
                <button
                  type="button"
                  key={id}
                  className="flex w-full items-center justify-between gap-3 border-b border-base-200 px-3 py-2 text-left last:border-b-0 hover:bg-base-200"
                  onClick={() => addInventoryItem(medication)}
                  disabled={disabled}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{medication.name}</span>
                    {details && <span className="block text-xs text-base-content/60">{details}</span>}
                  </span>
                  <span className="whitespace-nowrap text-xs">
                    {currency(medication.sellingPrice)} / pack
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>}

      {visibleItems.length > 0 && (
        <div className="space-y-2">
          {visibleItems.map(({ item, index }) => (
            <div key={`${item.type}-${item.inventoryId || index}`} className="flex items-start gap-2 rounded-md bg-base-200/50 p-3">
              <div className="min-w-0 flex-1">
                {item.type === 'medication' ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-medium">
                      {item.name}{item.strength ? ` · ${item.strength}` : ''}
                    </p>
                    <p className="text-xs text-base-content/60">
                      Pharmacy inventory · {item.form || item.unit || 'Medication'} · {currency(item.price)} / pack
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="label py-0" htmlFor={`${idPrefix}-medication-type-${index}`}>
                        <span className="label-text text-xs">Medication type</span>
                      </label>
                      <select
                        id={`${idPrefix}-medication-type-${index}`}
                        className="select select-bordered select-sm w-full"
                        value={item.medicationType || 'tablet'}
                        onChange={(event) => {
                          const medicationType = event.target.value;
                          updateItem(index, {
                            medicationType,
                            dosageUnit: getDoseUnits(medicationType)[0],
                            frequency: '',
                          });
                        }}
                        required
                        disabled={disabled}
                      >
                        {MEDICATION_TYPES.map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label py-0" htmlFor={`${idPrefix}-medication-dose-${index}`}>
                        <span className="label-text text-xs">Dose</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          id={`${idPrefix}-medication-dose-${index}`}
                          className="input input-bordered input-sm min-w-0 flex-1"
                          type="number"
                          min="0.01"
                          step="any"
                          placeholder="Dose amount"
                          value={item.dosageAmount ?? ''}
                          onChange={(event) => updateItem(index, {
                            dosageAmount: event.target.value === '' ? '' : Number(event.target.value),
                          })}
                          required
                          disabled={disabled}
                        />
                        <select
                          className="select select-bordered select-sm w-28"
                          value={item.dosageUnit || getDoseUnits(item.medicationType || 'tablet')[0]}
                          onChange={(event) => updateItem(index, { dosageUnit: event.target.value })}
                          required
                          disabled={disabled}
                        >
                          {getDoseUnits(item.medicationType || 'tablet').map((unit) => (
                            <option key={unit} value={unit}>{unit}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="label py-0" htmlFor={`${idPrefix}-medication-frequency-${index}`}>
                        <span className="label-text text-xs">Frequency</span>
                      </label>
                      <select
                        id={`${idPrefix}-medication-frequency-${index}`}
                        className="select select-bordered select-sm w-full"
                        value={item.frequency || ''}
                        onChange={(event) => updateItem(index, { frequency: event.target.value })}
                        required
                        disabled={disabled}
                      >
                        <option value="">Select frequency</option>
                        {(item.medicationType === 'injection' || item.medicationType === 'infusion' || item.medicationType === 'subcutaneous'
                          ? INJECTION_FREQUENCIES
                          : ORAL_FREQUENCIES
                        ).map((frequency) => (
                          <option key={frequency} value={frequency}>{frequency}</option>
                        ))}
                      </select>
                    </div>
                    {showDuration && (
                      <div>
                        <label className="label py-0" htmlFor={`${idPrefix}-medication-duration-${index}`}>
                          <span className="label-text text-xs">Duration</span>
                        </label>
                        <div className="flex gap-2">
                          <input
                            id={`${idPrefix}-medication-duration-${index}`}
                            className="input input-bordered input-sm min-w-0 flex-1"
                            type="number"
                            min="1"
                            step="1"
                            placeholder="Duration"
                            value={parseDurationParts(item.duration).amount}
                            onChange={(event) => {
                              const { unit } = parseDurationParts(item.duration);
                              updateItem(index, { duration: buildDurationString(event.target.value, unit) });
                            }}
                            required
                            disabled={disabled}
                          />
                          <select
                            className="select select-bordered select-sm w-28"
                            value={parseDurationParts(item.duration).unit}
                            onChange={(event) => {
                              const { amount } = parseDurationParts(item.duration);
                              updateItem(index, { duration: buildDurationString(amount, event.target.value) });
                            }}
                            disabled={disabled}
                          >
                            <option value="day">Day(s)</option>
                            <option value="week">Week(s)</option>
                            <option value="month">Month(s)</option>
                            <option value="year">Year(s)</option>
                          </select>
                        </div>
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <label className="label py-0" htmlFor={`${idPrefix}-medication-instructions-${index}`}>
                        <span className="label-text text-xs">Instructions</span>
                      </label>
                      <textarea
                        id={`${idPrefix}-medication-instructions-${index}`}
                        className="textarea textarea-bordered textarea-sm w-full"
                        placeholder="Additional administration instructions"
                        value={item.instructions || ''}
                        onChange={(event) => updateItem(index, { instructions: event.target.value })}
                        disabled={disabled}
                      />
                    </div>
                  </div>
                </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_180px] gap-3">
                    <div>
                      <label className="label py-0" htmlFor={`${idPrefix}-component-${index}`}>
                        <span className="label-text text-xs">
                          {item.type === 'nursing_care' ? 'Nursing care component' : 'Ward component'}
                        </span>
                      </label>
                      <input
                        id={`${idPrefix}-component-${index}`}
                        className="input input-bordered input-sm w-full"
                        value={item.name || ''}
                        onChange={(event) => updateItem(index, { name: event.target.value })}
                        required
                        disabled={disabled}
                      />
                    </div>
                    <div>
                      <label className="label py-0" htmlFor={`${idPrefix}-component-price-${index}`}>
                        <span className="label-text text-xs">Price per day (₦)</span>
                      </label>
                      <input
                        id={`${idPrefix}-component-price-${index}`}
                        className="input input-bordered input-sm w-full"
                        type="number"
                        min="0"
                        step="1"
                        value={item.price ?? ''}
                        required
                        onChange={(event) => updateItem(index, {
                          price: event.target.value === '' ? '' : Number(event.target.value),
                        })}
                        disabled={disabled}
                      />
                    </div>
                    <p className="text-xs text-base-content/60 sm:col-span-2">
                      This component price is recorded separately and does not change the admission tariff amount.
                    </p>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs text-error"
                onClick={() => removeItem(index)}
                disabled={disabled}
                aria-label={`Remove ${item.name || 'admission item'}`}
              >
                <FaTimes />
              </button>
            </div>
          ))}
          <div className="space-y-1 text-right text-xs text-base-content/70">
            <p>
              Nursing and ward components per day: <strong>{currency(componentDailyTotal)}</strong>
            </p>
            {showMedications && <p>
              Inventory reference total (one pack each): <strong>{currency(medicationReferenceTotal)}</strong>
            </p>}
          </div>
        </div>
      )}
    </section>
  );
};

export default AdmissionIncludedItemsEditor;

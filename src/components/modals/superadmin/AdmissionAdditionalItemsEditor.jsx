import React, { useState } from 'react';
import { FaPlus, FaTimes } from 'react-icons/fa';

const currency = (amount) => `₦${Number(amount || 0).toLocaleString()}`;

const AdmissionAdditionalItemsEditor = ({ items = [], onChange, disabled = false }) => {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');

  const addItem = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter an item name.');
      return;
    }
    if (price === '') {
      setError('Enter a price per day for this item.');
      return;
    }
    if (items.some((item) => item.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      setError('This item has already been added.');
      return;
    }

    onChange([...items, { name: trimmedName, price: Number(price) }]);
    setName('');
    setPrice('');
    setError('');
  };

  const updateItem = (index, updates) => {
    onChange(items.map((item, itemIndex) => (
      itemIndex === index ? { ...item, ...updates } : item
    )));
  };

  const removeItem = (index) => onChange(items.filter((_, itemIndex) => itemIndex !== index));
  const total = items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);

  return (
    <section className="space-y-3">
      <div>
        <label className="block text-sm font-medium text-base-content/70 mb-2">
          Other included items <span className="text-base-content/50">(optional)</span>
        </label>
        <p className="text-xs text-base-content/50 mb-2">
          Set a separate price per day for each item. These prices do not change the overall admission tariff.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_180px_auto] gap-2">
          <input
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addItem();
              }
            }}
            placeholder="e.g. Private ward, food"
            className="input input-bordered w-full"
            disabled={disabled}
          />
          <input
            type="number"
            min="0"
            step="1"
            value={price}
            onChange={(event) => {
              setPrice(event.target.value);
              if (error) setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addItem();
              }
            }}
            placeholder="Price per day (₦)"
            aria-label="Additional item price per day"
            className="input input-bordered w-full"
            disabled={disabled}
          />
          <button type="button" onClick={addItem} className="btn btn-primary" disabled={disabled}>
            <FaPlus /> Add
          </button>
        </div>
        {error && <p className="text-error text-xs mt-1">{error}</p>}
      </div>

      {items.length > 0 && (
        <div className="rounded-lg border border-base-300 bg-base-200/50 p-3 space-y-3">
          <p className="text-xs font-medium text-base-content/60">Additional items ({items.length})</p>
          {items.map((item, index) => (
            <div key={`additional-item-${index}`} className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_180px_auto] gap-2 items-start">
              <input
                type="text"
                value={item.name || ''}
                onChange={(event) => updateItem(index, { name: event.target.value })}
                className="input input-bordered input-sm w-full"
                aria-label={`Additional item ${index + 1} name`}
                required
                disabled={disabled}
              />
              <input
                type="number"
                min="0"
                step="1"
                value={item.price ?? ''}
                onChange={(event) => updateItem(index, {
                  price: event.target.value === '' ? '' : Number(event.target.value),
                })}
                className="input input-bordered input-sm w-full"
                aria-label={`${item.name || `Additional item ${index + 1}`} price per day`}
                required
                disabled={disabled}
              />
              <button
                type="button"
                onClick={() => removeItem(index)}
                className="btn btn-ghost btn-sm text-error"
                aria-label={`Remove ${item.name || 'additional item'}`}
                disabled={disabled}
              >
                <FaTimes />
              </button>
            </div>
          ))}
          {items.some((item) => item.price === '') && (
            <p className="text-xs text-warning">
              Enter a price for each item before saving this tariff.
            </p>
          )}
          <p className="text-right text-xs text-base-content/70">
            Additional items per day: <strong>{currency(total)}</strong>
          </p>
        </div>
      )}
    </section>
  );
};

export default AdmissionAdditionalItemsEditor;

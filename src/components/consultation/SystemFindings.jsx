import { useId, useRef, useState } from 'react';
import { FaPlus, FaTrash } from 'react-icons/fa';
import { emptyEntry } from '@/utils/clinicalAssessment';

const capitalized = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Rows of a body system, what was found and whether it is normal, with suggestions while typing. */
const SystemFindings = ({ entries, onChange, systems, getTemplates, addLabel, disabled }) => {
  const id = useId();
  const latestSearch = useRef(0);
  const [suggestions, setSuggestions] = useState({ index: null, phrases: [] });

  const update = (index, change) =>
    onChange(entries.map((entry, i) => (i === index ? { ...entry, ...change } : entry)));

  const type = async (index, findings) => {
    update(index, { findings });
    const search = ++latestSearch.current;
    if (!findings.trim()) {
      setSuggestions({ index: null, phrases: [] });
      return;
    }
    try {
      const response = await getTemplates({ system: entries[index].system, query: findings });
      const found = response?.data || response;
      if (search !== latestSearch.current) return;
      setSuggestions({ index, phrases: Array.isArray(found) ? found.map((item) => item.phrase) : [] });
    } catch {
      // Suggestions are optional; typing freely still works.
    }
  };

  return (
    <div className="space-y-3">
      {entries.map((entry, index) => (
        <div key={index} className="rounded-lg border border-base-300 p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              aria-label="System"
              className="select select-bordered w-full sm:w-52"
              value={entry.system}
              onChange={(event) => update(index, { system: event.target.value })}
              disabled={disabled}
            >
              {systems.map((system) => <option key={system} value={system}>{capitalized(system)}</option>)}
            </select>
            <input
              aria-label="Findings"
              list={`${id}-${index}`}
              className="input input-bordered w-full sm:flex-1"
              placeholder="Enter findings"
              value={entry.findings}
              onChange={(event) => type(index, event.target.value)}
              disabled={disabled}
            />
            <datalist id={`${id}-${index}`}>
              {suggestions.index === index && suggestions.phrases.map((phrase) => <option key={phrase} value={phrase} />)}
            </datalist>
            <div className="flex items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={entry.isNormal}
                  onChange={(event) => update(index, { isNormal: event.target.checked })}
                  disabled={disabled}
                />
                <span className="text-sm">Normal</span>
              </label>
              {entries.length > 1 && (
                <button
                  type="button"
                  aria-label="Remove"
                  className="btn btn-error btn-outline btn-sm"
                  onClick={() => onChange(entries.filter((_, i) => i !== index))}
                  disabled={disabled}
                >
                  <FaTrash />
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => onChange([...entries, emptyEntry(systems[0])])}
        disabled={disabled}
      >
        <FaPlus /> {addLabel}
      </button>
    </div>
  );
};

export default SystemFindings;

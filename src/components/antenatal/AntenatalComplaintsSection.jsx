import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { createMedicalRecord, getAllComplaint } from "@/services/api/medicalRecordAPI";
import LockedNote from "@/components/antenatal/LockedNote";
import AntenatalSuggestionQueueModal from "@/components/antenatal/AntenatalSuggestionQueueModal";

const AntenatalComplaintsSection = ({ complaints, onUpdate, onAdd, onRemove }) => {
  const [options, setOptions] = useState({ symptoms: [], diagnosis: [] });
  const [queueTarget, setQueueTarget] = useState(null);

  useEffect(() => {
    let mounted = true;
    getAllComplaint()
      .then(records => {
        if (!mounted) return;
        const allRecords = Array.isArray(records) ? records : [];
        setOptions({
          symptoms: allRecords.filter(item => item.category === "symptoms"),
          diagnosis: allRecords.filter(item => item.category === "diagnosis"),
        });
      })
      .catch(error => {
        console.error("Failed to load antenatal complaint and diagnosis suggestions", error);
        toast.error("Failed to load complaint and diagnosis suggestions");
      });

    return () => { mounted = false; };
  }, []);

  const openQueue = (entryIndex, field, category) => {
    setQueueTarget({ entryIndex, field, category });
  };

  const createSuggestion = async (category, name) => {
    await createMedicalRecord({ category, name });
    setOptions(current => ({
      ...current,
      [category]: [...current[category], { name }],
    }));
  };

  const applyQueuedSuggestions = (queuedItems) => {
    if (!queueTarget) return;
    const { entryIndex, field } = queueTarget;
    const currentValue = complaints[entryIndex]?.[field] || "";
    const existingItems = currentValue
      .split(/\r?\n/)
      .map(item => item.trim().toLowerCase())
      .filter(Boolean);
    const itemsToAdd = queuedItems.filter(item =>
      !existingItems.includes(item.toLowerCase())
    );

    if (itemsToAdd.length < queuedItems.length) {
      toast.error("Some selected items are already in this field");
    }
    if (!itemsToAdd.length) return;

    onUpdate(entryIndex, field, [currentValue.trimEnd(), ...itemsToAdd].filter(Boolean).join("\n"));
  };

  const renderTextarea = (entry, entryIndex, field, label, category, rows) => (
    <div key={field}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <label className="label py-1"><span className="label-text">{label}</span></label>
        {category && !entry.locked && (
          <button
            type="button"
            className="btn btn-xs btn-outline btn-primary"
            onClick={() => openQueue(entryIndex, field, category)}
          >
            Add from list
          </button>
        )}
      </div>
      <textarea
        className="textarea textarea-bordered w-full"
        rows={rows}
        placeholder={category
          ? `Enter ${label.toLowerCase()} or add multiple items from the list`
          : `Enter ${label.toLowerCase()}`}
        value={entry[field] || ""}
        disabled={entry.locked}
        onChange={event => onUpdate(entryIndex, field, event.target.value)}
      />
      {category && !entry.locked && (
        <p className="mt-1 text-xs text-base-content/50">
          Select multiple saved items in the queue, then apply them here.
        </p>
      )}
    </div>
  );

  return (
    <div className="card bg-base-100 shadow-sm">
      <div className="card-body p-3 sm:p-4">
        <h3 className="card-title text-base sm:text-lg font-semibold mb-3">GENERAL COMPLAINTS</h3>
        <div className="space-y-4">
          {complaints.map((entry, index) => (
            <div key={index} className="rounded-lg border border-base-200 p-3 sm:p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold">Complaint #{index + 1}</h4>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    className="input input-bordered input-sm"
                    aria-label={`Complaint ${index + 1} date`}
                    value={entry.date}
                    disabled={entry.locked}
                    onChange={event => onUpdate(index, "date", event.target.value)}
                  />
                  {entry.locked ? <LockedNote addedByName={entry.addedByName} /> : (
                    <button type="button" className="btn btn-ghost btn-sm text-error" onClick={() => onRemove(index)}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:gap-4">
                {renderTextarea(entry, index, "complaint", "Complaint", "symptoms", 2)}
                {renderTextarea(entry, index, "complaintHistory", "History of Complaint", null, 3)}
                {renderTextarea(entry, index, "diagnosis", "Diagnosis", "diagnosis", 2)}
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-sm btn-outline btn-primary" onClick={onAdd}>
            + Add Another Complaint
          </button>
        </div>
      </div>
      <AntenatalSuggestionQueueModal
        isOpen={Boolean(queueTarget)}
        title={`Add ${queueTarget?.category === "symptoms" ? "Complaint" : "Diagnosis"} to Queue`}
        categoryLabel={queueTarget?.category === "symptoms" ? "Complaint" : "Diagnosis"}
        suggestions={queueTarget ? options[queueTarget.category] : []}
        onClose={() => setQueueTarget(null)}
        onDone={applyQueuedSuggestions}
        onCreateNew={name => createSuggestion(queueTarget.category, name)}
      />
    </div>
  );
};

export default AntenatalComplaintsSection;

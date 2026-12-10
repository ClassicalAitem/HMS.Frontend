import React, { useEffect, useRef, useState } from "react";
import { MdAdd, MdClose } from "react-icons/md";
import toast from "react-hot-toast";

const AntenatalSuggestionQueueModal = ({
  isOpen,
  title,
  categoryLabel,
  suggestions = [],
  onClose,
  onDone,
  onCreateNew,
}) => {
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [queuedItems, setQueuedItems] = useState([]);
  const [creating, setCreating] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearch("");
    setDropdownOpen(false);
    setQueuedItems([]);
  }, [isOpen]);

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [dropdownOpen]);

  if (!isOpen) return null;

  const matchingSuggestions = suggestions.filter(item =>
    item.name?.toLowerCase().includes(search.trim().toLowerCase())
  );
  const exactMatch = matchingSuggestions.find(item =>
    item.name?.toLowerCase() === search.trim().toLowerCase()
  );

  const addToQueue = (name) => {
    const value = name.trim();
    if (!value) {
      toast.error(`Select or enter a ${categoryLabel.toLowerCase()} first`);
      return;
    }
    if (queuedItems.some(item => item.toLowerCase() === value.toLowerCase())) {
      toast.error(`${categoryLabel} already added`);
      return;
    }
    setQueuedItems(items => [...items, value]);
    setSearch("");
    setDropdownOpen(false);
  };

  const addNewSuggestion = async () => {
    const name = search.trim();
    if (!name) return;
    setCreating(true);
    try {
      await onCreateNew(name);
      addToQueue(name);
      toast.success(`Added "${name}" to ${categoryLabel} queue`);
    } catch (error) {
      console.error(`Failed to add antenatal ${categoryLabel.toLowerCase()} suggestion`, error);
      toast.error(`Failed to add ${categoryLabel.toLowerCase()} suggestion`);
    } finally {
      setCreating(false);
    }
  };

  const handleDone = () => {
    onDone(queuedItems);
    setQueuedItems([]);
    onClose();
  };

  const handleCancel = () => {
    setQueuedItems([]);
    setSearch("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={event => {
        if (event.target === event.currentTarget) handleCancel();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl border border-base-200 bg-base-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-base-200 p-5">
          <div>
            <h2 className="text-lg font-bold text-base-content">{title}</h2>
            <p className="mt-1 text-sm text-base-content/60">Queue as many as needed, then select Done.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm btn-circle" onClick={handleCancel} aria-label="Close">
            <MdClose className="text-xl" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <label className="label"><span className="label-text font-medium">Search {categoryLabel.toLowerCase()}</span></label>
            <div ref={wrapperRef} className="relative">
              <input
                type="text"
                className="input input-bordered w-full"
                placeholder={`Search ${categoryLabel.toLowerCase()}...`}
                value={search}
                onChange={event => {
                  setSearch(event.target.value);
                  setDropdownOpen(true);
                }}
                onFocus={() => setDropdownOpen(true)}
                autoComplete="off"
                disabled={creating}
              />
              {dropdownOpen && (matchingSuggestions.length > 0 || search.trim()) && (
                <div className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-md border border-base-300 bg-base-100 shadow-lg">
                  {search.trim() && !exactMatch && (
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 border-b border-base-200 px-3 py-2 text-left text-sm text-primary hover:bg-base-200"
                      onClick={addNewSuggestion}
                      disabled={creating}
                    >
                      <MdAdd className="text-lg" />
                      Add "{search.trim()}" as new {categoryLabel.toLowerCase()}
                    </button>
                  )}
                  {matchingSuggestions.map(item => (
                    <button
                      key={item.id || item._id || item.name}
                      type="button"
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-base-200"
                      onClick={() => {
                        setSearch(item.name);
                        setDropdownOpen(false);
                      }}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm mt-2"
              onClick={() => addToQueue(exactMatch?.name || search)}
              disabled={creating || !search.trim() || !exactMatch}
            >
              <MdAdd className="text-lg" />
              Add to queue
            </button>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-base-content">Queued {categoryLabel.toLowerCase()}</span>
              <span className="text-xs text-base-content/50">{queuedItems.length}</span>
            </div>
            {queuedItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-base-300 py-6 text-center text-sm text-base-content/40">
                No {categoryLabel.toLowerCase()} queued yet
              </div>
            ) : (
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {queuedItems.map((item, index) => (
                  <li key={`${item}-${index}`} className="flex items-center justify-between gap-3 rounded-lg bg-base-200/50 px-3 py-2">
                    <span className="min-w-0 break-words text-sm font-medium text-base-content">{item}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs btn-circle shrink-0 text-error"
                      onClick={() => setQueuedItems(items => items.filter((_, itemIndex) => itemIndex !== index))}
                      aria-label={`Remove ${item}`}
                    >
                      <MdClose />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex gap-3 border-t border-base-200 p-5">
          <button type="button" className="btn btn-outline flex-1" onClick={handleCancel} disabled={creating}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary flex-1" onClick={handleDone} disabled={creating}>
            Done {queuedItems.length > 0 ? `(${queuedItems.length})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AntenatalSuggestionQueueModal;

import React, { useState, useEffect } from "react";
import chatAPI from "@/services/api/chatAPI";
import Dialog from "@/components/common/Dialog";
import { readableRole } from "@/utils/chatView";
import { FaSearch, FaTimes } from "react-icons/fa";

export const CreateGroupModal = ({ isOpen, onClose, onGroupCreated }) => {
  const [groupName, setGroupName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [staffList, setStaffList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!isOpen) {
      setGroupName("");
      setSearchQuery("");
      setSelectedStaff([]);
      setErrorMsg("");
      return;
    }

    const fetchStaff = async () => {
      setLoadingStaff(true);
      try {
        const res = await chatAPI.getStaffDirectory(searchQuery);
        setStaffList(res?.data || []);
      } catch (err) {
        console.error("Failed to load staff for group creation:", err);
      } finally {
        setLoadingStaff(false);
      }
    };

    const timer = setTimeout(fetchStaff, 250);
    return () => clearTimeout(timer);
  }, [isOpen, searchQuery]);

  const toggleStaffSelection = (staff) => {
    setErrorMsg("");
    setSelectedStaff((prev) => {
      const exists = prev.some((s) => s.id === staff.id);
      if (exists) {
        return prev.filter((s) => s.id !== staff.id);
      }
      return [...prev, staff];
    });
  };

  const handleRemoveChip = (staffId) => {
    setSelectedStaff((prev) => prev.filter((s) => s.id !== staffId));
  };

  const handleCreateGroup = async (e) => {
    e?.preventDefault();
    if (!groupName.trim()) {
      setErrorMsg("Please enter a group name");
      return;
    }
    if (selectedStaff.length === 0) {
      setErrorMsg("Please select at least one staff member to add to the group");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");

    try {
      const res = await chatAPI.createGroup({
        name: groupName.trim(),
        memberIds: selectedStaff.map((s) => s.id),
      });

      const newConv = res?.data?.conversation;
      if (onGroupCreated && newConv) {
        onGroupCreated(newConv);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || "Failed to create group");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Dialog
      title="New group"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={submitting} className="btn btn-ghost btn-sm">
            Cancel
          </button>
          <button
            type="submit"
            form="create-group-form"
            disabled={!groupName.trim() || selectedStaff.length === 0 || submitting}
            className="btn btn-primary btn-sm"
          >
            {submitting ? "Creating..." : "Create group"}
          </button>
        </>
      }
    >
      <form id="create-group-form" onSubmit={handleCreateGroup} className="space-y-4">
        {errorMsg && <p className="rounded-xl bg-error/10 px-3 py-2 text-sm text-error">{errorMsg}</p>}

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Group name</span>
          <input
            type="text"
            placeholder="For example, Maternity night shift"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            className="input w-full"
            autoFocus
          />
        </label>

        <div>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">
              Members{selectedStaff.length > 0 ? ` (${selectedStaff.length})` : ""}
            </span>
            <span className="input w-full">
              <FaSearch className="text-sm text-base-content/50" />
              <input
                type="search"
                placeholder="Search by name or role"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </span>
          </label>

          {selectedStaff.length > 0 && (
            <div className="mt-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
              {selectedStaff.map((staff) => (
                <span
                  key={staff.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 py-1 pl-3 pr-1.5 text-sm capitalize text-primary"
                >
                  {staff.name}
                  <button
                    type="button"
                    onClick={() => handleRemoveChip(staff.id)}
                    className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-primary/20"
                    aria-label={`Remove ${staff.name}`}
                  >
                    <FaTimes className="text-xs" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="mt-2 h-56 divide-y divide-base-200 overflow-y-auto rounded-xl border border-base-300">
            {loadingStaff && staffList.length === 0 ? (
              <div className="flex justify-center py-12">
                <span className="loading loading-spinner text-primary" />
              </div>
            ) : staffList.length === 0 ? (
              <p className="py-12 text-center text-sm text-base-content/60">No staff found.</p>
            ) : (
              staffList.map((staff) => (
                <label
                  key={staff.id}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-base-200"
                >
                  <input
                    type="checkbox"
                    checked={selectedStaff.some((s) => s.id === staff.id)}
                    onChange={() => toggleStaffSelection(staff)}
                    className="checkbox checkbox-primary checkbox-sm"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium capitalize">{staff.name}</span>
                    <span className="block truncate text-sm text-base-content/60">{readableRole(staff.role)}</span>
                  </span>
                </label>
              ))
            )}
          </div>
        </div>
      </form>
    </Dialog>
  );
};

export default CreateGroupModal;

import React, { useEffect, useState } from "react";
import { FaSearch } from "react-icons/fa";
import chatAPI from "@/services/api/chatAPI";
import Dialog from "@/components/common/Dialog";
import { readableRole } from "@/utils/chatView";

const StaffDirectory = ({ onClose, onSelectStaff }) => {
  const [search, setSearch] = useState("");
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    const timer = setTimeout(
      async () => {
        setLoading(true);
        try {
          const res = await chatAPI.getStaffDirectory(search);
          if (isCurrent) setStaffList(res?.data || []);
        } catch (err) {
          console.error("Failed to load staff directory", err);
        } finally {
          if (isCurrent) setLoading(false);
        }
      },
      search ? 300 : 0
    );
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [search]);

  return (
    <Dialog title="New chat" onClose={onClose} dismissible>
      <label className="input w-full">
        <FaSearch className="text-sm text-base-content/50" />
        <input
          type="search"
          placeholder="Search by name or role"
          aria-label="Search staff"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          autoFocus
        />
      </label>

      <div className="-mx-2 mt-3 h-80 overflow-y-auto">
        {loading && staffList.length === 0 ? (
          <div className="flex justify-center py-12">
            <span className="loading loading-spinner text-primary" />
          </div>
        ) : staffList.length === 0 ? (
          <p className="py-12 text-center text-sm text-base-content/60">No staff found.</p>
        ) : (
          staffList.map((staff) => (
            <button
              key={staff.id}
              type="button"
              onClick={() => {
                onSelectStaff(staff);
                onClose();
              }}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-base-200"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {(staff.name || "S").charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium capitalize">{staff.name}</span>
                <span className="block truncate text-sm text-base-content/60">{readableRole(staff.role)}</span>
              </span>
            </button>
          ))
        )}
      </div>
    </Dialog>
  );
};

export const StaffDirectoryModal = ({ isOpen, ...props }) => (isOpen ? <StaffDirectory {...props} /> : null);

export default StaffDirectoryModal;

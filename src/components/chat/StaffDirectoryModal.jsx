import React, { useEffect, useState } from "react";
import { FaSearch, FaUsers } from "react-icons/fa";
import chatAPI from "@/services/api/chatAPI";
import Dialog from "@/components/common/Dialog";
import { readableRole } from "@/utils/chatView";

const StaffDirectory = ({ onClose, onSelectStaff, onSelectDepartment }) => {
  const [tab, setTab] = useState("people"); // 'people' | 'departments'
  const [search, setSearch] = useState("");
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);
  const [departmentsLoaded, setDepartmentsLoaded] = useState(false);
  const [openingRole, setOpeningRole] = useState(null);

  useEffect(() => {
    if (tab !== "people") return undefined;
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
  }, [search, tab]);

  useEffect(() => {
    if (tab !== "departments" || departmentsLoaded) return;
    let isCurrent = true;
    (async () => {
      setDepartmentsLoading(true);
      try {
        const res = await chatAPI.getDepartments();
        if (isCurrent) {
          setDepartments(res?.data || []);
          setDepartmentsLoaded(true);
        }
      } catch (err) {
        console.error("Failed to load departments", err);
      } finally {
        if (isCurrent) setDepartmentsLoading(false);
      }
    })();
    return () => {
      isCurrent = false;
    };
  }, [tab, departmentsLoaded]);

  const pickDepartment = async (department) => {
    if (openingRole) return;
    setOpeningRole(department.role);
    try {
      await onSelectDepartment?.(department);
      onClose();
    } finally {
      setOpeningRole(null);
    }
  };

  return (
    <Dialog title="New chat" onClose={onClose} dismissible>
      <div role="tablist" className="tabs tabs-boxed mb-3 w-full">
        <button
          type="button"
          role="tab"
          className={`tab flex-1 ${tab === "people" ? "tab-active" : ""}`}
          onClick={() => setTab("people")}
        >
          People
        </button>
        <button
          type="button"
          role="tab"
          className={`tab flex-1 ${tab === "departments" ? "tab-active" : ""}`}
          onClick={() => setTab("departments")}
        >
          Departments
        </button>
      </div>

      {tab === "people" ? (
        <>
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
        </>
      ) : (
        <div className="-mx-2 mt-1 h-96 overflow-y-auto">
          <p className="px-2 pb-2 text-xs text-base-content/50">
            Start a chat with a whole department. Everyone in it can reply.
          </p>
          {departmentsLoading && departments.length === 0 ? (
            <div className="flex justify-center py-12">
              <span className="loading loading-spinner text-primary" />
            </div>
          ) : departments.length === 0 ? (
            <p className="py-12 text-center text-sm text-base-content/60">No other departments available.</p>
          ) : (
            departments.map((department) => (
              <button
                key={department.role}
                type="button"
                onClick={() => pickDepartment(department)}
                disabled={openingRole === department.role}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-base-200 disabled:opacity-60"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <FaUsers className="text-sm" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{department.title}</span>
                  <span className="block truncate text-sm text-base-content/60">
                    {department.memberCount} {department.memberCount === 1 ? "member" : "members"}
                  </span>
                </span>
                {openingRole === department.role && (
                  <span className="loading loading-spinner loading-xs text-primary" />
                )}
              </button>
            ))
          )}
        </div>
      )}
    </Dialog>
  );
};

export const StaffDirectoryModal = ({ isOpen, ...props }) => (isOpen ? <StaffDirectory {...props} /> : null);

export default StaffDirectoryModal;

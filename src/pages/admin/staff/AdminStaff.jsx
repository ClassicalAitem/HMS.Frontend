import { todayText } from '@/utils/serverClock';
import React, { useState, useEffect, useMemo, useCallback } from "react";
import AdminLayout from "@/layouts/admin/AdminLayout";
import KolakLoader from "@/components/common/KolakLoader";
import { StaffProfileModal } from "@/components/modals";
import { usersAPI } from "@/services/api/usersAPI";
import { formatNigeriaDate } from "@/utils/formatDateTimeUtils";
import {
  exportToCsv,
  usePagination,
  PaginationBar,
} from "@/pages/accountant/accountantUtils";
import {
  FaSearch,
  FaSync,
  FaDownload,
  FaEye,
} from "react-icons/fa";
import toast from "react-hot-toast";

const ROLE_OPTIONS = [
  { value: "all", label: "All Roles" },
  { value: "doctor", label: "Doctor" },
  { value: "nurse", label: "Nurse" },
  { value: "pharmacist", label: "Pharmacist" },
  { value: "medical-laboratory", label: "Medical Laboratory" },
  { value: "front-desk", label: "Front Desk" },
  { value: "cashier", label: "Cashier" },
  { value: "accountant", label: "Accountant" },
  { value: "account-officer", label: "Account Officer" },
  { value: "hmo", label: "HMO Officer" },
  { value: "sonographer", label: "Sonographer" },
  { value: "surgeon", label: "Surgeon" },
  { value: "human-resource", label: "Human Resources" },
  { value: "admin", label: "Admin" },
];

const AdminStaff = () => {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  // Full Staff Profile Modal
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const loadStaff = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await usersAPI.getUsers();
      const list = Array.isArray(res?.data?.data)
        ? res.data.data
        : Array.isArray(res?.data)
        ? res.data
        : [];
      setStaff(list);
      setHasLoadedOnce(true);
    } catch (err) {
      console.error("Failed to load staff:", err);
      toast.error("Failed to load staff list");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const filteredStaff = useMemo(() => {
    return staff.filter((u) => {
      const role = String(u.accountType || u.role || "").toLowerCase();
      if (roleFilter !== "all" && role !== roleFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const name = `${u.firstName || ""} ${u.lastName || ""}`.toLowerCase();
      return (
        name.includes(q) ||
        String(u.email || "").toLowerCase().includes(q) ||
        String(u.phoneNumber || u.phone || "").toLowerCase().includes(q) ||
        role.includes(q)
      );
    });
  }, [staff, roleFilter, searchQuery]);

  const pagination = usePagination(filteredStaff, 15);

  const handleExportCsv = () => {
    exportToCsv(
      `hospital-staff-${todayText()}.csv`,
      ["Name", "Role", "Email", "Phone", "Account Status", "Duty Status", "Joined"],
      filteredStaff.map((u) => [
        `${u.firstName || ""} ${u.lastName || ""}`.trim(),
        u.accountType || u.role || "—",
        u.email || "—",
        u.phoneNumber || u.phone || "—",
        u.isDisabled ? "Disabled" : "Active",
        u.isLoggedIn ? "On Duty" : "Off Duty",
        formatNigeriaDate(u.createdAt),
      ])
    );
    toast.success("Staff directory exported to CSV");
  };

  return (
    <AdminLayout>
      {loading && !hasLoadedOnce && <KolakLoader fullscreen text="Loading staff directory..." />}

      <div className="space-y-6">
        {/* Clean Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-base-100 p-6 rounded-2xl border border-base-200 shadow-sm">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-base-content tracking-tight">
              Staff & Roles Directory
            </h1>
            <p className="text-xs sm:text-sm text-base-content/70 mt-1">
              {staff.length} total hospital personnel — view full profile, duty status, and login history.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadStaff(true)}
              disabled={refreshing}
              className="btn btn-sm btn-ghost bg-base-200/70 rounded-xl gap-1.5"
            >
              <FaSync className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn btn-sm btn-outline rounded-xl gap-1.5"
            >
              <FaDownload className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-base-100 p-4 rounded-2xl border border-base-200 shadow-sm">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="select select-bordered select-sm rounded-xl bg-base-100 w-full sm:w-60"
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-72">
            <FaSearch className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-base-content/40" />
            <input
              type="text"
              placeholder="Search name, email, phone, role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input input-bordered input-sm w-full pl-9 rounded-xl bg-base-100"
            />
          </div>
        </div>

        {/* Paginated Staff Table */}
        <div className="bg-base-100 rounded-2xl border border-base-200 p-5 shadow-sm overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr className="text-xs uppercase text-base-content/60">
                <th>Staff Member</th>
                <th>Role</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Duty</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {pagination.paginatedItems.map((u) => {
                const fullName = `${u.firstName || ""} ${u.lastName || ""}`.trim() || "Unknown";
                const role = u.accountType || u.role || "staff";
                return (
                  <tr key={u.id || u._id} className="hover">
                    <td>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStaff(u);
                          setIsProfileOpen(true);
                        }}
                        className="font-bold text-primary hover:underline text-left"
                      >
                        {fullName}
                      </button>
                    </td>
                    <td>
                      <span className="badge badge-outline badge-sm capitalize font-semibold">
                        {role.replace(/-/g, " ")}
                      </span>
                    </td>
                    <td className="text-xs text-base-content/80">{u.email || "—"}</td>
                    <td className="text-xs">{u.phoneNumber || u.phone || "—"}</td>
                    <td>
                      <span
                        className={`badge badge-xs font-semibold ${
                          u.isDisabled ? "badge-error text-white" : "badge-success text-white"
                        }`}
                      >
                        {u.isDisabled ? "Disabled" : "Active"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge badge-xs font-semibold ${
                          u.isLoggedIn ? "badge-info text-white" : "badge-ghost"
                        }`}
                      >
                        {u.isLoggedIn ? "On Duty" : "Off Duty"}
                      </span>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStaff(u);
                          setIsProfileOpen(true);
                        }}
                        className="btn btn-xs btn-ghost text-primary gap-1"
                      >
                        <FaEye className="w-3 h-3" />
                        View Details
                      </button>
                    </td>
                  </tr>
                );
              })}
              {pagination.paginatedItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-sm text-base-content/50">
                    No staff members found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <PaginationBar
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setCurrentPage}
            onPageSizeChange={pagination.setPageSize}
          />
        </div>
      </div>

      {/* Full Staff Profile Modal (includes contact, emergency contact, duty status, shift & login history) */}
      <StaffProfileModal
        isOpen={isProfileOpen}
        onClose={() => {
          setIsProfileOpen(false);
          setSelectedStaff(null);
        }}
        user={selectedStaff}
        onUserUpdated={() => loadStaff(true)}
      />
    </AdminLayout>
  );
};

export default AdminStaff;

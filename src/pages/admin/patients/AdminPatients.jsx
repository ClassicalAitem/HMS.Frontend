import { todayText } from '@/utils/serverClock';
import React, { useEffect, useState, useMemo, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import AdminLayout from "@/layouts/admin/AdminLayout";
import KolakLoader from "@/components/common/KolakLoader";
import {
  FaSearch,
  FaDownload,
  FaUserPlus,
  FaUsers,
  FaIdCard,
  FaChevronLeft,
  FaChevronRight,
  FaFileExport,
} from "react-icons/fa";
import { getPatients } from "@/services/api/patientsAPI";
import { getAllDependants } from "@/services/api/dependantAPI";
import { getCachedData } from "@/utils/adminDataCache";
import { exportRowsToCsv } from "../reports/adminReportUtils";
import { formatNigeriaDate } from "@/utils/formatDateTimeUtils";
import toast from "react-hot-toast";

const getRows = (response) => {
  const data = response?.data?.data ?? response?.data ?? response;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.dependants)) return data.dependants;
  if (Array.isArray(data?.patients)) return data.patients;
  return [];
};

const getNigeriaDateKey = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const dateParts = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
};

const AdminPatients = () => {
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('q') || '';
  const searchInputRef = useRef(null);
  const [patients, setPatients] = useState([]);
  const [dependants, setDependants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(() => urlSearch || "");
  const [filterType, setFilterType] = useState("all");
  const [registeredFrom, setRegisteredFrom] = useState("");
  const [registeredTo, setRegisteredTo] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  useEffect(() => {
    if (urlSearch) setSearchTerm(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    const handleApply = (e) => {
      const q = e?.detail?.query ?? '';
      setSearchTerm(q);
      setCurrentPage(1);
    };
    window.addEventListener('apply-table-search', handleApply);
    return () => window.removeEventListener('apply-table-search', handleApply);
  }, []);

  useEffect(() => {
    const handleFocus = () => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
        searchInputRef.current.select();
      }
    };
    window.addEventListener('focus-table-search', handleFocus);
    return () => window.removeEventListener('focus-table-search', handleFocus);
  }, []);

  const handleAdminSearchChange = (val) => {
    setSearchTerm(val);
    setCurrentPage(1);
    window.dispatchEvent(new CustomEvent('sync-header-search', { detail: { query: val } }));
    const newUrl = new URL(window.location.href);
    if (val.trim()) {
      newUrl.searchParams.set('search', val.trim());
    } else {
      newUrl.searchParams.delete('search');
    }
    window.history.replaceState({}, '', newUrl.toString());
  };

  useEffect(() => {
    let mounted = true;
    const fetchRegistrations = async () => {
      setLoading(true);
      try {
        const { patData, depData } = await getCachedData(
          "admin_patients_registry_v3",
          async () => {
            const [patRes, depRes] = await Promise.all([
              getPatients({ limit: "all" }),
              getAllDependants({ limit: "all" }),
            ]);
            return {
              patData: getRows(patRes),
              depData: getRows(depRes),
            };
          },
          60000
        );

        if (!mounted) return;
        setPatients(patData);
        setDependants(depData);
      } catch (err) {
        console.error("Error fetching patient registry:", err);
        toast.error("Unable to load the full patient and dependant registry. Please try again.");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchRegistrations();
    return () => {
      mounted = false;
    };
  }, []);

  const mergedRecords = useMemo(() => {
    const list = [];

    patients.forEach((p, idx) => {
      list.push({
        id: p._id || p.id || `p-${idx}`,
        patientId: p._id || p.id,
        dependantId: null,
        hospitalId: p.hospitalId || "—",
        name: [p.firstName, p.lastName].filter(Boolean).join(" ").trim() || p.fullName || "—",
        type: "Principal Patient",
        gender: p.gender || "—",
        phone: p.phone || p.phoneNumber || "—",
        date: p.createdAt || p.registrationDate || "",
        registrationDateKey: getNigeriaDateKey(p.createdAt || p.registrationDate),
        status: p.status || "Active",
      });
    });

    dependants.forEach((d, idx) => {
      list.push({
        id: d._id || d.id || `d-${idx}`,
        patientId: d.patientId || d.patient?.id || d.patient?._id || d.patient?.patientId,
        dependantId: d._id || d.id,
        hospitalId: d.hospitalId || d.patient?.hospitalId || "Dependant",
        name: [d.firstName, d.lastName].filter(Boolean).join(" ").trim() || d.fullName || "—",
        type: `Dependant (${d.relationshipType || d.relationship || "Family"})`,
        gender: d.gender || "—",
        phone: d.phone || d.parentPhone || "—",
        date: d.createdAt || "",
        registrationDateKey: getNigeriaDateKey(d.createdAt),
        status: d.status || "Active",
      });
    });

    const term = searchTerm.toLowerCase().trim();
    return list.filter((r) => {
      const matchSearch =
        !term ||
        r.name.toLowerCase().includes(term) ||
        r.hospitalId.toLowerCase().includes(term) ||
        r.phone.toLowerCase().includes(term);

      if (!matchSearch) return false;
      if (registeredFrom && (!r.registrationDateKey || r.registrationDateKey < registeredFrom)) return false;
      if (registeredTo && (!r.registrationDateKey || r.registrationDateKey > registeredTo)) return false;

      if (filterType === "principal") return r.type.startsWith("Principal");
      if (filterType === "dependant") return r.type.startsWith("Dependant");

      return true;
    });
  }, [patients, dependants, searchTerm, filterType, registeredFrom, registeredTo]);

  const totalRows = mergedRecords.length;
  const totalPages = Math.ceil(totalRows / itemsPerPage) || 1;
  const recentRegistrations = useMemo(() => {
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    return [...patients, ...dependants].filter((record) => {
      const registeredAt = new Date(record.createdAt || record.registrationDate || "").getTime();
      return Number.isFinite(registeredAt) && registeredAt >= thirtyDaysAgo && registeredAt <= now;
    }).length;
  }, [patients, dependants]);

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return mergedRecords.slice(start, start + itemsPerPage);
  }, [mergedRecords, currentPage, itemsPerPage]);

  const handleExport = () => {
    const columns = [
      { key: "hospitalId", label: "Hospital ID" },
      { key: "name", label: "Full Name" },
      { key: "type", label: "Record Type" },
      { key: "gender", label: "Gender" },
      { key: "phone", label: "Phone" },
      { key: "date", label: "Registration Date" },
      { key: "status", label: "Card Status" },
    ];
    exportRowsToCsv(mergedRecords, columns, `card_opening_registry_${todayText()}.csv`);
  };

  return (
    <AdminLayout>
      {loading && patients.length === 0 && (
        <KolakLoader fullscreen text="Loading patient registry..." />
      )}
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-base-100 p-6 rounded-2xl border border-base-200 shadow-sm">
          <div>
          
            <h1 className="text-2xl font-bold text-base-content mt-1">
              Registered Patients
            </h1>
            <p className="text-sm text-base-content/70 mt-0.5">
              Oversight of registered patients, dependants, hospital IDs, and registration dates.
            </p>
          </div>

          <button
            onClick={handleExport}
            disabled={!mergedRecords.length}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-primary text-primary-content hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
          >
            <FaFileExport className="w-4 h-4" />
            <span>Export Registry</span>
          </button>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-base-100 border border-base-200 shadow-sm">
            <p className="text-xs font-bold text-base-content/60 uppercase">Principal Patients</p>
            <p className="text-2xl font-extrabold text-primary mt-1">{patients.length}</p>
          </div>
          <div className="p-4 rounded-xl bg-base-100 border border-base-200 shadow-sm">
            <p className="text-xs font-bold text-base-content/60 uppercase">Registered Dependants</p>
            <p className="text-2xl font-extrabold text-secondary mt-1">{dependants.length}</p>
          </div>
          <div className="p-4 rounded-xl bg-base-100 border border-base-200 shadow-sm">
            <p className="text-xs font-bold text-base-content/60 uppercase">New Registrations (30 Days)</p>
            <p className="text-2xl font-extrabold text-success mt-1">{recentRegistrations}</p>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="space-y-3 bg-base-100 p-4 rounded-xl border border-base-200">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base-content/40 w-4 h-4" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search by patient name, hospital ID, or phone..."
                value={searchTerm}
                onChange={(e) => handleAdminSearchChange(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="input input-sm w-full pl-10 bg-base-200/50 border-base-300 rounded-lg"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {["all", "principal", "dependant"].map((type) => (
                <button
                  key={type}
                  onClick={() => {
                    setFilterType(type);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors ${
                    filterType === type
                      ? "bg-primary text-primary-content"
                      : "bg-base-200 hover:bg-base-300 text-base-content/70"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <label className="form-control gap-1">
              <span className="text-xs font-semibold text-base-content/70">Registered from</span>
              <input
                type="date"
                value={registeredFrom}
                onChange={(e) => {
                  setRegisteredFrom(e.target.value);
                  setCurrentPage(1);
                }}
                className="input input-sm input-bordered"
              />
            </label>
            <label className="form-control gap-1">
              <span className="text-xs font-semibold text-base-content/70">Registered to</span>
              <input
                type="date"
                value={registeredTo}
                onChange={(e) => {
                  setRegisteredTo(e.target.value);
                  setCurrentPage(1);
                }}
                className="input input-sm input-bordered"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setRegisteredFrom("");
                setRegisteredTo("");
                setCurrentPage(1);
              }}
              disabled={!registeredFrom && !registeredTo}
              className="btn btn-ghost btn-sm"
            >
              Clear dates
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="bg-base-100 rounded-2xl border border-base-200 shadow-sm overflow-hidden">
          {loading && paginatedRows.length === 0 ? (
            <div className="py-20">
              <KolakLoader text="Loading patient records..." />
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]">
              <table className="table table-zebra w-full text-left">
                <thead className="sticky top-0 bg-base-200/90 backdrop-blur-xs z-10 text-xs font-bold text-base-content uppercase border-b border-base-200">
                  <tr>
                    <th className="py-3.5 px-4">Hospital ID</th>
                    <th className="px-4">Patient Name</th>
                    <th className="px-4">Record Type</th>
                    <th className="px-4">Gender</th>
                    <th className="px-4">Phone Number</th>
                    <th className="px-4">Registered Date</th>
                    <th className="px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-base-200 text-sm">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-base-content/50">
                        No card registration records found.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((r, idx) => (
                      <tr key={r.id || idx} className="hover:bg-base-200/40">
                        <td className="px-4 py-3 font-semibold text-primary">{r.hospitalId}</td>
                        <td className="px-4 py-3 font-medium text-base-content">
                          {r.patientId ? (
                            <Link
                              to={
                                r.dependantId
                                  ? `/dashboard/admin/patients/${r.patientId}?dependantId=${r.dependantId}`
                                  : `/dashboard/admin/patients/${r.patientId}`
                              }
                              className="text-primary hover:underline font-semibold"
                            >
                              {r.name}
                            </Link>
                          ) : (
                            r.name
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-base-content/70">{r.type}</td>
                        <td className="px-4 py-3 capitalize text-base-content/80">{r.gender}</td>
                        <td className="px-4 py-3 text-base-content/80">{r.phone}</td>
                        <td className="px-4 py-3 text-base-content/70 whitespace-nowrap">
                          {r.date ? formatNigeriaDate(r.date) : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-success/10 text-success">
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-base-200 bg-base-100">
              <span className="text-xs text-base-content/60">
                Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
                {Math.min(currentPage * itemsPerPage, totalRows)} of {totalRows}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg bg-base-200 hover:bg-base-300 disabled:opacity-40 transition-colors"
                >
                  <FaChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-semibold px-3 py-1.5 bg-base-200 rounded-lg">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg bg-base-200 hover:bg-base-300 disabled:opacity-40 transition-colors"
                >
                  <FaChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminPatients;


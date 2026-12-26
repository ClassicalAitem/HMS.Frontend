import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import LaboratoryLayout from "@/layouts/laboratory";
import KolakLoader from "@/components/common/KolakLoader";
import { getLabResultHistory } from "@/services/api/labResultsAPI";
import { FiSearch, FiEye, FiRefreshCw } from "react-icons/fi";
import { FaFlask } from "react-icons/fa";

const extractPatientInfo = (result) => {
  if (result.dependant) {
    const name = `${result.dependant.firstName || ""} ${result.dependant.lastName || ""}`.trim() || result.dependant.fullName || result.dependant.name || "Dependant";
    return { name, type: "Dependant" };
  }
  if (result.opdPatient) {
    const name = result.opdPatient.fullName || `${result.opdPatient.firstName || ""} ${result.opdPatient.lastName || ""}`.trim() || "OPD Patient";
    return { name, type: "OPD Patient" };
  }
  if (result.patient) {
    const name = `${result.patient.firstName || ""} ${result.patient.lastName || ""}`.trim() || result.patient.name || "Patient";
    return { name, type: "Patient" };
  }
  return { name: "Unknown Patient", type: "Patient" };
};

const extractTechnicianName = (result) => {
  if (result.labTechnicianName) return result.labTechnicianName;
  if (result.technician) {
    if (typeof result.technician === "string") return result.technician;
    if (result.technician.fullName) return result.technician.fullName;
    const combined = `${result.technician.firstName || ""} ${result.technician.lastName || ""}`.trim();
    if (combined) return combined;
  }
  return "Technician";
};

const getTestName = (result) => {
  if (Array.isArray(result.tests) && result.tests.length > 0) {
    return result.tests.map((t) => t.name || t.code || t).join(", ");
  }
  if (Array.isArray(result.result) && result.result.length > 0) {
    return result.result[0]?.code || result.result[0]?.value || "Lab Test";
  }
  return result.form?.clinicalDiagnosis || "Lab Test";
};

const getDisplayPatientId = (result) => {
  const patientSource = result?.patient || result?.dependant?.patient || result?.opdPatient || {};
  const hospitalId = patientSource.hospitalId || result?.hospitalId || result?.patientId || result?.opdPatientId || result?._id || result?.id;
  return hospitalId || "N/A";
};

const formatDate = (dateString) => {
  if (!dateString) return "N/A";
  return new Date(dateString).toLocaleDateString();
};

/** The first and last moment of the chosen period, or nothing for all time. */
const getPeriodRange = (period, customStart, customEnd) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);

  if (period === "today") {
    end.setDate(end.getDate() + 1);
  } else if (period === "week") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // Monday
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 7);
  } else if (period === "month") {
    start.setDate(1);
    end.setTime(start.getTime());
    end.setMonth(end.getMonth() + 1);
  } else if (period === "custom") {
    return {
      ...(customStart && { from: new Date(`${customStart}T00:00:00`).toISOString() }),
      ...(customEnd && { to: new Date(`${customEnd}T23:59:59.999`).toISOString() }),
    };
  } else {
    return {};
  }
  return { from: start.toISOString(), to: new Date(end.getTime() - 1).toISOString() };
};

const RESULTS_PER_PAGE = 10;
const SEARCH_WAIT_MS = 350;

const LabResultsHistory = () => {
  const navigate = useNavigate();
  const [history, setHistory] = useState({ items: [], total: 0, all: 0 });
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [query, setQuery] = useState("");
  const latestRequest = useRef(0);

  // Ask the server once the person stops typing.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_WAIT_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchLabResults = useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      setLoading(true);
      const data = await getLabResultHistory({
        page: currentPage,
        limit: RESULTS_PER_PAGE,
        ...(query && { search: query }),
        ...getPeriodRange(periodFilter, customStartDate, customEndDate),
      });
      if (request !== latestRequest.current) return; // A newer search has started
      setHistory({ items: data?.items || [], total: data?.total || 0, all: data?.all || 0 });
      setError(null);
    } catch (err) {
      if (request !== latestRequest.current) return;
      console.error("Error fetching lab results:", err);
      setError("Failed to load lab results history");
    } finally {
      if (request === latestRequest.current) {
        setLoading(false);
        setHasLoaded(true);
      }
    }
  }, [currentPage, query, periodFilter, customStartDate, customEndDate]);

  useEffect(() => {
    fetchLabResults();
  }, [fetchLabResults]);

  const labResults = history.items;
  const totalResults = history.total;
  const totalPages = Math.max(1, Math.ceil(totalResults / RESULTS_PER_PAGE));

  useEffect(() => {
    if (hasLoaded && currentPage > totalPages) setCurrentPage(1);
  }, [hasLoaded, currentPage, totalPages]);

  if (!hasLoaded) {
    return (
      <LaboratoryLayout>
        <KolakLoader fullscreen text="Loading lab results history..." />
      </LaboratoryLayout>
    );
  }

  return (
    <LaboratoryLayout>
      <div className="overflow-y-auto flex-1 p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
              <FaFlask className="w-7 h-7 text-emerald-600" />
              Lab Results History
            </h1>
            <p className="text-sm text-base-content/70 mt-1">
              View, search, and verify all recorded laboratory test reports
            </p>
          </div>
          <button
            onClick={fetchLabResults}
            className="btn btn-sm btn-ghost gap-2 border border-base-300 self-start sm:self-auto"
          >
            <FiRefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="alert alert-error shadow-sm">
            <span>{error}</span>
          </div>
        )}

        {/* Search & Period Filter */}
        <div className="bg-base-100 p-4 rounded-xl border border-base-300/80 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <FiSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-base-content/40" />
              <input
                type="text"
                placeholder="Search by patient name, ID, test type, or technician..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="input input-sm input-bordered w-full pl-9 bg-base-200/50 focus:bg-base-100"
              />
              {search && (
                <button
                  onClick={() => {
                    setSearch("");
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-base-content/40 hover:text-base-content"
                >
                  ✕
                </button>
              )}
            </div>
            <span className="text-xs text-base-content/60 self-end sm:self-auto">
              Showing: <strong className="text-primary font-bold">{totalResults}</strong> of {history.all} reports
            </span>
          </div>

          {/* Period Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-base-200 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-base-content/60 mr-1">Period:</span>
              {[
                { id: "all", label: "All Time" },
                { id: "today", label: "Today" },
                { id: "week", label: "This Week" },
                { id: "month", label: "This Month" },
                { id: "custom", label: "Custom Range" },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setPeriodFilter(p.id);
                    setCurrentPage(1);
                  }}
                  className={`btn btn-xs rounded-full px-3 ${
                    periodFilter === p.id
                      ? "btn-neutral text-white font-bold"
                      : "btn-ghost text-base-content/70"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {(periodFilter !== "all" || search) && (
              <button
                onClick={() => {
                  setPeriodFilter("all");
                  setCustomStartDate("");
                  setCustomEndDate("");
                  setSearch("");
                  setCurrentPage(1);
                }}
                className="btn btn-ghost btn-xs text-error"
              >
                Reset Filters
              </button>
            )}
          </div>

          {/* Custom Date Pickers */}
          {periodFilter === "custom" && (
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-base-content/60">From:</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => {
                    setCustomStartDate(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="input input-bordered input-xs rounded-lg"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-base-content/60">To:</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => {
                    setCustomEndDate(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="input input-bordered input-xs rounded-lg"
                />
              </div>
              {(customStartDate || customEndDate) && (
                <button
                  onClick={() => {
                    setCustomStartDate("");
                    setCustomEndDate("");
                    setCurrentPage(1);
                  }}
                  className="btn btn-ghost btn-xs text-error"
                >
                  Clear Dates
                </button>
              )}
            </div>
          )}
        </div>

        {/* Table / Cards */}
        <div className={`space-y-3 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
            {/* Desktop Table */}
            <div className="hidden lg:block bg-base-100 rounded-xl border border-base-300/80 shadow-sm overflow-hidden">
              <div className="overflow-x-auto max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]">
                <table className="table table-zebra w-full">
                  <thead className="bg-emerald-800 text-white font-semibold sticky top-0 z-10">
                      <tr>
                        <th>Patient Name</th>
                        <th>Type</th>
                        <th>Test Type</th>
                        <th>Technician</th>
                        <th>Status</th>
                        <th>Date</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {labResults.map((result) => {
                        const resId = result._id || result.id;
                        const patientInfo = extractPatientInfo(result);
                        const techName = extractTechnicianName(result);
                        const testName = getTestName(result);

                        return (
                          <tr key={resId} className="hover:bg-base-200/50">
                            <td>
                              <div className="font-semibold text-sm text-base-content">
                                {patientInfo.name}
                              </div>
                              <div className="text-xs text-base-content/50 font-mono">
                                ID: {getDisplayPatientId(result)}
                              </div>
                            </td>
                            <td>
                              <span
                                className={`badge badge-sm font-medium whitespace-nowrap ${
                                  patientInfo.type === "Dependant"
                                    ? "badge-secondary"
                                    : patientInfo.type === "OPD Patient"
                                    ? "badge-info"
                                    : "badge-ghost"
                                }`}
                              >
                                {patientInfo.type}
                              </span>
                            </td>
                            <td className="text-sm font-medium max-w-xs truncate">
                              {testName}
                            </td>
                            <td className="text-sm text-base-content/70">
                              {techName}
                            </td>
                            <td>
                              <span className="badge badge-success badge-sm font-medium">
                                {result.status || "Completed"}
                              </span>
                            </td>
                            <td className="text-xs text-base-content/70">
                              {formatDate(result.completedAt || result.createdAt)}
                            </td>
                            <td className="text-right">
                              <button
                                onClick={() => navigate(`/dashboard/laboratory/results/${resId}`)}
                                className="btn btn-xs btn-outline btn-primary gap-1"
                              >
                                <FiEye className="w-3.5 h-3.5" />
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile / Tablet Cards */}
              <div className="flex flex-col gap-3 lg:hidden">
                {labResults.map((result) => {
                  const resId = result._id || result.id;
                  const patientInfo = extractPatientInfo(result);
                  const techName = extractTechnicianName(result);
                  const testName = getTestName(result);

                  return (
                    <div
                      key={resId}
                      className="bg-base-100 rounded-xl border border-base-300 p-4 shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-base text-base-content">{patientInfo.name}</p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="badge badge-xs badge-outline">{patientInfo.type}</span>
                          </div>
                        </div>
                        <span className="badge badge-success badge-sm shrink-0">
                          {result.status || "Completed"}
                        </span>
                      </div>

                      <div className="text-xs text-base-content/70 space-y-1 bg-base-200/50 p-2.5 rounded-lg">
                        <div><span className="font-semibold">Test:</span> {testName}</div>
                        <div><span className="font-semibold">Technician:</span> {techName}</div>
                        <div><span className="font-semibold">Date:</span> {formatDate(result.completedAt || result.createdAt)}</div>
                      </div>

                      <button
                        onClick={() => navigate(`/dashboard/laboratory/results/${resId}`)}
                        className="btn btn-sm btn-primary text-white w-full gap-1.5"
                      >
                        <FiEye className="w-4 h-4" />
                        View Full Result
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-base-content/60">
                    Showing {(currentPage - 1) * RESULTS_PER_PAGE + 1} to{" "}
                    {Math.min(currentPage * RESULTS_PER_PAGE, totalResults)} of {totalResults}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="btn btn-sm btn-ghost border border-base-300 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="text-xs px-2 font-medium">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="btn btn-sm btn-ghost border border-base-300 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}

              {!error && labResults.length === 0 && (
                <div className="text-center py-16 bg-base-100 rounded-xl border border-dashed border-base-300">
                  <FaFlask className="w-12 h-12 mx-auto text-base-content/30 mb-3" />
                  <h3 className="font-bold text-lg text-base-content">No lab results found</h3>
                  <p className="text-sm text-base-content/60 mt-1">
                    {query || periodFilter !== "all" ? "No reports match your search or dates." : "No laboratory results have been recorded yet."}
                  </p>
                </div>
              )}
        </div>
      </div>
    </LaboratoryLayout>
  );
};

export default LabResultsHistory;
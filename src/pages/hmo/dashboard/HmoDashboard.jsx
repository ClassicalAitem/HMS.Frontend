import React, { useEffect, useMemo, useState, useCallback } from "react";
import { fullNameOf } from '@/utils/person';
import { hmoProvidersFor, hmosForSubject } from '@/utils/hmo';
import { Link, useNavigate } from "react-router-dom";
import { HmoLayout } from "@/layouts/hmo";
import { getHmoSummary } from "@/services/api/hmoAPI";
import { getBillingRecords } from "@/services/api/billingAPI";
import { useRecordPage } from "@/hooks/useRecordPage";
import { toHmoClaim } from "@/utils/hmoClaim";
import { getPatients } from "@/services/api/patientsAPI";
import { getDependants } from "@/services/api/dependantAPI";
import { PATIENT_STATUS } from "@/constants/patientStatus";
import { normalizeStatus } from "@/utils/statusUtils";
import { useAppSelector } from "@/store/hooks";
import { formatNigeriaDate, formatNigeriaTime } from "@/utils/formatDateTimeUtils";
import KolakLoader from "@/components/common/KolakLoader";
import { EmptyState } from "@/components/common";
import {
  FaShieldAlt,
  FaFileInvoiceDollar,
  FaUserClock,
  FaBuilding,
  FaCheckCircle,
  FaTimesCircle,
  FaExclamationTriangle,
  FaArrowRight,
  FaSearch,
  FaTimes,
  FaUsers,
  FaExternalLinkAlt,
  FaClock,
  FaBan
} from "react-icons/fa";
import { RiRefreshLine, RiSuitcaseLine } from "react-icons/ri";
import { MdHealthAndSafety } from "react-icons/md";

const REVIEWED_BILLS = { hmo: "decided", reviewed: "true" };
const NO_PLANS = { total: 0, active: 0, expiring: 0, expired: 0, providers: [], expirations: [] };

const HmoDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [plans, setPlans] = useState(NO_PLANS);
  const [decisions, setDecisions] = useState({});
  const [awaitingQueue, setAwaitingQueue] = useState([]);
  const [activeTab, setActiveTab] = useState("queue"); // "queue" | "recent_claims"
  const claims = useRecordPage(getBillingRecords, REVIEWED_BILLS, "", activeTab === "recent_claims");
  const { search: searchQuery, setSearch: setSearchQuery } = claims;

  const fetchData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const waiting = { status: PATIENT_STATUS.AWAITING_HMO, limit: "all" };
      const [summaryRes, patientsRes, dependantsRes] = await Promise.allSettled([
        getHmoSummary(),
        getPatients(waiting),
        getDependants(waiting),
      ]);

      const summary = summaryRes.status === "fulfilled" ? summaryRes.value?.data?.data : null;
      if (summary) {
        setPlans(summary.plans);
        setDecisions(summary.claims);
      }

      const patients = patientsRes.status === "fulfilled" ? patientsRes.value?.data ?? [] : [];
      const dependants = dependantsRes.status === "fulfilled" ? dependantsRes.value?.data?.data ?? [] : [];

      const queuePatients = patients
        .filter((p) => normalizeStatus(p?.status) === PATIENT_STATUS.AWAITING_HMO)
        .map((p) => ({
          id: p.id,
          patientId: p.id,
          dependantId: null,
          type: "patient",
          name: fullNameOf(p) || "Unknown",
          displayId: p.hospitalId || p.id || "—",
          gender: p.gender || "",
          hmoProvider: hmoProvidersFor(p, null, "HMO Insurance"),
          hmoPolicy: hmosForSubject(p)[0]?.memberId || "—",
          updatedAt: p.updatedAt || p.createdAt,
          snapshot: p,
        }));

      const queueDependants = dependants
        .filter((d) => normalizeStatus(d?.status) === PATIENT_STATUS.AWAITING_HMO)
        .map((d) => ({
          id: d.id,
          patientId: d.patientId,
          dependantId: d.id,
          type: "dependant",
          relationshipType: d.relationshipType || "Dependant",
          name: fullNameOf(d) || "Dependant",
          displayId: d.patient?.hospitalId || "—",
          gender: d.gender || "",
          hmoProvider: hmoProvidersFor(d.patient, d.id, "HMO Insurance"),
          hmoPolicy: hmosForSubject(d.patient, d.id)[0]?.memberId || "—",
          updatedAt: d.updatedAt || d.createdAt,
          snapshot: d,
        }));

      setAwaitingQueue(
        [...queuePatients, ...queueDependants].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
      );
    } catch (err) {
      console.error("HmoDashboard: fetch error", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefresh = () => {
    fetchData(true);
    if (activeTab === "recent_claims") claims.refresh();
  };

  const stats = {
    queueCount: awaitingQueue.length,
    totalClaims: Object.values(decisions).reduce((sum, count) => sum + count, 0),
    approvedClaims: decisions.approved || 0,
    rejectedClaims: decisions.rejected || 0,
  };

  // Filtered Queue
  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return awaitingQueue;
    return awaitingQueue.filter((item) =>
      [item.name, item.displayId, item.hmoProvider, item.hmoPolicy]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [awaitingQueue, searchQuery]);

  const recentClaims = useMemo(
    () => claims.records.slice(0, 10).map((bill) => toHmoClaim(bill, "HMO Insurance")),
    [claims.records]
  );

  const handleReviewPatient = (item) => {
    if (!item?.patientId) return;
    navigate(`/dashboard/hmo/incoming/${item.patientId}`, {
      state: {
        patientSnapshot: item.type === "dependant" ? null : item.snapshot,
        dependantId: item.dependantId,
      },
    });
  };

  const getDecisionBadge = (decision) => {
    switch (decision) {
      case "approved":
        return <span className="badge badge-success badge-sm text-white font-bold">Approved</span>;
      case "partial":
      case "mixed":
        return <span className="badge badge-warning badge-sm font-bold">Partial</span>;
      case "rejected":
        return <span className="badge badge-error badge-sm text-white font-bold">Rejected</span>;
      default:
        return <span className="badge badge-ghost badge-sm capitalize">{decision}</span>;
    }
  };

  return (
    <HmoLayout>
      {loading && <KolakLoader fullscreen />}
      <div className="flex flex-col flex-1 bg-base-100 min-w-0">
        <div className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-6">

          {/* WELCOME HEADER SECTION */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 rounded-2xl bg-[#00943C]/10 text-[#00943C] shadow-xs">
                <MdHealthAndSafety size={28} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold text-base-content">
                    Welcome, <span className="text-primary">{[user?.firstName, user?.lastName].filter(Boolean).join(" ") || "HMO Officer"}</span>
                  </h1>
                  <span className="badge badge-primary badge-sm font-bold uppercase tracking-wider">HMO Officer</span>
                </div>
                <p className="text-xs sm:text-sm text-base-content/60 mt-0.5">
                  Manage patient insurance authorizations, verify medical claims, and track provider policies
                </p>
              </div>
            </div>

            {/* QUICK ACTIONS */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="btn btn-outline border-base-300 hover:border-primary hover:bg-primary/5 hover:text-primary btn-sm gap-2"
                title="Refresh dashboard metrics"
              >
                <RiRefreshLine className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
                <span className="text-xs font-semibold">{refreshing ? "Refreshing..." : "Refresh"}</span>
              </button>

              <Link
                to="/dashboard/hmo/incoming"
                className="btn btn-primary btn-sm gap-2 font-bold shadow-xs relative"
              >
                <RiSuitcaseLine className="w-4 h-4" />
                <span className="text-xs">Incoming Queue</span>
                {stats.queueCount > 0 && (
                  <span className="badge badge-error badge-xs text-white font-extrabold px-1.5 py-0.5">
                    {stats.queueCount}
                  </span>
                )}
              </Link>

              <Link
                to="/dashboard/hmo/patients"
                className="btn btn-outline border-base-300 hover:border-base-content hover:bg-base-200 btn-sm gap-1.5"
              >
                <FaUsers className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold">Claims History</span>
              </Link>
            </div>
          </div>

          {/* TOP 4 VIBRANT KPI CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

            {/* Card 1: Awaiting Authorization Queue */}
            <div 
              onClick={() => { setActiveTab("queue"); }}
              className={`p-5 rounded-2xl bg-base-100 border transition-all cursor-pointer shadow-xs flex flex-col justify-between ${
                activeTab === "queue"
                  ? "border-primary ring-2 ring-primary/20 bg-primary/5"
                  : "border-base-300 hover:border-base-content/30"
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider">Awaiting Authorization</span>
                  <div className="text-3xl font-black text-primary mt-1">
                    {stats.queueCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-primary/10 text-primary">
                  <FaUserClock className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-base-200/60 text-xs text-base-content/60 flex items-center justify-between">
                <span>Patients in queue</span>
                {stats.queueCount > 0 ? (
                  <span className="badge badge-warning badge-xs font-bold">Action Needed</span>
                ) : (
                  <span className="badge badge-success badge-xs text-white font-bold">Cleared</span>
                )}
              </div>
            </div>

            {/* Card 2: Decided Claims */}
            <div 
              onClick={() => { setActiveTab("recent_claims"); }}
              className={`p-5 rounded-2xl bg-base-100 border transition-all cursor-pointer shadow-xs flex flex-col justify-between ${
                activeTab === "recent_claims"
                  ? "border-success ring-2 ring-success/20 bg-success/5"
                  : "border-base-300 hover:border-base-content/30"
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider">Reviewed Claims</span>
                  <div className="text-3xl font-black text-success mt-1">
                    {stats.totalClaims}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-success/10 text-success">
                  <FaFileInvoiceDollar className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-base-200/60 text-xs text-base-content/60 flex items-center justify-between">
                <span className="text-success font-medium">✓ {stats.approvedClaims} Approved</span>
                <span className="text-error font-medium">✕ {stats.rejectedClaims} Rejected</span>
              </div>
            </div>

            {/* Card 3: Registered Plans */}
            <div className="p-5 rounded-2xl bg-base-100 border border-base-300 shadow-xs flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider">HMO Plans</span>
                  <div className="text-3xl font-black text-base-content mt-1">
                    {plans.total}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-base-200 text-base-content">
                  <FaBuilding className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-base-200/60 text-xs text-base-content/60 flex items-center justify-between">
                <span>{plans.active} active plans</span>
                {plans.expiring > 0 && (
                  <span className="badge badge-warning badge-xs font-bold">{plans.expiring} Expiring</span>
                )}
              </div>
            </div>

            {/* Card 4: Expired HMO Plans */}
            <div className="p-5 rounded-2xl bg-base-100 border border-base-300 shadow-xs flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-base-content/60 uppercase tracking-wider">Expired HMO</span>
                  <div className="text-3xl font-black text-error mt-1">
                    {plans.expired}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-error/10 text-error">
                  <FaBan className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-base-200/60 text-xs text-base-content/60 flex items-center justify-between">
                <span>Past validity date</span>
                {plans.expired > 0 ? (
                  <span className="badge badge-error badge-xs text-white font-bold">Needs Renewal</span>
                ) : (
                  <span className="badge badge-ghost badge-xs text-base-content/60">0 Expired</span>
                )}
              </div>
            </div>
          </div>

          {/* MAIN SECTION: 2-COLUMN GRID (8 COLS / 4 COLS) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            {/* LEFT COLUMN: LIVE QUEUE & CLAIMS ACTIVITY (8 COLS) */}
            <div className="lg:col-span-8 space-y-4">
              <div className="card bg-base-100 border border-base-300 shadow-sm overflow-hidden">
                
                {/* TOOLBAR & TAB SWITCHER */}
                <div className="p-4 sm:p-5 border-b border-base-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-base-100">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab("queue")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                        activeTab === "queue"
                          ? "bg-primary text-primary-content shadow-xs"
                          : "bg-base-200 text-base-content/70 hover:text-base-content hover:bg-base-300"
                      }`}
                    >
                      <FaUserClock className="w-3.5 h-3.5" />
                      <span>Authorization Queue</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                        activeTab === "queue" ? "bg-primary-content/20 text-primary-content" : "bg-base-300 text-base-content/70"
                      }`}>
                        {awaitingQueue.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("recent_claims")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                        activeTab === "recent_claims"
                          ? "bg-primary text-primary-content shadow-xs"
                          : "bg-base-200 text-base-content/70 hover:text-base-content hover:bg-base-300"
                      }`}
                    >
                      <FaFileInvoiceDollar className="w-3.5 h-3.5" />
                      <span>Recent Decisions</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                        activeTab === "recent_claims" ? "bg-primary-content/20 text-primary-content" : "bg-base-300 text-base-content/70"
                      }`}>
                        {stats.totalClaims}
                      </span>
                    </button>
                  </div>

                  {/* Quick Search inside active tab */}
                  <div className="relative w-full sm:w-64">
                    <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/40 w-3 h-3" />
                    <input
                      type="text"
                      placeholder="Search patient, ID, HMO..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="input input-xs input-bordered w-full pl-8 pr-7 text-xs rounded-xl"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-base-content/40 hover:text-base-content"
                      >
                        <FaTimes className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* TAB 1 CONTENT: AWAITING AUTHORIZATION QUEUE */}
                {activeTab === "queue" && (
                  <div>
                    {filteredQueue.length === 0 ? (
                      <div className="py-14">
                        <EmptyState
                          title="Queue is empty"
                          description={
                            searchQuery
                              ? `No patients match "${searchQuery}" in the authorization queue.`
                              : "All HMO clearance requests have been processed! No patients are currently waiting."
                          }
                          actionLabel={searchQuery ? "Clear Search" : "Refresh"}
                          onAction={searchQuery ? () => setSearchQuery("") : handleRefresh}
                        />
                      </div>
                    ) : (
                      <div className="divide-y divide-base-200">
                        {/* Table Header */}
                        <div className="hidden md:grid grid-cols-12 gap-2 px-5 py-3 bg-base-200/60 text-xs font-semibold text-base-content/50 uppercase tracking-wider">
                          <div className="col-span-1">#</div>
                          <div className="col-span-4">Patient Profile</div>
                          <div className="col-span-2">Hospital ID</div>
                          <div className="col-span-3">Insurance Policy</div>
                          <div className="col-span-2 text-right">Action</div>
                        </div>

                        {filteredQueue.map((item, idx) => {
                          const initial = (item.name || "P")[0].toUpperCase();
                          return (
                            <div
                              key={item.id}
                              className="p-4 md:px-5 md:py-3.5 hover:bg-base-200/40 transition-colors"
                            >
                              {/* Desktop Row */}
                              <div className="hidden md:grid grid-cols-12 gap-2 items-center text-xs">
                                <div className="col-span-1 font-bold text-base-content/40">
                                  {idx + 1}
                                </div>
                                <div className="col-span-4 min-w-0 pr-2">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-black flex items-center justify-center flex-shrink-0 text-xs">
                                      {initial}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-bold text-base-content truncate text-sm">{item.name}</p>
                                      <div className="flex items-center gap-1.5 text-[11px] text-base-content/50">
                                        <span className={`badge badge-xs ${item.type === "dependant" ? "badge-secondary" : "badge-ghost"}`}>
                                          {item.type === "dependant" ? item.relationshipType : "Patient"}
                                        </span>
                                        {item.gender && <span className="capitalize">• {item.gender}</span>}
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <div className="col-span-2">
                                  <span className="font-mono font-bold text-xs px-2 py-1 rounded bg-base-200 text-base-content/80">
                                    {item.displayId}
                                  </span>
                                </div>

                                <div className="col-span-3 min-w-0 pr-2">
                                  <div className="font-bold text-base-content truncate text-xs">
                                    {item.hmoProvider}
                                  </div>
                                  <div className="text-[11px] text-base-content/50 font-mono truncate">
                                    ID: {item.hmoPolicy}
                                  </div>
                                </div>

                                <div className="col-span-2 flex justify-end">
                                  <button
                                    onClick={() => handleReviewPatient(item)}
                                    className="btn btn-xs btn-primary gap-1 font-bold shadow-2xs"
                                  >
                                    <span>Review</span>
                                    <FaArrowRight className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Mobile Row */}
                              <div className="block md:hidden space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="font-bold text-sm text-base-content">{item.name}</p>
                                    <span className="font-mono font-bold text-xs text-primary">{item.displayId}</span>
                                  </div>
                                  <span className={`badge badge-sm ${item.type === "dependant" ? "badge-secondary" : "badge-ghost"}`}>
                                    {item.type === "dependant" ? item.relationshipType : "Patient"}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-xs bg-base-200/50 p-2 rounded-lg">
                                  <span className="font-semibold text-base-content/70">{item.hmoProvider}</span>
                                  <span className="font-mono text-base-content/60">Policy: {item.hmoPolicy}</span>
                                </div>
                                <div className="flex items-center justify-between pt-1">
                                  <span className="text-[11px] text-base-content/50">
                                    {item.updatedAt ? formatNigeriaTime(item.updatedAt) : "—"}
                                  </span>
                                  <button
                                    onClick={() => handleReviewPatient(item)}
                                    className="btn btn-xs btn-primary gap-1 font-bold"
                                  >
                                    <span>Review Claims</span>
                                    <FaArrowRight className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2 CONTENT: RECENT CLAIMS DECISIONS */}
                {activeTab === "recent_claims" && (
                  <div>
                    {claims.loading && recentClaims.length === 0 ? (
                      <div className="py-14 flex justify-center">
                        <KolakLoader />
                      </div>
                    ) : recentClaims.length === 0 ? (
                      <div className="py-14">
                        <EmptyState
                          title={claims.failed ? "The claims could not be loaded" : "No reviewed claims found"}
                          description={
                            claims.failed
                              ? "Check the connection and try again."
                              : searchQuery
                              ? `No claims matched "${searchQuery}".`
                              : "No HMO claims have been reviewed yet."
                          }
                          actionLabel={claims.failed ? "Try again" : "Clear Filter"}
                          onAction={claims.failed ? claims.refresh : () => setSearchQuery("")}
                        />
                      </div>
                    ) : (
                      <div className="divide-y divide-base-200">
                        {/* Table Header */}
                        <div className="hidden md:grid grid-cols-12 gap-2 px-5 py-3 bg-base-200/60 text-xs font-semibold text-base-content/50 uppercase tracking-wider">
                          <div className="col-span-3">Patient</div>
                          <div className="col-span-2">Hospital ID</div>
                          <div className="col-span-2">Decision</div>
                          <div className="col-span-2">HMO Covered</div>
                          <div className="col-span-2">Patient Owes</div>
                          <div className="col-span-1 text-right">Date</div>
                        </div>

                        {recentClaims.map((claim) => (
                          <div
                            key={claim.id}
                            className="p-4 md:px-5 md:py-3.5 hover:bg-base-200/40 transition-colors"
                          >
                            {/* Desktop Row */}
                            <div className="hidden md:grid grid-cols-12 gap-2 items-center text-xs">
                              <div className="col-span-3 min-w-0 pr-2">
                                <p className="font-bold text-base-content truncate">{claim.name}</p>
                                <p className="text-[11px] text-base-content/50 truncate">{claim.hmoProvider}</p>
                              </div>

                              <div className="col-span-2">
                                <span className="font-mono text-xs font-bold text-base-content/80">
                                  {claim.displayId}
                                </span>
                              </div>

                              <div className="col-span-2">
                                {getDecisionBadge(claim.decision)}
                              </div>

                              <div className="col-span-2 font-bold text-success">
                                ₦{claim.hmoCovered.toLocaleString()}
                              </div>

                              <div className="col-span-2 font-semibold text-base-content/70">
                                ₦{claim.patientOwes.toLocaleString()}
                              </div>

                              <div className="col-span-1 text-right text-[11px] text-base-content/50">
                                {claim.approvedAt ? formatNigeriaDate(claim.approvedAt) : "—"}
                              </div>
                            </div>

                            {/* Mobile Row */}
                            <div className="block md:hidden space-y-2">
                              <div className="flex items-center justify-between">
                                <p className="font-bold text-sm text-base-content">{claim.name}</p>
                                {getDecisionBadge(claim.decision)}
                              </div>
                              <div className="flex items-center justify-between text-xs text-base-content/60">
                                <span>{claim.displayId}</span>
                                <span>Covered: <strong className="text-success font-bold">₦{claim.hmoCovered.toLocaleString()}</strong></span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Card Footer Link */}
                <div className="p-3 bg-base-200/40 border-t border-base-200 text-center">
                  <Link
                    to={activeTab === "queue" ? "/dashboard/hmo/incoming" : "/dashboard/hmo/patients"}
                    className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1.5"
                  >
                    <span>View all in {activeTab === "queue" ? "Incoming Queue" : "HMO Patients"}</span>
                    <FaArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: REAL PROVIDER BREAKDOWN & EXPIRY HEALTH (4 COLS) */}
            <div className="lg:col-span-4 space-y-5">
              
              {/* Card 1: Top HMO Providers Distribution */}
              <div className="card bg-base-100 border border-base-300 shadow-sm p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-primary/10 text-primary">
                      <FaShieldAlt className="w-4 h-4" />
                    </div>
                    <h3 className="font-bold text-sm text-base-content">Top Providers</h3>
                  </div>
                  <span className="text-xs text-base-content/50 font-medium">{plans.total} policies</span>
                </div>

                {plans.providers.length === 0 ? (
                  <p className="text-xs text-base-content/50 italic py-3 text-center">No provider records yet</p>
                ) : (
                  <div className="space-y-3">
                    {plans.providers.map((prov, i) => {
                      const percent = plans.total > 0 ? Math.round((prov.count / plans.total) * 100) : 0;
                      return (
                        <div key={i} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-bold text-base-content/80 truncate max-w-[160px]">{prov.name}</span>
                            <span className="text-base-content/60 font-semibold">{prov.count} ({percent}%)</span>
                          </div>
                          <div className="w-full bg-base-200 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-primary h-full rounded-full transition-all duration-500"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Card 2: Real Patient Policy Expirations Alert */}
              <div className="card bg-base-100 border border-base-300 shadow-sm p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-warning/10 text-warning">
                      <FaClock className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-base-content">Policy Expirations</h3>
                      <p className="text-[11px] text-base-content/50">Patient policy renewal tracking</p>
                    </div>
                  </div>
                  {plans.expired > 0 && (
                    <span className="badge badge-error badge-xs font-bold text-white">
                      {plans.expired} Expired
                    </span>
                  )}
                </div>

                {plans.expirations.length === 0 ? (
                  <div className="py-4 text-center text-xs text-base-content/60">
                    <FaCheckCircle className="w-5 h-5 text-success mx-auto mb-1.5 opacity-80" />
                    <p className="font-semibold text-base-content">All Policies Up to Date</p>
                    <p className="text-[11px] text-base-content/50 mt-0.5">No expired or expiring patient policies found.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-base-200">
                    {plans.expirations.map((item) => {
                      return (
                        <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between text-xs">
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-bold text-base-content truncate">{item.patientName}</p>
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-base-200 text-primary">
                                {item.hospitalId}
                              </span>
                            </div>
                            <p className="text-[11px] text-base-content/60 truncate mt-0.5">
                              <span className="font-semibold text-base-content/80">{item.provider}</span> • ID: {item.memberId}
                            </p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <span className={`badge badge-xs font-bold ${
                              item.isExpired 
                                ? "badge-error text-white" 
                                : item.daysLeft <= 30 
                                  ? "badge-warning" 
                                  : "badge-ghost"
                            }`}>
                              {item.isExpired ? "Expired" : `${item.daysLeft}d left`}
                            </span>
                            <div className="text-[10px] text-base-content/40 mt-0.5">
                              {formatNigeriaDate(item.expiresAt)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-2 border-t border-base-200 text-center">
                  <Link
                    to="/dashboard/hmo/patients"
                    className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>Manage all patient plans</span>
                    <FaExternalLinkAlt className="w-2.5 h-2.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </HmoLayout>
  );
};

export default HmoDashboard;

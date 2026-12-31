import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Header, EmptyState } from "@/components/common";
import { FaUserCheck } from "react-icons/fa";
import { RiSearchLine, RiArrowLeftSLine, RiArrowRightSLine } from "react-icons/ri";
import { getConsultations } from "@/services/api/consultationAPI";
import { getAllAnteNatalRecords } from "@/services/api/anteNatalAPI";
import { getPatientById } from "@/services/api/patientsAPI";
import { getDependantById } from "@/services/api/dependantAPI";
import { useAppSelector } from "@/store/hooks";
import { formatNigeriaTime } from "@/utils/formatDateTimeUtils";
import { isInRange, periodRange, personKey, visitsByPersonAndDay } from "@/utils/attendedPeriod";
import { MedicalDirectorLayout } from "@/layouts/medical-director";

const PERIODS = [
  { id: "today", label: "Today", title: "Attended Today", when: "today" },
  { id: "week", label: "This Week", title: "Attended This Week", when: "this week" },
];

// Name, type, visit, diagnosis, day or time, action
const COLUMNS = "grid-cols-[minmax(0,2fr)_5.5rem_5.5rem_minmax(0,2fr)_5.5rem_4rem]";

// Works for both consultation and antenatal record shapes
const isSeenBy = (record, doctorId) =>
  [record?.doctorId, record?.doctor, record?.createdById, record?.createdBy].some((person) => {
    const id = typeof person === "object" ? person?.id || person?._id : person;
    return Boolean(id) && String(id) === String(doctorId);
  });

const AttendedToday = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAppSelector((state) => state.auth);
  const doctorId = user?.id || user?._id;

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState([]); // normalized, deduped
  // Today shows first. Coming back from a record opened in the week list returns to the week.
  const [period, setPeriod] = useState(location.state?.period === "week" ? "week" : "today");
  const { title, when } = PERIODS.find((p) => p.id === period);
  const [refreshKey, setRefreshKey] = useState(0);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [resolved, setResolved] = useState({});
  const pageSize = 10;

  const toggleSidebar = () => setIsSidebarOpen((v) => !v);
  const closeSidebar = () => setIsSidebarOpen(false);

  useEffect(() => {
    if (!doctorId) return;
    let mounted = true;

    const load = async () => {
      try {
        setLoading(true);

        const range = periodRange(period);
        const startAt = range.startAt.toISOString();
        const endAt = range.endAt.toISOString();
        const [consultRes, antenatalRes] = await Promise.allSettled([
          getConsultations({ createdAtFrom: startAt, createdAtTo: endAt }),
          getAllAnteNatalRecords({ recordCreatedAtFrom: startAt, recordCreatedAtTo: endAt }),
        ]);

        const consultations = consultRes.status === "fulfilled"
          ? (() => {
              const raw = consultRes.value?.data ?? consultRes.value ?? [];
              return Array.isArray(raw) ? raw : raw?.data ?? [];
            })()
          : [];

        const antenatalRecords = antenatalRes.status === "fulfilled"
          ? (() => {
              // Each card holds the records of everyone on it
              const cards = Array.isArray(antenatalRes.value) ? antenatalRes.value : [];
              return cards.flatMap((card) =>
                (card?.anteNatalRecords || []).map((record) => ({
                  ...record,
                  patientId: record.patientId || card.patientId,
                  patient: record.patient || card.patient,
                }))
              );
            })()
          : [];

        // Normalize both into a common event shape
        const consultEvents = consultations
          .filter((c) => isSeenBy(c, doctorId) && isInRange(c?.createdAt, range))
          .map((c) => ({
            source: "Consultation",
            patientId: typeof c.patientId === 'object' ? (c.patientId?.id || c.patientId?._id) : c.patientId,
            dependantId: typeof c.dependantId === 'object' ? (c.dependantId?.id || c.dependantId?._id) : (c.dependantId || null),
            patient: c.patient || (typeof c.patientId === 'object' ? c.patientId : null),
            dependant: c.dependant || (typeof c.dependantId === 'object' ? c.dependantId : null),
            createdAt: c.createdAt,
            diagnosis: c?.diagnosis || "—",
          }));

        const antenatalEvents = antenatalRecords
          .filter((r) => isSeenBy(r, doctorId) && isInRange(r?.createdAt, range))
          .map((r) => ({
            source: "Antenatal",
            patientId: typeof r.patientId === 'object' ? (r.patientId?.id || r.patientId?._id) : r.patientId,
            dependantId: typeof r.dependantId === 'object' ? (r.dependantId?.id || r.dependantId?._id) : (r.dependantId || null),
            patient: r.patient || (typeof r.patientId === 'object' ? r.patientId : null),
            dependant: r.dependant || (typeof r.dependantId === 'object' ? r.dependantId : null),
            createdAt: r.createdAt,
            diagnosis: "Antenatal visit",
          }));

        const allEvents = [...consultEvents, ...antenatalEvents];

        const finalResolved = {};
        allEvents.forEach((e) => {
          const key = personKey(e);
          if (!finalResolved[key]) {
            if (e.dependantId && e.dependant) {
              const dep = e.dependant;
              const guardian = e.patient || {};
              finalResolved[key] = {
                name: `${dep.firstName || ""} ${dep.lastName || ""}`.trim() || dep.fullName || "Dependant",
                type: "Dependant",
                displayId: dep.hospitalId || guardian.hospitalId || e.patientId,
                guardianName: `${guardian.firstName || ""} ${guardian.lastName || ""}`.trim() || null,
                guardianHospitalId: guardian.hospitalId || null,
              };
            } else if (e.patient && !e.dependantId) {
              const pat = e.patient;
              finalResolved[key] = {
                name: `${pat.firstName || ""} ${pat.lastName || ""}`.trim() || pat.fullName || "Unknown",
                type: "Patient",
                displayId: pat.hospitalId || e.patientId,
              };
            } else {
              finalResolved[key] = { name: e.dependantId ? "Dependant" : "Unknown", type: e.dependantId ? "Dependant" : "Patient", displayId: e.patientId };
            }
          }
        });
        if (mounted) setResolved((prev) => ({ ...prev, ...finalResolved }));

        if (mounted) setEvents(visitsByPersonAndDay(allEvents));
      } catch (err) {
        console.error("AttendedToday: fetch error", err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => { mounted = false; };
  }, [refreshKey, doctorId, period]);

  // Names are resolved synchronously with the events data from the backend

  const onRefresh = () => setRefreshKey((k) => k + 1);
const enriched = useMemo(
  () =>
    events.map((e) => {
      const info = resolved[personKey(e)] || {};
      return {
        id: e.id,
        patientId: e.patientId,
        dependantId: e.dependantId,
        name: info.name || "Loading…",
        type: info.type || (e.dependantId ? "Dependant" : "Patient"),
        displayId: info.displayId || e.patientId,
        guardianName: info.guardianName || null,
        guardianHospitalId: info.guardianHospitalId || null,
        diagnosis: e.diagnosis,
        sources: e.sources,
        day: period === "week" ? new Date(e.createdAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "",
        time: e.createdAt ? formatNigeriaTime(e.createdAt) : "—",
      };
    }),
  [events, resolved, period]
);

  useEffect(() => { setPage(0); }, [query, period, enriched.length]);

  const q = query.trim().toLowerCase();
  const filteredItems = q
    ? enriched.filter((d) =>
        [d?.name, d?.displayId, d?.diagnosis].filter(Boolean).join(" ").toLowerCase().includes(q)
      )
    : enriched;

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const visible = filteredItems.slice(page * pageSize, (page + 1) * pageSize);

  const handleView = (row) => {
    navigate(`/dashboard/medical-director/medical-history/${row.patientId}`, {
      state: { from: "attended-today", period, dependantId: row.dependantId },
    });
  };

  return (
 <MedicalDirectorLayout>
      <div className="flex flex-col flex-1 bg-base-100 min-w-0">
     
        <div className="overflow-y-auto flex-1 p-4 sm:p-6">
          <div className="mb-6">
            <div className="flex items-center gap-3">
              <FaUserCheck size={22} className="text-primary flex-shrink-0" />
              <h1 className="text-xl sm:text-2xl font-bold text-primary">{title}</h1>
            </div>
            <p className="text-xs sm:text-sm text-base-content/60 mt-1">
              Patients and dependants you've seen {when} (consultations & antenatal).
            </p>
          </div>

          <div className="join mb-4" role="group" aria-label="Choose the period">
            {PERIODS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={period === id}
                onClick={() => setPeriod(id)}
                className={`join-item btn btn-sm ${period === id ? "btn-primary" : "btn-outline"}`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Search and Action Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5">
            <div className="relative w-full sm:max-w-sm">
              <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/40" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, ID, diagnosis..."
                className="input input-bordered input-sm pl-9 w-full"
              />
            </div>
            <div className="flex items-center gap-2 justify-between sm:justify-start">
              {query && (
                <button onClick={() => setQuery("")} className="btn btn-ghost btn-sm flex-1 sm:flex-none">
                  Clear
                </button>
              )}
              <button onClick={onRefresh} className="btn btn-outline btn-sm sm:ml-auto w-full sm:w-auto">
                Refresh
              </button>
            </div>
          </div>

          {/* Card Container for Data */}
          <div className="card bg-base-100 border border-base-200 shadow-sm overflow-hidden">
            {/* Desktop Table Header */}
            {!loading && filteredItems.length > 0 && (
              <div className={`hidden md:grid ${COLUMNS} gap-3 px-5 py-3 bg-base-200/60 border-b border-base-200 text-xs font-semibold text-base-content/50 uppercase tracking-wider`}>
                <div>Name</div>
                <div>Type</div>
                <div>Visit</div>
                <div>Diagnosis</div>
                <div>{period === "week" ? "Day" : "Time"}</div>
                <div className="text-right">Action</div>
              </div>
            )}

            <div className="divide-y divide-base-200">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="p-4 md:px-5 md:py-4">
                    {/* Mobile Skeleton */}
                    <div className="block md:hidden space-y-2">
                      <div className="flex justify-between">
                        <div className="skeleton h-4 w-32 rounded" />
                        <div className="skeleton h-4 w-12 rounded" />
                      </div>
                      <div className="skeleton h-3 w-20 rounded" />
                      <div className="skeleton h-8 w-full rounded mt-2" />
                    </div>

                    {/* Desktop Skeleton */}
                    <div className={`hidden md:grid ${COLUMNS} gap-3 items-center`}>
                      <div><div className="skeleton h-4 w-36 rounded" /></div>
                      <div><div className="skeleton h-4 w-20 rounded" /></div>
                      <div><div className="skeleton h-4 w-20 rounded" /></div>
                      <div><div className="skeleton h-4 w-28 rounded" /></div>
                      <div><div className="skeleton h-4 w-16 rounded" /></div>
                      <div className="flex justify-end"><div className="skeleton h-8 w-16 rounded" /></div>
                    </div>
                  </div>
                ))
              ) : filteredItems.length === 0 ? (
                <div className="py-16">
                  <EmptyState
                    title="No patients attended yet"
                    description={query ? "No matches for your search." : `You haven't seen any patients ${when}.`}
                    actionLabel={query ? "Clear search" : "Refresh"}
                    onAction={query ? () => setQuery("") : onRefresh}
                  />
                </div>
              ) : (
                visible.map((row) => (
                  <div key={row.id} className="p-4 md:px-5 md:py-4 hover:bg-base-200/40 transition-colors">
                    {/* Mobile View Card Layout */}
                    <div className="block md:hidden space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-base-content truncate">{row.name}</p>
                          <span className="text-xs text-base-content/40 font-mono">{row.displayId}</span>
                          {row.type === "Dependant" && row.guardianHospitalId && (
                            <span className="text-[10px] text-base-content/40 block">
                              Guardian: {row.guardianName} ({row.guardianHospitalId})
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-base-content/60 whitespace-nowrap bg-base-200 px-2 py-0.5 rounded">
                          {row.day && `${row.day}, `}{row.time}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`badge badge-sm ${row.type === "Dependant" ? "badge-secondary" : "badge-primary"}`}>
                          {row.type}
                        </span>
                        {row.sources.map((s) => (
                          <span key={s} className={`badge badge-xs ${s === "Antenatal" ? "badge-accent text-white" : "badge-info"}`}>
                            {s}
                          </span>
                        ))}
                      </div>

                      <p className="text-xs text-base-content/70 line-clamp-2">
                        <span className="font-semibold">Diagnosis:</span> {row.diagnosis}
                      </p>

                      <button className="btn btn-sm btn-primary w-full mt-2" onClick={() => handleView(row)}>
                        View Record
                      </button>
                    </div>

                    {/* Desktop View Table Grid Layout */}
                    <div className={`hidden md:grid ${COLUMNS} gap-3 items-center`}>
                      <div className="min-w-0">
                        <p className="font-bold text-base-content truncate">{row.name}</p>
                        <span className="text-xs text-base-content/40 font-mono">{row.displayId}</span>
                      </div>
                      <div>
                        <span className={`badge badge-sm ${row.type === "Dependant" ? "badge-secondary" : "badge-primary"}`}>
                          {row.type}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {row.sources.map((s) => (
                          <span key={s} className={`badge badge-xs ${s === "Antenatal" ? "badge-accent text-white" : "badge-info"}`}>
                            {s}
                          </span>
                        ))}
                      </div>
                      <div className="min-w-0">
                        <span className="block text-sm text-base-content/70 truncate" title={row.diagnosis}>{row.diagnosis}</span>
                      </div>
                      <div>
                        {row.day && <span className="block whitespace-nowrap text-sm text-base-content/70">{row.day}</span>}
                        <span className={`whitespace-nowrap ${row.day ? "text-xs text-base-content/50" : "text-sm text-base-content/60"}`}>{row.time}</span>
                      </div>
                      <div className="flex justify-end">
                        <button className="btn btn-sm btn-primary" onClick={() => handleView(row)}>
                          View
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Pagination Controls */}
          {!loading && filteredItems.length > pageSize && (
            <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs sm:text-sm text-base-content/50 text-center sm:text-left">
                Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, filteredItems.length)} of {filteredItems.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                >
                  <RiArrowLeftSLine size={18} />
                </button>
                <span className="text-xs sm:text-sm font-medium">
                  {page + 1} / {totalPages}
                </span>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page === totalPages - 1}
                >
                  <RiArrowRightSLine size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
   </MedicalDirectorLayout>
  );
};

export default AttendedToday;
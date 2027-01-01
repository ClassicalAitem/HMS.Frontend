import React, { useEffect, useMemo, useState } from "react";
import { hmoProvidersFor } from '@/utils/hmo';
import { useNavigate } from "react-router-dom";
import { HmoLayout } from "@/layouts/hmo";
import { EmptyState } from "@/components/common";
import { RiSuitcaseLine, RiSearchLine, RiArrowLeftSLine, RiArrowRightSLine } from "react-icons/ri";
import { getPatients, getPatientById, updatePatientStatus } from "@/services/api/patientsAPI";
import { PATIENT_STATUS } from "@/constants/patientStatus";
import { normalizeStatus, getStatusBadgeClass, getStatusDisplayText } from "@/utils/statusUtils";
import { PatientStatusBadge } from "@/components/common";
import { formatNigeriaDateTime } from "@/utils/formatDateTimeUtils";
import { getDependants, updateDependantStatus } from "@/services/api/dependantAPI";
import KolakLoader from "@/components/common/KolakLoader";
import ClearItemButton from "@/components/common/ClearIncomingButton";
import ClearAllButton from "@/components/common/ClearAllButton";
import SentOnList, { QueueTabs } from "@/components/common/SentOnList";
import { useSentOn } from "@/hooks/useSentOn";
import { useNotifications } from "@/contexts/NotificationContext";
import { gotNoAnswer, useKeepPageInRange, useKeptList } from '@/hooks/useKeptList';

const IncomingHmo = () => {
  const navigate = useNavigate();
  const [patient, setPatient] = useState([]);
  const { items, setItems, loading, refreshing, setLoading } = useKeptList('hmo-incoming');
  const [refreshKey, setRefreshKey] = useState(0);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [sortOrder, setSortOrder] = useState("desc");
  const pageSize = 9;

  const { refreshQueueCount, lastUpdate } = useNotifications();
  const [activeList, setActiveList] = useState("waiting");
  const { people: sentOn, reload: reloadSentOn } = useSentOn(lastUpdate);

  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'refreshIncoming') setRefreshKey((k) => k + 1);
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);


  useEffect(() => {
    let mounted = true;
    const loadPatients = async () => {
      try {
        setLoading(true);

        const hmoStatuses = [
          PATIENT_STATUS.AWAITING_HMO
        ];

        const [patientsRes, dependantsRes] = await Promise.allSettled([
          getPatients({ status: PATIENT_STATUS.AWAITING_HMO, limit: 'all' }),
          getDependants({ status: PATIENT_STATUS.AWAITING_HMO, limit: 'all' }),
        ]);

        const allPatients = patientsRes.status === 'fulfilled'
          ? (Array.isArray(patientsRes.value?.data) ? patientsRes.value.data : [])
          : [];

        const allDependants = dependantsRes.status === 'fulfilled'
          ? (() => {
              const raw = dependantsRes.value?.data?.data ?? dependantsRes.value?.data ?? [];
              return Array.isArray(raw) ? raw : (raw?.dependants ?? []);
            })()
          : [];

        const mappedPatients = allPatients
          .filter((p) => hmoStatuses.includes(normalizeStatus(p?.status)))
          .map((p) => ({
            type: 'patient',
            id: p?.id || p?._id,
            patientId: p?.id || p?._id,
            dependantId: null,
            name: `${p?.firstName || ""} ${p?.lastName || ""}`.trim() || "Unknown",
            displayId: p?.hospitalId || p?.id || "—",
            status: normalizeStatus(p?.status),
            insurance: hmoProvidersFor(p, null, "—"),
            updatedAt: p?.updatedAt ? formatNigeriaDateTime(p.updatedAt) : "—",
            snapshot: p,
            statusUser: p?.statusUser,
            statusSenderName: p?.statusSenderName,
          }));

        const patientMap = new Map(allPatients.map(p => [p.id || p._id, p]));

        // Fetch any missing parent patients for dependants whose parent is not in the active HMO list
        const missingParentIds = Array.from(new Set(
          allDependants
            .map(d => d?.patientId || d?.patient?.id)
            .filter(id => id && !patientMap.has(id) && !allDependants.find(dep => (dep?.patientId === id || dep?.patient?.id === id) && dep?.patient?.hospitalId))
        ));

        if (missingParentIds.length > 0) {
          const fetchedParents = await Promise.allSettled(
            missingParentIds.map(id => getPatientById(id))
          );
          fetchedParents.forEach(res => {
            if (res.status === 'fulfilled') {
              const p = res.value?.data?.data ?? res.value?.data;
              if (p && (p.id || p._id)) {
                patientMap.set(p.id || p._id, p);
              }
            }
          });
        }

        const mappedDependants = allDependants
          .filter((d) => hmoStatuses.includes(normalizeStatus(d?.status)))
          .map((d) => {
            const parentPatient = d?.patient || patientMap.get(d?.patientId);
            const parentHospitalId = parentPatient?.hospitalId || d?.patient?.hospitalId || patientMap.get(d?.patientId)?.hospitalId;
            return {
              type: 'dependant',
              id: d?.id,
              patientId: d?.patientId,
              dependantId: d?.id,
              hospitalId: parentHospitalId || null,
              name: `${d?.firstName || ""} ${d?.lastName || ""}`.trim() || "Unknown",
              displayId: parentHospitalId || "—",
              badge: d?.relationshipType || 'Dependant',
              status: normalizeStatus(d?.status),
              insurance: hmoProvidersFor(parentPatient, d?.id, "—"),
              updatedAt: d?.updatedAt ? formatNigeriaDateTime(d.updatedAt) : "—",
              snapshot: d,
              statusUser: d?.statusUser,
              statusSenderName: d?.statusSenderName,
            };
          });

        const merged = [...mappedPatients, ...mappedDependants].sort((a, b) => {
          const aTime = new Date(a.snapshot?.updatedAt || a.snapshot?.createdAt || 0).getTime();
          const bTime = new Date(b.snapshot?.updatedAt || b.snapshot?.createdAt || 0).getTime();
          return bTime - aTime;
        });

        if (mounted) setItems(merged, gotNoAnswer(patientsRes, dependantsRes));
      } catch (err) {
        console.error("IncomingHmo: failed to load patients", err);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadPatients();
    return () => { mounted = false; };
  }, [refreshKey, lastUpdate]);

  const onRefresh = () => {
    setRefreshKey((k) => k + 1);
    reloadSentOn();
  };

  useEffect(() => {
    setPage(0);
  }, [query]);

  const viewPatient = (item) => {
    if (!item?.patientId) return;
    navigate(`/dashboard/hmo/incoming/${item.patientId}`, {
      state: {
        patientSnapshot: item.type === 'dependant' ? null : item.snapshot,
        dependantId: item.dependantId,
        dependantSnapshot: item.type === 'dependant' ? item.snapshot : null,
      },
    });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? items
      : items.filter((d) => {
          const hay = [d?.name, d?.displayId, d?.status, d?.insurance]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });

    return [...list].sort((a, b) => {
      const aTime = new Date(a.snapshot?.updatedAt || a.snapshot?.createdAt || 0).getTime();
      const bTime = new Date(b.snapshot?.updatedAt || b.snapshot?.createdAt || 0).getTime();
      return sortOrder === "desc" ? bTime - aTime : aTime - bTime;
    });
  }, [items, query, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  useKeepPageInRange(setPage, totalPages - 1);
  const start = page * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  




    const handleClear = async (patient) => {
    if (patient.type === 'dependant') {
      await updateDependantStatus(patient.dependantId, { status: PATIENT_STATUS.COMPLETED });
    } else {
      await updatePatientStatus(patient.patientId, { status: PATIENT_STATUS.COMPLETED });
    }
    localStorage.setItem('refreshIncoming', Date.now().toString());
    refreshQueueCount();
  };

  return (
    <HmoLayout>
      {loading && <KolakLoader fullscreen />}

      <section className="space-y-4 sm:space-y-5 min-w-0">
        <div>
          <div className="flex items-center gap-3 sm:gap-5">
            <RiSuitcaseLine size={24} className="text-primary sm:w-[25px]" />
            <h1 className="text-2xl font-bold text-primary sm:text-[32px]">Incoming HMO Requests</h1>
          </div>
          <p className="mt-1 text-xs text-base-content/70 sm:text-sm">
            Review patients sent to HMO for approval.
          </p>
        </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative w-full max-w-sm">
                <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/50" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search patients"
                  className="input input-bordered input-sm w-full pl-9"
                />
              </div>
              {query && (
                <button
                  onClick={() => setQuery("")}
                  className="btn btn-ghost btn-sm"
                >
                  Clear
                </button>
              )}
              <div className="flex gap-2 sm:ml-auto">
                <button onClick={onRefresh} className={`btn btn-outline btn-sm ${refreshing ? 'opacity-60' : ''}`} disabled={loading}>
                  Refresh
                </button>
                {activeList === "waiting" && (
                  <ClearAllButton items={items} updateStatusFn={handleClear} onCleared={onRefresh} />
                )}
              </div>
            </div>

            <QueueTabs
              active={activeList}
              onChange={setActiveList}
              waitingCount={items.length}
              sentOnCount={sentOn.length}
            />

            <div className="card overflow-hidden border border-base-200 bg-base-100 shadow-sm">
              {activeList === "sent" && <SentOnList people={sentOn} query={query} />}
              {activeList === "waiting" && !loading && items.length > 0 && (
                <div className="hidden grid-cols-12 gap-2 border-b border-base-200 bg-base-200/60 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-base-content/50 md:grid">
                  <div className="col-span-3">Patient</div>
                  <div className="col-span-2">Patient ID</div>
                  <div className="col-span-2">Type</div>
                  <div className="col-span-2">Status</div>
                  <div
                    className="col-span-2 flex items-center gap-1 cursor-pointer select-none hover:text-base-content transition-colors"
                    onClick={() => setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
                    title="Click to toggle sort order"
                  >
                    <span>Updated</span>
                    <span className="text-xs">{sortOrder === "desc" ? "▼" : "▲"}</span>
                  </div>
                  <div className="col-span-1 text-right">Action</div>
                </div>
              )}

              <div className={`divide-y divide-base-200 ${activeList === "sent" ? "hidden" : ""}`}>
                {loading ? (
                  <div className="py-16">
                    <KolakLoader />
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="py-16">
                    <EmptyState
                      title="No HMO requests found"
                      description={
                        query ? "No matches for your search." : "No incoming HMO requests right now."
                      }
                      actionLabel={query ? "Clear search" : "Refresh"}
                      onAction={query ? () => setQuery("") : onRefresh}
                    />
                  </div>
                ) : (
                  visible.map((item) => {
                    const badgeClass = getStatusBadgeClass(item.status);
                    const displayStatus = getStatusDisplayText(item.status);

                    return (
                      <div
                        key={item.id}
                        className="grid gap-2.5 px-4 py-3.5 transition-colors hover:bg-base-200/40 md:grid-cols-12 md:items-center md:gap-2 md:px-5 md:py-4 cursor-pointer"
                        onClick={() => viewPatient(item)}
                      >
                        {/* Name + ID — paired row on mobile, separate grid cols on desktop */}
                        <div className="flex items-baseline justify-between gap-3 md:contents">
                          <div className="min-w-0 md:col-span-3">
                            <p className="text-sm font-bold text-base-content truncate md:text-base">
                              {item.name}
                            </p>
                          </div>
                          <div className="shrink-0 md:col-span-2">
                            <span className="text-xs font-mono text-base-content/70 md:text-sm">
                              {item.displayId}
                            </span>
                          </div>
                        </div>

                        {/* Type badge + Status badge — paired row on mobile, separate grid cols on desktop */}
                        <div className="flex items-center justify-between gap-2 md:contents">
                          <div className="md:col-span-2">
                            {item.type === 'dependant' ? (
                              <span className="badge badge-sm badge-secondary">{item.badge}</span>
                            ) : (
                              <span className="badge badge-sm badge-primary">Patient</span>
                            )}
                          </div>
                          <div className="md:col-span-2">
                            <PatientStatusBadge
                              status={item.status}
                              statusSenderName={item.statusSenderName}
                              statusUser={item.statusUser}
                              updatedAt={item.updatedAt}
                              tooltipAlign="left"
                            />
                          </div>
                        </div>

                        <div className="md:col-span-2">
                          <span className="text-xs text-base-content/60 md:text-sm">
                            {item.updatedAt}
                          </span>
                        </div>

                        <div className="md:col-span-1 md:flex md:justify-end">
                        <div className="md:col-span-1 md:flex md:flex-col md:items-end md:gap-2">
                        <button
                          className="btn btn-sm btn-primary w-full md:w-auto"
                          onClick={(e) => {
                            e.stopPropagation();
                            viewPatient(item);
                          }}
                        >
                          View
                        </button>
                        <div
                          className="flex justify-end w-full"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ClearItemButton item={item} onClear={handleClear} onCleared={onRefresh} />
                        </div>
                      </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {activeList === "waiting" && !loading && filtered.length > pageSize && (
                <div className="mt-6 mb-4 flex items-center justify-center gap-3">
                  <button
                    className="btn btn-ghost btn-xs"
                    aria-label="Previous"
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    <RiArrowLeftSLine />
                  </button>
                  <div className="flex items-center gap-2">
                    {Array.from({ length: totalPages }).map((_, i) => (
                      <button
                        key={i}
                        onClick={() => setPage(i)}
                        aria-label={`Go to page ${i + 1}`}
                        className={`w-3 h-3 rounded-full ${
                          i === page ? 'bg-success' : 'border border-base-300 bg-transparent'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    className="btn btn-ghost btn-xs"
                    aria-label="Next"
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  >
                    <RiArrowRightSLine />
                  </button>
                </div>
              )}
            </div>
          </section>
    </HmoLayout>
  );
};

export default IncomingHmo;
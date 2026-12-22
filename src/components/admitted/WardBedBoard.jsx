import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { getAllWards } from '@/services/api/wardAPI';
import { getAdmissions, getNursingStatistics } from '@/services/api/admissionApi';
import { admittedName, admittedPerson, getWardOccupancy } from '@/utils/wardBeds';
import { PacStatusBadge } from '@/components/common';
import {
  FaBaby,
  FaBed,
  FaCheckCircle,
  FaExchangeAlt,
  FaFileInvoiceDollar,
  FaHeartbeat,
  FaLungs,
  FaProcedures,
  FaSearch,
  FaSignOutAlt,
  FaSkull,
  FaSun,
  FaSync,
  FaUserMd,
} from 'react-icons/fa';

const unwrapList = (response, key) => {
  const data = response?.data?.data ?? response?.data ?? response;
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.[key]) ? data[key] : [];
};

const toDateInputValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseLocalDate = (value) => {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
};

const resolveDateRange = (preset, customStart, customEnd) => {
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const endExclusive = new Date(startOfToday);
  endExclusive.setDate(endExclusive.getDate() + 1);

  if (preset === 'custom') {
    const start = parseLocalDate(customStart);
    const end = parseLocalDate(customEnd);
    if (!start || !end || start > end) return null;
    end.setDate(end.getDate() + 1);
    return { start, end };
  }

  if (preset === 'today') return { start: startOfToday, end: endExclusive };
  if (preset === 'last-7-days') {
    const start = new Date(startOfToday);
    start.setDate(start.getDate() - 6);
    return { start, end: endExclusive };
  }
  if (preset === 'last-30-days') {
    const start = new Date(startOfToday);
    start.setDate(start.getDate() - 29);
    return { start, end: endExclusive };
  }
  if (preset === 'last-3-months') {
    return {
      start: new Date(today.getFullYear(), today.getMonth() - 2, 1),
      end: endExclusive,
    };
  }
  return {
    start: new Date(today.getFullYear(), today.getMonth(), 1),
    end: endExclusive,
  };
};

const REFRESH_MS = 60_000;

const WardBedBoard = ({ onSelectAdmission, userRole = 'nurse', floorWardIds = [] }) => {
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);
  const normalizedRole = userRole || (user?.role || '').toLowerCase().trim().replace(/_/g, '-');

  const [wards, setWards] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [statisticsData, setStatisticsData] = useState(null);
  const [statisticsLoading, setStatisticsLoading] = useState(false);
  const [statisticsError, setStatisticsError] = useState(false);
  const [datePreset, setDatePreset] = useState('this-month');
  const [customStart, setCustomStart] = useState(() => {
    const today = new Date();
    return toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1));
  });
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()));
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadedAt, setLoadedAt] = useState(null);
  const [selectedWardId, setSelectedWardId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const floorWardIdSet = useMemo(
    () => new Set(floorWardIds.map(String)),
    [floorWardIds]
  );
  const dateRange = useMemo(
    () => resolveDateRange(datePreset, customStart, customEnd),
    [datePreset, customStart, customEnd]
  );
  const loadData = useCallback(async ({ background = false } = {}) => {
    try {
      if (!background) setLoading(true);
      const [wardsRes, admissionsRes] = await Promise.all([
        getAllWards(),
        getAdmissions({ status: 'active' }, { background, skipErrorToast: true }),
      ]);
      setWards(
        unwrapList(wardsRes, 'wards').filter((ward) => floorWardIdSet.has(String(ward.id || ward._id)))
      );
      setAdmissions(
        unwrapList(admissionsRes, 'admissions').filter((admission) => admission.confirmedAt && !admission.dischargedAt)
      );
      setLoadedAt(new Date());
      setLoadFailed(false);
    } catch (err) {
      console.error('WardBedBoard: Failed to load bed data:', err);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [floorWardIdSet]);

  useEffect(() => {
    let active = true;
    setStatisticsError(false);

    if (!dateRange) {
      setStatisticsData(null);
      setStatisticsLoading(false);
      return () => {
        active = false;
      };
    }

    setStatisticsData(null);
    setStatisticsLoading(true);
    getNursingStatistics({
      startDate: dateRange.start.toISOString(),
      endDate: dateRange.end.toISOString(),
    })
      .then((response) => {
        const stats = response?.data?.data ?? response?.data ?? response;
        if (active) setStatisticsData(stats);
      })
      .catch((error) => {
        console.error('WardBedBoard: Failed to load overall nursing statistics:', error);
        if (active) setStatisticsError(true);
      })
      .finally(() => {
        if (active) setStatisticsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateRange]);

  useEffect(() => {
    loadData();
    const refresh = () => {
      if (!document.hidden) loadData({ background: true });
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadData]);

  useEffect(() => {
    setSelectedWardId('all');
  }, [floorWardIdSet]);

  const openPatientChart = (admission) => {
    if (onSelectAdmission) {
      onSelectAdmission(admission);
      return;
    }
    const patientId = admission.patientId || admission.patient?.id;
    if (!patientId) return;

    const chart = admission.dependantId ? `${patientId}/dependant/${admission.dependantId}` : patientId;
    const admissionId = encodeURIComponent(admission._id || admission.id || '');
    navigate(`/dashboard/${normalizedRole === 'doctor' ? 'doctor' : 'nurse'}/admitted/${chart}?admissionId=${admissionId}`, {
      state: { admission, dependantId: admission.dependantId, from: 'admitted' },
    });
  };

  const wardBeds = useMemo(
    () => new Map(wards.map((ward) => [ward.id, getWardOccupancy(ward, admissions)])),
    [wards, admissions]
  );
  const allBeds = [...wardBeds.values()];
  const totalCapacity = allBeds.reduce((sum, ward) => sum + ward.capacity, 0);
  const totalOccupied = allBeds.reduce((sum, ward) => sum + ward.occupied, 0);
  const totalDischargeReady = allBeds.reduce(
    (sum, ward) => sum + ward.slots.filter((slot) => slot.admission?.dischargeReady).length,
    0
  );

  const statisticValue = (key) =>
    statisticsLoading || statisticsError || !statisticsData ? '—' : statisticsData[key] ?? 0;
  const statistics = [
    { label: 'Admitted Patients', value: statisticValue('admitted'), detail: 'Admissions in selected period', icon: FaBed, color: 'text-primary' },
    { label: 'Discharged', value: statisticValue('discharged'), detail: 'Discharges in selected period', icon: FaSignOutAlt, color: 'text-success' },
    { label: 'Total Beds', value: statisticValue('totalBeds'), detail: 'Current hospital capacity', icon: FaBed, color: 'text-info' },
    { label: 'Vacant Beds', value: statisticValue('vacantBeds'), detail: 'Currently available hospital-wide', icon: FaCheckCircle, color: 'text-success' },
    { label: 'Total Babies', value: statisticValue('totalBabies'), detail: 'Recorded in selected period', icon: FaBaby, color: 'text-secondary' },
    { label: 'Surgeries', value: statisticValue('surgeries'), detail: 'Completed in selected period', icon: FaProcedures, color: 'text-primary' },
    { label: 'C-section', value: statisticValue('cSections'), detail: 'Completed in selected period', icon: FaProcedures, color: 'text-secondary' },
    { label: 'Spontaneous Vaginal', value: statisticValue('spontaneousVaginal'), detail: 'Completed in selected period', icon: FaHeartbeat, color: 'text-secondary' },
    { label: 'Oxygen Therapy', value: statisticValue('oxygen'), detail: statisticsError ? 'Statistics unavailable' : 'Sessions started in selected period', icon: FaLungs, color: 'text-info' },
    { label: 'Phototherapy', value: statisticValue('phototherapy'), detail: statisticsError ? 'Statistics unavailable' : 'Sessions started in selected period', icon: FaSun, color: 'text-warning' },
    { label: 'Incubator Care', value: statisticValue('incubator'), detail: statisticsError ? 'Statistics unavailable' : 'Sessions started in selected period', icon: FaBaby, color: 'text-secondary' },
    { label: 'Nebulization', value: statisticValue('nebulization'), detail: statisticsError ? 'Statistics unavailable' : 'Sessions started in selected period', icon: FaHeartbeat, color: 'text-info' },
    { label: 'Discharge Against Medical Advice', value: statisticValue('dischargeAgainstMedicalAdvice'), detail: 'Recorded in selected period', icon: FaSignOutAlt, color: 'text-warning' },
    { label: 'Referral After Verification', value: statisticValue('referrals'), detail: 'Referrals in selected period', icon: FaExchangeAlt, color: 'text-info' },
    { label: 'Awaiting Bill Settlement', value: statisticValue('awaitingBillSettlement'), detail: 'Current outstanding balances', icon: FaFileInvoiceDollar, color: 'text-warning' },
    { label: 'Deaths', value: statisticValue('deaths'), detail: 'Recorded in selected period', icon: FaSkull, color: 'text-error' },
  ];

  const filteredWards = useMemo(() => {
    if (selectedWardId === 'all') return wards;
    return wards.filter((w) => w.id === selectedWardId);
  }, [wards, selectedWardId]);

  if (loading) {
    return (
      <div className="card bg-base-100 border border-base-200 p-8 shadow-sm">
        <div className="flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-xs text-base-content/60 font-medium">Loading ward bed board...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <section className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div>
            <h3 className="font-bold text-lg text-base-content">Nursing Statistics</h3>
            <p className="text-xs text-base-content/60">
              Hospital-wide totals: admissions, discharges, procedures, and therapies use the selected period. Bed capacity and unpaid bills are current.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end gap-2">
            <label className="form-control w-full sm:w-48">
              <span className="label-text text-[11px] font-semibold text-base-content/60 mb-1">Reporting period</span>
              <select
                aria-label="Statistics reporting period"
                value={datePreset}
                onChange={(event) => setDatePreset(event.target.value)}
                className="select select-sm select-bordered w-full"
              >
                <option value="today">Today</option>
                <option value="last-7-days">Last 7 days</option>
                <option value="last-30-days">Last 30 days</option>
                <option value="this-month">This month</option>
                <option value="last-3-months">Last 3 months</option>
                <option value="custom">Custom range</option>
              </select>
            </label>
            {datePreset === 'custom' && (
              <>
                <label className="form-control w-full sm:w-40">
                  <span className="label-text text-[11px] font-semibold text-base-content/60 mb-1">From</span>
                  <input
                    aria-label="Statistics start date"
                    type="date"
                    value={customStart}
                    onChange={(event) => setCustomStart(event.target.value)}
                    className="input input-sm input-bordered w-full"
                  />
                </label>
                <label className="form-control w-full sm:w-40">
                  <span className="label-text text-[11px] font-semibold text-base-content/60 mb-1">To</span>
                  <input
                    aria-label="Statistics end date"
                    type="date"
                    value={customEnd}
                    onChange={(event) => setCustomEnd(event.target.value)}
                    className="input input-sm input-bordered w-full"
                  />
                </label>
              </>
            )}
          </div>
        </div>
        {!dateRange && (
          <p role="alert" className="text-xs text-error">
            Choose a valid custom date range. The start date must be on or before the end date.
          </p>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3">
          {statistics.map(({ label, value, detail, icon: Icon, color }) => (
            <div key={label} className="bg-base-100 rounded-xl border border-base-200 p-3 sm:p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-semibold text-base-content/65 leading-snug">{label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${color}`} />
              </div>
              <p className="mt-2 text-xl sm:text-2xl font-extrabold text-base-content">{value}</p>
              <p className="mt-1 text-[10px] sm:text-[11px] text-base-content/50">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Top Stats & Legend */}
      <div className="bg-base-100 rounded-2xl p-4 sm:p-5 border border-base-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-lg text-base-content flex items-center gap-2">
            <FaBed className="text-primary w-5 h-5" />
            Ward Bed Floor Map
          </h3>
          <p className="text-xs text-base-content/70 mt-0.5">
            Beds on the floor you chose.{loadedAt ? ` Updated ${loadedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, checked every minute.` : ''}
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-2 sm:gap-4 flex-wrap text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-success/80 border border-success" />
            <span className="text-base-content/80">Available</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-error/80 border border-error" />
            <span className="text-base-content/80">Occupied ({totalOccupied})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-info/80 border border-info" />
            <span className="text-base-content/80">Discharge Ready ({totalDischargeReady})</span>
          </div>
          <button 
            onClick={() => loadData()} 
            className="btn btn-ghost btn-circle btn-xs text-base-content/70"
            title="Refresh bed occupancy"
          >
            <FaSync className="w-3 h-3" />
          </button>
        </div>
      </div>

      {loadFailed && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error bg-base-100 p-4 text-sm">
          <span>
            {loadedAt
              ? 'The beds could not be updated, so what you see may be old.'
              : 'The beds could not be loaded. Do not take any bed as free until they load.'}
          </span>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => loadData()}>Try again</button>
        </div>
      )}

      {/* Ward Filter Pills & Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            onClick={() => setSelectedWardId('all')}
            className={`btn btn-sm rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              selectedWardId === 'all'
                ? 'bg-primary text-primary-content shadow-xs'
                : 'btn-ghost text-base-content/70 hover:text-base-content'
            }`}
          >
            All Wards ({totalOccupied}/{totalCapacity})
          </button>
          {wards.map((ward) => {
            const beds = wardBeds.get(ward.id);
            return (
              <button
                key={ward.id}
                onClick={() => setSelectedWardId(ward.id)}
                className={`btn btn-sm rounded-lg text-xs font-semibold whitespace-nowrap capitalize transition-all ${
                  selectedWardId === ward.id
                    ? 'bg-primary text-primary-content shadow-xs'
                    : 'btn-ghost text-base-content/70 hover:text-base-content'
                }`}
              >
                {ward.name} ({beds.occupied}/{beds.capacity})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-base-content/40" />
          <input
            type="text"
            placeholder="Search patient or bed..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input input-sm input-bordered w-full pl-8 text-xs bg-base-100"
          />
        </div>
      </div>

      {/* Ward Cards & Bed Grids */}
      <div className="space-y-6">
        {filteredWards.map((ward) => {
          const { capacity, slots: bedSlots, problems, occupied: occupiedCount, available } = wardBeds.get(ward.id);
          const pct = capacity ? Math.round((occupiedCount / capacity) * 100) : 0;

          // Filter by search query if present
          const displayedSlots = bedSlots.filter((slot) => {
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase().trim();
            if (slot.bedNumber.toLowerCase().includes(q)) return true;
            if (slot.admission) {
              const name = admittedName(slot.admission).toLowerCase();
              const hospId = (admittedPerson(slot.admission)?.hospitalId || '').toLowerCase();
              return name.includes(q) || hospId.includes(q);
            }
            return false;
          });

          return (
            <div key={ward.id} className="bg-base-100 rounded-2xl border border-base-200 shadow-sm p-4 sm:p-5 space-y-4">
              {/* Ward Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-base-200 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                    <FaBed className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-base text-base-content capitalize flex items-center gap-2">
                      {ward.name}
                      {ward.floorLocation && (
                        <span className="text-xs font-normal text-base-content/60">
                          • {ward.floorLocation}
                        </span>
                      )}
                    </h4>
                    <span className="text-xs text-base-content/70">
                      Capacity: {capacity} Beds • {occupiedCount} Occupied • {available} Available
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 sm:w-48">
                  <progress 
                    className={`progress w-full ${pct >= 85 ? 'progress-error' : pct >= 60 ? 'progress-warning' : 'progress-primary'}`} 
                    value={pct} 
                    max="100" 
                  />
                  <span className="text-xs font-semibold text-base-content/70 shrink-0">{pct}%</span>
                </div>
              </div>

              {capacity === 0 && (
                <p className="text-sm text-base-content/70">The number of beds is not set for this ward. An admin can set it under Wards.</p>
              )}
              {problems.length > 0 && (
                <div role="status" className="rounded-xl border border-warning px-4 py-3 text-sm">
                  <p className="font-semibold">Needs correcting</p>
                  {problems.map(({ admission, reason }) => (
                    <button
                      key={admission._id || admission.id}
                      type="button"
                      className="block text-left hover:underline"
                      onClick={() => openPatientChart(admission)}
                    >
                      {admittedName(admission)}: {reason}
                    </button>
                  ))}
                </div>
              )}

              {/* Grid of Beds */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                {displayedSlots.map((slot) => {
                  const isOccupied = Boolean(slot.admission);
                  const adm = slot.admission;
                  const patient = admittedPerson(adm);
                  const fullName = admittedName(adm);
                  const daysAdmitted = adm?.admittedAt
                    ? Math.max(1, Math.ceil((new Date() - new Date(adm.admittedAt)) / (1000 * 60 * 60 * 24)))
                    : 1;

                  return (
                    <div
                      key={slot.bedNumber}
                      onClick={() => isOccupied && openPatientChart(adm)}
                      className={`relative p-3 rounded-xl border transition-all flex flex-col justify-between min-h-[135px] ${
                        isOccupied
                          ? adm?.dischargeReady
                            ? 'bg-info/5 border-info/40 hover:border-info hover:shadow-md cursor-pointer'
                            : 'bg-error/5 border-error/30 hover:border-error hover:shadow-md cursor-pointer'
                          : 'bg-base-200/30 border-dashed border-base-300 hover:border-success/50 hover:bg-success/5'
                      }`}
                    >
                      {/* Bed Top Bar */}
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="font-bold text-xs text-base-content flex items-center gap-1.5">
                          <FaBed className={`w-3.5 h-3.5 ${isOccupied ? (adm?.dischargeReady ? 'text-info' : 'text-error') : 'text-success/70'}`} />
                          {slot.bedNumber}
                        </span>
                        {isOccupied ? (
                          adm?.dischargeReady ? (
                            <span className="badge badge-info badge-xs text-[10px] text-white">Discharge Ready</span>
                          ) : (
                            <span className="badge badge-error badge-xs text-white">Occupied</span>
                          )
                        ) : (
                          <span className="badge badge-success badge-xs text-white">Available</span>
                        )}
                      </div>

                      {/* Bed Body */}
                      {isOccupied ? (
                        <div className="space-y-1.5 flex-1">
                          <div className="font-semibold text-xs text-base-content line-clamp-1" title={fullName}>
                            {fullName}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-base-content/70">
                            <span>{patient?.hospitalId || 'ID: —'}</span>
                            <span>• Day {daysAdmitted}</span>
                          </div>
                          {adm?.doctorId && (
                            <div className="flex items-center gap-1 text-[10px] text-base-content/60 truncate">
                              <FaUserMd className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate capitalize">{adm.doctorName || 'Attending Doctor'}</span>
                            </div>
                          )}
                          {adm?.pacCode && (
                            <div className="mt-1">
                              <PacStatusBadge admission={adm} />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-center py-2 text-base-content/40">
                          <FaCheckCircle className="w-5 h-5 text-success/40 mb-1" />
                          <span className="text-[11px]">Ready for patient</span>
                        </div>
                      )}

                      {/* Bed Footer Action */}
                      {isOccupied && (
                        <div className="pt-2 border-t border-base-200/50 mt-2 flex items-center justify-between text-[11px] text-primary font-medium">
                          <span>View Chart</span>
                          <span>→</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default WardBedBoard;


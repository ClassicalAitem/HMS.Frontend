import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { getAllWards } from '@/services/api/wardAPI';
import { getAdmissions } from '@/services/api/admissionApi';
import { PacStatusBadge } from '@/components/common';
import { getAllSurgeries } from '@/services/api/surgeryAPI';
import { getAllBillings, getAllReceipts } from '@/services/api/billingAPI';
import { getTimedServiceStatistics } from '@/services/api/timedServiceAPI';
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

const admissionWardId = (admission) => {
  const ward = admission?.ward;
  return String(
    admission?.wardId ||
    (ward && typeof ward === 'object' ? ward.id || ward._id : ward) ||
    ''
  );
};

const normalizedStatuses = (value) =>
  (Array.isArray(value) ? value : [value])
    .filter(Boolean)
    .map((status) => String(status).toLowerCase().replace(/[\s-]+/g, '_'));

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

const isDateInRange = (value, range) => {
  if (!value || !range) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date >= range.start && date < range.end;
};

const hasOutstandingBalance = (admission, bills, receipts) => {
  const admissionId = String(admission?._id || admission?.id || '');
  const matchedBills = bills.filter((bill) => {
    if (admission.billId && String(bill.id || bill._id) === String(admission.billId)) return true;
    return Array.isArray(bill.itemDetails) &&
      bill.itemDetails.some((item) => String(item.admissionId || '') === admissionId);
  });

  return matchedBills.some((bill) => {
    if (bill.isCleared) return false;
    const billId = String(bill.id || bill._id || '');
    const paid = receipts
      .filter((receipt) => String(receipt.billingId || '') === billId)
      .reduce((sum, receipt) => sum + (Number(receipt.amountPaid) || 0), 0);
    const total = Number(bill.totalAmount) || 0;
    return total > paid;
  });
};

const WardBedBoard = ({ onSelectAdmission, userRole = 'nurse', floorWardIds = [] }) => {
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);
  const normalizedRole = userRole || (user?.role || '').toLowerCase().trim().replace(/_/g, '-');

  const [wards, setWards] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [wardAdmissions, setWardAdmissions] = useState([]);
  const [surgeries, setSurgeries] = useState(null);
  const [billings, setBillings] = useState(null);
  const [receipts, setReceipts] = useState(null);
  const [therapyStats, setTherapyStats] = useState(null);
  const [therapyStatsLoading, setTherapyStatsLoading] = useState(false);
  const [therapyStatsError, setTherapyStatsError] = useState(false);
  const [datePreset, setDatePreset] = useState('this-month');
  const [customStart, setCustomStart] = useState(() => {
    const today = new Date();
    return toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1));
  });
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()));
  const [loading, setLoading] = useState(true);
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
  const wardAdmissionIds = useMemo(
    () => wardAdmissions.map((admission) => String(admission._id || admission.id || '')).filter(Boolean),
    [wardAdmissions]
  );

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [wardsRes, admissionsRes, surgeriesRes, billingsRes, receiptsRes] = await Promise.allSettled([
        getAllWards(),
        getAdmissions(),
        getAllSurgeries(),
        getAllBillings({ skipErrorToast: true }),
        getAllReceipts({ skipErrorToast: true }),
      ]);

      [wardsRes, admissionsRes, surgeriesRes, billingsRes, receiptsRes].forEach((result) => {
        if (result.status === 'rejected') {
          console.error('WardBedBoard: Failed to load statistics data:', result.reason);
        }
      });

      const wardsList = wardsRes.status === 'fulfilled' ? unwrapList(wardsRes.value, 'wards') : [];
      const admList = admissionsRes.status === 'fulfilled'
        ? unwrapList(admissionsRes.value, 'admissions')
        : [];
      const scopedAdmissions = admList.filter((admission) =>
        floorWardIdSet.has(admissionWardId(admission))
      );
      const scopedWardList = (Array.isArray(wardsList) ? wardsList : []).filter((ward) =>
        floorWardIdSet.has(String(ward.id || ward._id))
      );
      const allSurgeries = surgeriesRes.status === 'fulfilled'
        ? unwrapList(surgeriesRes.value, 'surgeries')
        : null;
      const allBillings = billingsRes.status === 'fulfilled'
        ? unwrapList(billingsRes.value, 'billings')
        : null;
      const allReceipts = receiptsRes.status === 'fulfilled'
        ? unwrapList(receiptsRes.value, 'receipts')
        : null;

      setWards(scopedWardList);
      setWardAdmissions(scopedAdmissions);
      setSurgeries(allSurgeries);
      setBillings(allBillings);
      setReceipts(allReceipts);
      // Filter for active (not discharged) admissions with a confirmed bed
      const activeConfirmed = scopedAdmissions.filter(
        (a) =>
          !['discharged', 'cancelled'].includes(String(a.status || '').toLowerCase()) &&
          !a.dischargedAt &&
          (a.confirmedAt || a.bedNumber)
      );
      setAdmissions(activeConfirmed);
    } catch (err) {
      console.error('WardBedBoard: Failed to load bed data:', err);
    } finally {
      setLoading(false);
    }
  }, [floorWardIdSet]);

  useEffect(() => {
    let active = true;
    setTherapyStatsError(false);

    if (!dateRange) {
      setTherapyStats(null);
      setTherapyStatsLoading(false);
      return () => {
        active = false;
      };
    }

    if (wardAdmissionIds.length === 0) {
      setTherapyStats({ oxygen: 0, phototherapy: 0, incubator: 0, nebulization: 0 });
      setTherapyStatsLoading(false);
      return () => {
        active = false;
      };
    }

    setTherapyStats(null);
    setTherapyStatsLoading(true);
    getTimedServiceStatistics({
      admissionIds: wardAdmissionIds,
      startDate: dateRange.start.toISOString(),
      endDate: dateRange.end.toISOString(),
    })
      .then((stats) => {
        if (active) setTherapyStats(stats);
      })
      .catch((error) => {
        console.error('WardBedBoard: Failed to load filtered therapy statistics:', error);
        if (active) setTherapyStatsError(true);
      })
      .finally(() => {
        if (active) setTherapyStatsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateRange, wardAdmissionIds]);

  useEffect(() => {
    loadData();
    const handleRefresh = () => loadData();
    window.addEventListener('fast-refresh-table', handleRefresh);
    return () => window.removeEventListener('fast-refresh-table', handleRefresh);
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

    if (normalizedRole === 'doctor') {
      navigate(`/dashboard/doctor/admitted/${patientId}`);
    } else {
      navigate(`/dashboard/nurse/admitted/${patientId}`);
    }
  };

  // Map active admissions by ward and bed number
  const wardBedMap = useMemo(() => {
    const map = {};
    admissions.forEach((adm) => {
      const wId = adm.wardId || (adm.ward?.id ?? 'unassigned');
      if (!map[wId]) map[wId] = {};
      const rawBed = String(adm.bedNumber || '').trim();
      const normBed = rawBed.toLowerCase().replace(/^bed\s*/i, '');
      map[wId][normBed] = adm;
      if (rawBed) map[wId][rawBed] = adm;
    });
    return map;
  }, [admissions]);

  // Overall Occupancy Stats
  const totalCapacity = useMemo(() => {
    return wards.reduce((sum, w) => sum + (Number(w.occupancy) || 0), 0);
  }, [wards]);

  const totalOccupied = admissions.length;
  const vacantBeds = Math.max(0, totalCapacity - totalOccupied);
  const totalDischargeReady = useMemo(() => {
    return admissions.filter((a) => a.dischargeReady).length;
  }, [admissions]);

  const statistics = useMemo(() => {
    const periodAdmissions = dateRange
      ? wardAdmissions.filter((admission) =>
          isDateInRange(admission.confirmedAt || admission.admittedAt || admission.createdAt, dateRange)
        )
      : [];
    const periodDischarges = dateRange
      ? wardAdmissions.filter((admission) =>
          (String(admission.status || '').toLowerCase() === 'discharged' || admission.dischargedAt) &&
          isDateInRange(admission.dischargedAt, dateRange)
        )
      : [];
    const periodSurgeries = dateRange
      ? surgeries?.filter((surgery) =>
          String(surgery.status || '').toLowerCase() === 'completed' &&
          isDateInRange(surgery.updatedAt || surgery.scheduledDate || surgery.createdAt, dateRange)
        ) ?? null
      : null;
    const wardAdmissionIdSet = new Set(
      wardAdmissions.map((admission) => String(admission._id || admission.id || ''))
    );
    const linkedSurgeryIds = new Set(
      wardAdmissions.map((admission) => String(admission.surgeryId || '')).filter(Boolean)
    );
    const wardSurgeries = surgeries?.filter((surgery) =>
      wardAdmissionIdSet.has(String(surgery.admissionId || '')) ||
      linkedSurgeryIds.has(String(surgery._id || surgery.id || ''))
    ) ?? null;
    const completedSurgeries = periodSurgeries?.filter((surgery) =>
      wardSurgeries?.some((wardSurgery) =>
        String(wardSurgery._id || wardSurgery.id || '') === String(surgery._id || surgery.id || '')
      )
    ) ?? null;
    const deliverySurgeries = completedSurgeries?.filter((surgery) => {
      const procedure = `${surgery.procedureName || ''} ${surgery.procedure || ''}`.toLowerCase();
      return (Array.isArray(surgery.babyAssessment) && surgery.babyAssessment.length > 0) ||
        /delivery|birth|caesarean|cesarean|c[\s-]?section|\blscs\b|spontaneous vaginal|\bsvd\b/.test(procedure);
    }) ?? null;

    return [
      { label: 'Admitted Patients', value: dateRange ? periodAdmissions.length : '—', detail: 'Admissions in selected period', icon: FaBed, color: 'text-primary' },
      { label: 'Discharged', value: dateRange ? periodDischarges.length : '—', detail: 'Discharges in selected period', icon: FaSignOutAlt, color: 'text-success' },
      { label: 'Total Beds', value: totalCapacity, detail: 'Current ward capacity', icon: FaBed, color: 'text-info' },
      { label: 'Vacant Beds', value: vacantBeds, detail: 'Currently available', icon: FaCheckCircle, color: 'text-success' },
      {
        label: 'Total Babies',
        value: deliverySurgeries
          ? deliverySurgeries.reduce((sum, surgery) => sum + (Array.isArray(surgery.babyAssessment) ? surgery.babyAssessment.length : 0), 0)
          : '—',
        detail: 'Recorded in selected period',
        icon: FaBaby,
        color: 'text-secondary',
      },
      { label: 'Surgeries', value: completedSurgeries?.length ?? '—', detail: 'Completed in selected period', icon: FaProcedures, color: 'text-primary' },
      {
        label: 'C-section',
        value: deliverySurgeries?.filter((surgery) =>
          /caesarean|cesarean|c[\s-]?section|\blscs\b/.test(`${surgery.procedureName || ''} ${surgery.procedure || ''}`.toLowerCase())
        ).length ?? '—',
        detail: 'Completed in selected period',
        icon: FaProcedures,
        color: 'text-secondary',
      },
      {
        label: 'Spontaneous Vaginal',
        value: deliverySurgeries?.filter((surgery) =>
          /spontaneous vaginal|normal vaginal|\bsvd\b/.test(`${surgery.procedureName || ''} ${surgery.procedure || ''}`.toLowerCase())
        ).length ?? '—',
        detail: 'Completed in selected period',
        icon: FaHeartbeat,
        color: 'text-secondary',
      },
      {
        label: 'Oxygen Therapy',
        value: therapyStatsLoading ? '—' : therapyStats?.oxygen ?? '—',
        detail: therapyStatsError ? 'Therapy data unavailable' : 'Sessions started in selected period',
        icon: FaLungs,
        color: 'text-info',
      },
      {
        label: 'Phototherapy',
        value: therapyStatsLoading ? '—' : therapyStats?.phototherapy ?? '—',
        detail: therapyStatsError ? 'Therapy data unavailable' : 'Sessions started in selected period',
        icon: FaSun,
        color: 'text-warning',
      },
      {
        label: 'Incubator Care',
        value: therapyStatsLoading ? '—' : therapyStats?.incubator ?? '—',
        detail: therapyStatsError ? 'Therapy data unavailable' : 'Sessions started in selected period',
        icon: FaBaby,
        color: 'text-secondary',
      },
      {
        label: 'Nebulization',
        value: therapyStatsLoading ? '—' : therapyStats?.nebulization ?? '—',
        detail: therapyStatsError ? 'Therapy data unavailable' : 'Sessions started in selected period',
        icon: FaHeartbeat,
        color: 'text-info',
      },
      {
        label: 'Discharge Against Medical Advice',
        value: periodDischarges.filter((admission) =>
          /\bagainst medical advice\b|\bama\b/i.test(admission.dischargeNotes || '')
        ).length,
        detail: 'Recorded in selected period',
        icon: FaSignOutAlt,
        color: 'text-warning',
      },
      {
        label: 'Referral After Verification',
        value: dateRange ? wardAdmissions.filter((admission) => {
          const statuses = [
            ...normalizedStatuses(admission.status),
            ...normalizedStatuses(admission.patient?.status),
            ...normalizedStatuses(admission.dependant?.status),
          ];
          return (
            (statuses.includes('referred') || /\breferr(?:al|ed|ing)\b/i.test(admission.dischargeNotes || '')) &&
            isDateInRange(admission.dischargedAt || admission.updatedAt || admission.createdAt, dateRange)
          );
        }).length : '—',
        detail: 'Referrals in selected period',
        icon: FaExchangeAlt,
        color: 'text-info',
      },
      {
        label: 'Awaiting Bill Settlement',
        value: billings && receipts
          ? admissions.filter((admission) => hasOutstandingBalance(admission, billings, receipts)).length
          : '—',
        detail: 'Current outstanding balances',
        icon: FaFileInvoiceDollar,
        color: 'text-warning',
      },
      {
        label: 'Deaths',
        value: dateRange ? wardAdmissions.filter((admission) => {
          const statuses = [
            ...normalizedStatuses(admission.status),
            ...normalizedStatuses(admission.patient?.status),
            ...normalizedStatuses(admission.dependant?.status),
          ];
          return (
            (statuses.includes('deceased') || /\bdeceased\b|\bdeath\b|\bdied\b/i.test(admission.dischargeNotes || '')) &&
            isDateInRange(admission.dischargedAt || admission.updatedAt || admission.createdAt, dateRange)
          );
        }).length : '—',
        detail: 'Recorded in selected period',
        icon: FaSkull,
        color: 'text-error',
      },
    ];
  }, [
    admissions,
    billings,
    dateRange,
    receipts,
    totalCapacity,
    therapyStatsError,
    therapyStatsLoading,
    vacantBeds,
    therapyStats,
    wardAdmissions,
    surgeries,
  ]);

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
              Admissions, discharges, procedures, and therapies use the selected period. Bed capacity and unpaid bills are current.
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
            <span className="badge badge-primary badge-sm">Live Status</span>
          </h3>
          <p className="text-xs text-base-content/70 mt-0.5">
            Real-time visual map of all hospital beds, occupancy levels, and discharge clearances.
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
            onClick={loadData} 
            className="btn btn-ghost btn-circle btn-xs text-base-content/70"
            title="Refresh bed occupancy"
          >
            <FaSync className="w-3 h-3" />
          </button>
        </div>
      </div>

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
            const wardAdmissions = admissions.filter((a) => (a.wardId || a.ward?.id) === ward.id);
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
                {ward.name} ({wardAdmissions.length}/{ward.occupancy || '—'})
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
          const capacity = Number(ward.occupancy) || 10;
          const wardAdms = wardBedMap[ward.id] || {};
          const occupiedCount = Object.keys(wardAdms).length;
          const pct = Math.min(100, Math.round((occupiedCount / Math.max(1, capacity)) * 100));

          // Generate bed slots from 1 to capacity
          const bedSlots = Array.from({ length: capacity }, (_, i) => {
            const bedNumStr = String(i + 1);
            const admission = wardAdms[bedNumStr] || wardAdms[`bed ${bedNumStr}`] || wardAdms[`Bed ${bedNumStr}`] || null;
            return {
              bedNumber: `Bed ${bedNumStr}`,
              rawIndex: i + 1,
              admission,
            };
          });

          // Filter by search query if present
          const displayedSlots = bedSlots.filter((slot) => {
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase().trim();
            if (slot.bedNumber.toLowerCase().includes(q)) return true;
            if (slot.admission) {
              const name = `${slot.admission.patient?.firstName || ''} ${slot.admission.patient?.lastName || ''}`.toLowerCase();
              const hospId = (slot.admission.patient?.hospitalId || '').toLowerCase();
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
                      Capacity: {capacity} Beds • {occupiedCount} Occupied • {Math.max(0, capacity - occupiedCount)} Available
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

              {/* Grid of Beds */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                {displayedSlots.map((slot) => {
                  const isOccupied = Boolean(slot.admission);
                  const adm = slot.admission;
                  const patient = adm?.patient;
                  const fullName = patient ? `${patient.firstName || ''} ${patient.lastName || ''}`.trim() : 'Patient Admitted';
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
                              <span className="truncate">{adm.doctorName || 'Attending Doctor'}</span>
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


import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { HmoLayout } from '@/layouts/hmo';
import { getAllBillings } from '@/services/api/billingAPI';
import { saveHmoReview } from '@/services/hmoReview';
import { getPatientById } from '@/services/api/patientsAPI';
import { getDependantById } from '@/services/api/dependantAPI';
import { formatNigeriaDate, formatNigeriaTime } from '@/utils/formatDateTimeUtils';
import { patientOwesOn, toHistoryRows, withClaimed, withDecision } from '@/utils/hmoClaim';
import KolakLoader from '@/components/common/KolakLoader';
import { ApprovedBy, ClaimedBy } from '@/components/common/HmoSteps';
import toast from 'react-hot-toast';
import { FaPen } from 'react-icons/fa';
import EditHmoDecisionModal from '@/components/modals/EditHmoDecisionModal';

const PatientHmoHistoryFull = () => {
  const { patientId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const dependantId = location?.state?.dependantId || null;
  const dependantSnapshot = location?.state?.dependantSnapshot || null;
  const isViewingDependant = !!dependantId;

  const [loading, setLoading] = useState(true);
  const [rawBillings, setRawBillings] = useState([]);
  const rows = useMemo(() => toHistoryRows(rawBillings), [rawBillings]);
  const [updatingId, setUpdatingId] = useState(null);
  const [editingRow, setEditingRow] = useState(null);
  const [patient, setPatient] = useState(null);
  const [subject, setSubject] = useState(dependantSnapshot || null);
  const [statusFilter, setStatusFilter] = useState('all'); // all | approved | partial | rejected

  useEffect(() => {
    let mounted = true;
    const loadAllData = async () => {
      if (!patientId) {
        if (mounted) setLoading(false);
        return;
      }
      try {
        setLoading(true);

        const fetchPromises = [
          getPatientById(patientId),
          getAllBillings({ patientId }),
        ];

        if (isViewingDependant && dependantId) {
          fetchPromises.push(getDependantById(dependantId));
        }

        const results = await Promise.allSettled(fetchPromises);
        const patientRes = results[0];
        const billingsRes = results[1];
        const dependantRes = isViewingDependant ? results[2] : null;

        if (patientRes.status === 'fulfilled') {
          const pData = patientRes.value?.data ?? patientRes.value;
          if (mounted) setPatient(pData);
        }

        if (dependantRes && dependantRes.status === 'fulfilled') {
          const dData = dependantRes.value?.data?.data?.dependant || dependantRes.value?.data?.dependant || dependantSnapshot;
          if (mounted && dData) setSubject(dData);
        } else if (isViewingDependant && dependantSnapshot && mounted) {
          setSubject(dependantSnapshot);
        }

        const raw = billingsRes.status === 'fulfilled'
          ? (billingsRes.value?.data?.data ?? billingsRes.value?.data ?? [])
          : [];
        const list = Array.isArray(raw) ? raw : [];

        const scoped = list.filter((bill) =>
          isViewingDependant ? bill.dependantId === dependantId : !bill.dependantId,
        );

        if (mounted) setRawBillings(scoped);
      } catch (err) {
        console.error('PatientHmoHistoryFull: failed to load', err);
        if (mounted) setRawBillings([]);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadAllData();
    return () => { mounted = false; };
  }, [patientId, isViewingDependant, dependantId, dependantSnapshot]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'all') return rows;
    return rows.filter((r) => r.status === statusFilter);
  }, [rows, statusFilter]);

  const safeFormat = (dateVal) => {
    try {
      if (!dateVal) return '—';
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return '—';
      return `${formatNigeriaDate(dateVal)} · ${formatNigeriaTime(dateVal)}`;
    } catch {
      return '—';
    }
  };

  const statusBadgeClass = (status) => {
    if (status === 'approved') return 'badge-success text-white';
    if (status === 'partial') return 'badge-warning';
    if (status === 'rejected') return 'badge-error text-white';
    if (status === 'pending') return 'bg-warning/20 text-base-content border-warning/50 font-medium';
    return 'badge-neutral';
  };

  const groupedBills = useMemo(() => {
    const groupsMap = new Map();
    filteredRows.forEach((row) => {
      if (!groupsMap.has(row.billId)) {
        const billObj = rawBillings.find((b) => b.id === row.billId);
        groupsMap.set(row.billId, {
          billId: row.billId,
          billDate: billObj?.createdAt || row.review.at || null,
          rows: [],
        });
      }
      groupsMap.get(row.billId).rows.push(row);
    });
    return Array.from(groupsMap.values()).sort(
      (a, b) => new Date(b.billDate || 0).getTime() - new Date(a.billDate || 0).getTime()
    );
  }, [filteredRows, rawBillings]);

  // The server adds who did it and when, so show what it saved
  const saveBill = async (billId, data) => {
    const saved = (await saveHmoReview(billId, data))?.data;
    setRawBillings((prev) => prev.map((bill) => (bill.id === billId ? { ...bill, ...data, ...saved } : bill)));
  };

  const handleClaimBill = async (billId) => {
    const bill = rawBillings.find((b) => b.id === billId);
    if (updatingId || !bill?.itemDetails?.length) return;
    const targetClaimed = !bill.itemDetails.every((item) => item.isClaimed);

    setUpdatingId(`bill-${billId}`);
    try {
      await saveBill(billId, { itemDetails: withClaimed(bill.itemDetails, targetClaimed) });
      toast.success(`Bill #${billId.slice(-8)} marked as ${targetClaimed ? 'claimed' : 'unclaimed'}`);
    } catch (err) {
      console.error('Failed to update bill claim statuses', err);
      toast.error('Failed to update claim status');
    } finally {
      setUpdatingId(null);
    }
  };

  const toggleClaimed = async (row) => {
    const bill = rawBillings.find((b) => b.id === row.billId);
    if (updatingId || !bill) return;

    setUpdatingId(row.key);
    try {
      await saveBill(bill.id, { itemDetails: withClaimed(bill.itemDetails, !row.isClaimed, row.itemIdx) });
      toast.success(row.isClaimed ? "Item marked as unclaimed" : "Item marked as claimed");
    } catch (err) {
      console.error("Failed to update claim status", err);
      toast.error("Failed to update claim status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleEditSave = async (status, hmoCovered) => {
    const bill = editingRow && rawBillings.find((b) => b.id === editingRow.billId);
    if (!bill) return;

    const itemDetails = withDecision(bill.itemDetails, editingRow.itemIdx, status, hmoCovered);
    setUpdatingId(editingRow.key);
    try {
      await saveBill(bill.id, {
        itemDetails,
        outstandingBill: patientOwesOn(itemDetails),
        hmoReviewedAt: new Date().toISOString(),
      });
      toast.success("Decision updated");
      setEditingRow(null);
    } catch (err) {
      console.error("Failed to update decision", err);
      toast.error("Failed to update decision");
    } finally {
      setUpdatingId(null);
    }
  };

  const subjectName = isViewingDependant
    ? subject?.fullName ||
      `${subject?.firstName || ''} ${subject?.lastName || ''}`.trim() ||
      dependantSnapshot?.fullName ||
      'Dependant'
    : patient?.fullName || `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || 'Patient';

  return (
    <HmoLayout>
      {loading && <KolakLoader fullscreen />}

      <div className="space-y-6 min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-base-content sm:text-2xl">HMO Approval History</h1>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <p className="text-sm text-base-content/70 truncate">{subjectName}</p>
              {isViewingDependant && (
                <span className="badge badge-secondary badge-sm">
                  {subject?.relationshipType || dependantSnapshot?.relationshipType || 'Dependant'}
                </span>
              )}
            </div>
            <p className="text-xs text-base-content/50">{patient?.hospitalId || patientId}</p>
          </div>
          <button className="btn btn-sm btn-outline self-start" onClick={() => navigate(-1)}>
            ← Back
          </button>
        </div>

        {/* Filter tabs */}
        <div className="flex gap-2 flex-wrap">
          {['all', 'approved', 'pending', 'rejected'].map((s) => (
            <button
              key={s}
              className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setStatusFilter(s)}
            >
              {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <KolakLoader />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="card bg-base-100 border border-base-200">
            <div className="card-body py-12 text-center text-base-content/50">
              No HMO history found{statusFilter !== 'all' ? ` for "${statusFilter}"` : ''}.
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedBills.map((group) => {
              const billAllClaimed = group.rows.length > 0 && group.rows.every((r) => r.isClaimed);
              const isUpdatingThisBill = updatingId === `bill-${group.billId}`;
              return (
                <div key={group.billId} className="card bg-base-100 border border-base-200">
                  <div className="card-body p-0">
                    <div className="px-5 py-3 bg-base-200/40 border-b border-base-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-base-content">
                          Bill #{group.billId?.slice(-8)}
                        </p>
                        <span className="badge badge-info badge-sm">{group.rows.length}</span>
                        <span className="text-xs text-base-content/50">
                          {safeFormat(group.billDate)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`btn btn-xs ${billAllClaimed ? 'btn-outline btn-primary' : 'btn-primary'} gap-1 font-medium`}
                        onClick={() => handleClaimBill(group.billId)}
                        disabled={!!updatingId}
                      >
                        {isUpdatingThisBill ? (
                          <span className="loading loading-spinner loading-xs" />
                        ) : billAllClaimed ? (
                          '↺ Unclaim All'
                        ) : (
                          '✓ Claim All'
                        )}
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="table table-sm w-full">
                        <thead>
                          <tr className="border-b border-base-200">
                            <th>Item</th>
                            <th>Decision</th>
                            <th>Approved by</th>
                            <th className="text-center w-28">
                              <div className="flex items-center justify-center gap-1.5">
                                <input
                                  type="checkbox"
                                  className="checkbox checkbox-xs checkbox-primary"
                                  checked={billAllClaimed}
                                  onChange={() => handleClaimBill(group.billId)}
                                  disabled={!!updatingId}
                                  title={billAllClaimed ? 'Unclaim all in this bill' : 'Claim all in this bill'}
                                />
                                <span>Claimed</span>
                              </div>
                            </th>
                            <th>Claimed by</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.rows.map((row) => (
                            <tr key={row.key} className="border-b border-base-200 last:border-0">
                              <td>
                                <p className="text-sm">{row.description}</p>
                                {row.regimenSummary && (
                                  <p className="text-xs text-base-content/60">{row.regimenSummary}</p>
                                )}
                                <p className="text-xs text-base-content/50">{row.code}</p>
                              </td>
                              <td>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`badge badge-sm font-semibold uppercase ${statusBadgeClass(row.status)}`}
                                  >
                                    {row.status}
                                  </span>
                                  <button
                                    className="btn btn-ghost btn-xs btn-circle text-base-content/50 hover:text-base-content"
                                    onClick={() => setEditingRow(row)}
                                    title="Edit Decision"
                                  >
                                    <FaPen className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>
                              <td><ApprovedBy item={row.item} bill={row.bill} /></td>
                              <td className="text-center">
                                <input
                                  type="checkbox"
                                  className="checkbox checkbox-xs checkbox-primary"
                                  checked={row.isClaimed}
                                  onChange={() => toggleClaimed(row)}
                                  disabled={updatingId === row.key || !!updatingId}
                                  title={row.isClaimed ? 'Unmark as claimed' : 'Mark as claimed'}
                                />
                              </td>
                              <td><ClaimedBy item={row.item} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <EditHmoDecisionModal
        isOpen={!!editingRow}
        onClose={() => setEditingRow(null)}
        item={editingRow}
        onSave={handleEditSave}
        submitting={!!updatingId}
      />
    </HmoLayout>
  );
};

export default PatientHmoHistoryFull;

import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAllBillings } from "@/services/api/billingAPI";
import { saveHmoReview } from "@/services/hmoReview";
import { patientOwesOn, toHistoryRows, withClaimed, withDecision } from "@/utils/hmoClaim";
import toast from "react-hot-toast";
import { FaPen } from 'react-icons/fa';
import EditHmoDecisionModal from "@/components/modals/EditHmoDecisionModal";
import KolakLoader from "@/components/common/KolakLoader";
import { ApprovedBy, ClaimedBy } from "@/components/common/HmoSteps";

const PatientHmoHistory = ({ patientId, dependantId = null, historyRefreshKey = 0 }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [rawBillings, setRawBillings] = useState([]);
  const rows = useMemo(() => toHistoryRows(rawBillings), [rawBillings]);
  const [updatingId, setUpdatingId] = useState(null);
  const [editingRow, setEditingRow] = useState(null);
  const previewLimit = 2;

useEffect(() => {
  let mounted = true;
  const load = async () => {
    if (!patientId) {
      if (mounted) setLoading(false); 
      return;
    }
    try {
      setLoading(true);
      const res = await getAllBillings({ patientId });
      const raw = res?.data?.data ?? res?.data ?? [];
      const list = Array.isArray(raw) ? raw : [];

      const scoped = list.filter(bill =>
        dependantId ? bill.dependantId === dependantId : !bill.dependantId
      );

      if (mounted) setRawBillings(scoped);
    } catch (err) {
      console.error("PatientHmoHistory: failed to load", err);
      if (mounted) setRawBillings([]);
    } finally {
      if (mounted) setLoading(false);
    }
  };
  load(); // ← call directly, no need for the outer `if (patientId)` guard anymore
  return () => { mounted = false; };
}, [patientId, dependantId, historyRefreshKey]);

  const statusBadgeClass = (status) => {
    if (status === 'approved') return 'badge-success text-white';
    if (status === 'partial') return 'badge-warning';
    if (status === 'rejected') return 'badge-error text-white';
    if (status === 'pending') return 'bg-warning/20 text-base-content border-warning/50 font-medium';
    return 'badge-neutral';
  };

  // The server adds who did it and when, so show what it saved
  const saveBill = async (billId, data) => {
    const saved = (await saveHmoReview(billId, data))?.data;
    setRawBillings((prev) => prev.map((bill) => (bill.id === billId ? { ...bill, ...data, ...saved } : bill)));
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

  const allClaimed = rows.length > 0 && rows.every(r => r.isClaimed);

  const handleClaimAll = async (targetClaimed = true) => {
    if (updatingId || rows.length === 0) return;
    setUpdatingId('bulk');
    try {
      await Promise.all(
        rawBillings
          .filter((bill) => (bill.itemDetails || []).some((item) => Boolean(item.isClaimed) !== targetClaimed))
          .map((bill) => saveBill(bill.id, { itemDetails: withClaimed(bill.itemDetails, targetClaimed) }))
      );
      toast.success(targetClaimed ? 'All items marked as claimed' : 'All items marked as unclaimed');
    } catch (err) {
      console.error('Failed to update claim statuses', err);
      toast.error('Failed to update claim status');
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

  if (loading) {
    return (
      <div className="card bg-base-100 border border-base-200 mb-6">
        <div className="card-body p-6 flex items-center justify-center">
          <KolakLoader />
        </div>
      </div>
    );
  }

  if (rows.length === 0) return null;

  const previewRows = rows.slice(0, previewLimit);

  return (
    <div className="card bg-base-100 border border-base-200 mb-6">
      <div className="card-body p-0">
        <div className="px-5 py-3 bg-base-200/40 border-b border-base-200 flex items-center justify-between">
          <p className="text-sm font-semibold text-base-content flex items-center">
            Past HMO Decisions
            <span className="ml-2 badge badge-info badge-sm">{rows.length}</span>
          </p>
          <button
            type="button"
            className={`btn btn-xs ${allClaimed ? 'btn-outline btn-primary' : 'btn-primary'} gap-1 font-medium`}
            onClick={() => handleClaimAll(!allClaimed)}
            disabled={!!updatingId || rows.length === 0}
          >
            {updatingId === 'bulk' ? (
              <span className="loading loading-spinner loading-xs" />
            ) : allClaimed ? (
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
                <th className="text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs checkbox-primary"
                      checked={allClaimed}
                      onChange={() => handleClaimAll(!allClaimed)}
                      disabled={!!updatingId}
                      title={allClaimed ? "Unclaim all" : "Claim all"}
                    />
                    <span>Claimed</span>
                  </div>
                </th>
                <th>Claimed by</th>
              </tr>
            </thead>
            <tbody>
              {previewRows.map(row => (
                <tr key={row.key} className="border-b border-base-200 last:border-0">
                  <td>
                    <p className="text-sm">{row.description}</p>
                    <p className="text-xs text-base-content/50">{row.code}</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <span className={`badge badge-sm ${statusBadgeClass(row.status)} capitalize`}>{row.status}</span>
                      <button 
                        onClick={() => setEditingRow(row)}
                        className="btn btn-ghost btn-xs btn-square text-base-content/50 hover:text-primary"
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
                      className="checkbox checkbox-sm checkbox-primary" 
                      checked={row.isClaimed}
                      onChange={() => toggleClaimed(row)}
                      disabled={updatingId === row.key || updatingId === 'bulk'}
                      title={row.isClaimed ? 'Unmark as claimed' : 'Mark as claimed'}
                    />
                  </td>
                  <td><ClaimedBy item={row.item} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {rows.length > previewLimit && (
          <div className="px-5 py-3 border-t border-base-200 flex justify-center">
            <button
              className="btn btn-outline btn-primary"
              onClick={() => navigate(`/dashboard/hmo/patient-history/${patientId}`, {
                state: { dependantId },
              })}
            >
              View All 
            </button>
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
    </div>
  );
};

export default PatientHmoHistory;
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAllBillings, updateBilling } from "@/services/api/billingAPI";
import { formatNigeriaDate,formatNigeriaTime } from "@/utils/formatDateTimeUtils";
import toast from "react-hot-toast";
import { FaPen } from 'react-icons/fa';
import EditHmoDecisionModal from "@/components/modals/EditHmoDecisionModal";
import KolakLoader from "@/components/common/KolakLoader";

const PatientHmoHistory = ({ patientId, dependantId = null, historyRefreshKey = 0 }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [rawBillings, setRawBillings] = useState([]);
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

      const flattened = [];
      scoped.forEach(bill => {
        (bill.itemDetails || []).forEach((item, idx) => {
          const rawStatus = String(item.hmoStatus || bill.hmoStatus || '').toLowerCase();
          const isItemPaid = Boolean(
            item.paymentStatus === 'paid' ||
            item.paymentStatus === 'approved' ||
            bill.isCleared ||
            item.isCleared ||
            rawStatus === 'approved'
          );
          const status =
            rawStatus && rawStatus !== 'pending'
              ? rawStatus
              : (item.isClaimed || isItemPaid ? 'approved' : 'pending');
          const paymentStatus = isItemPaid ? 'paid' : (item.paymentStatus || 'unpaid');

          flattened.push({
            key: `${bill.id}-${idx}`,
            billId: bill.id,
            itemIdx: idx,
            description: item.description,
            regimenSummary: item.regimenSummary || '',
            code: item.code,
            total: Number(item.total || 0),
            hmoCovered: Number(item.hmoCovered || 0),
            patientOwes: Number(item.patientOwes ?? (Number(item.total || 0) - Number(item.hmoCovered || 0))),
            status,
            paymentStatus,
            isPaid: isItemPaid,
            isClaimed: !!item.isClaimed,
            claimedAt: item.claimedAt || null,
            unclaimedAt: item.unclaimedAt || null,
            approvedBy: item.hmoApprovedBy || bill.hmoApprovedBy || bill.hmoReviewedBy || `${bill.raisedBy?.firstName || ''} ${bill.raisedBy?.lastName || ''}`.trim() || '—',
            approvedAt: item.hmoApprovedAt || bill.hmoReviewedAt || bill.updatedAt || null,
          });
        });
      });

      flattened.sort((a, b) => new Date(b.approvedAt || 0).getTime() - new Date(a.approvedAt || 0).getTime());

      if (mounted) {
        setRows(flattened);
        setRawBillings(scoped);
      }
    } catch (err) {
      console.error("PatientHmoHistory: failed to load", err);
      if (mounted) setRows([]);
    } finally {
      if (mounted) setLoading(false);
    }
  };
  load(); // ← call directly, no need for the outer `if (patientId)` guard anymore
  return () => { mounted = false; };
}, [patientId, dependantId, historyRefreshKey]);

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

  const toggleClaimed = async (row) => {
    if (updatingId) return;
    const bill = rawBillings.find(b => b.id === row.billId);
    if (!bill) return;

    const newItems = [...(bill.itemDetails || [])];
    const targetItem = newItems[row.itemIdx];
    if (!targetItem) return;

    const nextClaimed = !targetItem.isClaimed;
    const now = new Date().toISOString();
    const nextClaimedAt = nextClaimed ? now : (targetItem.claimedAt || null);
    const nextUnclaimedAt = nextClaimed ? null : now;
    newItems[row.itemIdx] = {
      ...targetItem,
      isClaimed: nextClaimed,
      claimedAt: nextClaimedAt,
      unclaimedAt: nextUnclaimedAt,
    };

    setUpdatingId(row.key);
    try {
      await updateBilling(bill.id, { itemDetails: newItems });

      // Update local state directly so we don't need a full refetch
      setRawBillings(prev => prev.map(b => b.id === bill.id ? { ...b, itemDetails: newItems } : b));
      setRows(prev => prev.map(r => r.key === row.key ? { ...r, isClaimed: nextClaimed, claimedAt: nextClaimedAt, unclaimedAt: nextUnclaimedAt } : r));
      toast.success(nextClaimed ? "Item marked as claimed" : "Item marked as unclaimed");
    } catch (err) {
      toast.error("Failed to update claim status");
    } finally {
      setUpdatingId(null);
    }
  };

  const allClaimed = rows.length > 0 && rows.every(r => r.isClaimed);

  const handleClaimAll = async (targetClaimed = true) => {
    if (updatingId || rows.length === 0) return;
    setUpdatingId('bulk');
    const now = new Date().toISOString();
    try {
      const billsToUpdate = [];
      rawBillings.forEach((bill) => {
        let changed = false;
        const newItems = (bill.itemDetails || []).map((item) => {
          if (Boolean(item.isClaimed) !== targetClaimed) {
            changed = true;
            return {
              ...item,
              isClaimed: targetClaimed,
              claimedAt: targetClaimed ? now : (item.claimedAt || null),
              unclaimedAt: targetClaimed ? null : now,
            };
          }
          return item;
        });
        if (changed) {
          billsToUpdate.push({ billId: bill.id, itemDetails: newItems });
        }
      });

      if (billsToUpdate.length > 0) {
        await Promise.all(
          billsToUpdate.map((b) => updateBilling(b.billId, { itemDetails: b.itemDetails }))
        );

        setRawBillings((prev) =>
          prev.map((b) => {
            const match = billsToUpdate.find((u) => u.billId === b.id);
            return match ? { ...b, itemDetails: match.itemDetails } : b;
          })
        );
      }

      setRows((prev) => prev.map((r) => {
        if (Boolean(r.isClaimed) === targetClaimed) return r;
        return {
          ...r,
          isClaimed: targetClaimed,
          claimedAt: targetClaimed ? now : r.claimedAt,
          unclaimedAt: targetClaimed ? null : now,
        };
      }));
      toast.success(targetClaimed ? 'All items marked as claimed' : 'All items marked as unclaimed');
    } catch (err) {
      console.error('Failed to update claim statuses', err);
      toast.error('Failed to update claim status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleEditSave = async (status, hmoCovered) => {
    if (!editingRow) return;
    const bill = rawBillings.find(b => b.id === editingRow.billId);
    if (!bill) return;

    const newItems = [...(bill.itemDetails || [])];
    const targetItem = newItems[editingRow.itemIdx];
    if (!targetItem) return;

    newItems[editingRow.itemIdx] = {
      ...targetItem,
      hmoStatus: status,
      hmoCovered: Number(hmoCovered),
      patientOwes: Number(targetItem.total || 0) - Number(hmoCovered)
    };

    const outstandingBill = newItems.reduce((sum, item) => sum + Number(item.patientOwes || 0), 0);
    const hmoCoveredAmount = newItems.reduce((sum, item) => sum + Number(item.hmoCovered || 0), 0);

    setUpdatingId(editingRow.key);
    try {
      await updateBilling(bill.id, { 
        itemDetails: newItems,
        outstandingBill,
        hmoCoveredAmount,
        hmoApprovedAt: new Date().toISOString()
      });
      
      setRawBillings(prev => prev.map(b => b.id === bill.id ? { ...b, itemDetails: newItems } : b));
      setRows(prev => prev.map(r => r.key === editingRow.key ? {
        ...r, 
        status,
        hmoCovered: Number(hmoCovered),
        patientOwes: Number(r.total || 0) - Number(hmoCovered)
      } : r));
      toast.success("Decision updated");
      setEditingRow(null);
    } catch (err) {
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
                <th>By</th>
                <th>When</th>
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
                  <td className="text-center">
                    <input 
                      type="checkbox" 
                      className="checkbox checkbox-sm checkbox-primary" 
                      checked={row.isClaimed}
                      onChange={() => toggleClaimed(row)}
                      disabled={updatingId === row.key || updatingId === 'bulk'}
                      title={row.isClaimed ? 'Unmark as claimed' : 'Mark as claimed'}
                    />
                    {(row.claimedAt || row.unclaimedAt) && (
                      <div className="mt-1 text-[10px] leading-tight text-base-content/50">
                        {row.claimedAt && <div>Claimed {safeFormat(row.claimedAt)}</div>}
                        {row.unclaimedAt && <div className="text-error/70">Unclaimed {safeFormat(row.unclaimedAt)}</div>}
                      </div>
                    )}
                  </td>
                  <td className="text-sm">{row.approvedBy}</td>
                  <td className="text-sm text-base-content/60">
                   {safeFormat(row.approvedAt)}</td>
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
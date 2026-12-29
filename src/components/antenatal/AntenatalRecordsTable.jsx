import React from 'react';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { antenatalIdOf, pregnancyOf, staffName, visitsOf, weeksOf } from '@/utils/antenatalRecord';

const HEADINGS = ['Patient', 'Due date', 'Pregnancy', 'Visits', 'Last visit', 'Created by'];
const orDash = (value) => value || '—';
const dateOrDash = (value) => (value ? formatNigeriaDate(value) : '—');

const toRow = (record) => {
  const visits = visitsOf(record);
  return {
    due: dateOrDash(pregnancyOf(record).EDD),
    weeks: orDash(weeksOf(record)),
    delivered: Boolean(record.delivery?.deliveryAt),
    visits: visits.length,
    lastVisit: dateOrDash(visits[0]?.Date),
    createdBy: staffName(record.createdByName, record.createdByRole),
    createdAt: dateOrDash(record.createdAt),
  };
};

/**
 * The antenatal record on the patient details page, laid out like the consultations table.
 * A person has one antenatal record, so the add button is only there while they have none.
 */
const AntenatalRecordsTable = ({ records, loading, patientName, relation = 'Patient', canAdd, onAdd, onView, onEdit, children }) => {
  const badge = (
    <span className={`badge badge-xs w-fit ${relation === 'Patient' ? 'badge-primary' : 'badge-secondary'}`}>{relation}</span>
  );
  const actions = (record, className = '') => (
    <>
      <button type="button" className={`btn btn-xs btn-outline btn-primary ${className}`} onClick={() => onView(record)}>
        View
      </button>
      <button type="button" className={`btn btn-xs btn-primary ${className}`} onClick={() => onEdit(record)}>
        Edit
      </button>
    </>
  );

  return (
    <div className="card bg-base-100 shadow-xl mb-4">
      <div className="card-body p-4">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-base-content">Antenatal Record</h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            {canAdd && !loading && records.length === 0 && (
              <button type="button" className="btn btn-success btn-sm w-full sm:w-auto" onClick={onAdd}>
                + Add Antenatal Record
              </button>
            )}
            {children}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <div className="skeleton h-4 w-full rounded" />
            <div className="skeleton h-4 w-full rounded" />
          </div>
        ) : records.length === 0 ? (
          <p className="py-8 text-center text-base-content/60">No antenatal record yet</p>
        ) : (
          <>
            <div className="hidden overflow-x-auto sm:block">
              <table className="table w-full text-sm">
                <thead>
                  <tr className="border-b border-base-200">
                    {HEADINGS.map((heading) => (
                      <th key={heading} className="font-semibold text-base-content/60">{heading}</th>
                    ))}
                    <th className="text-right font-semibold text-base-content/60">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => {
                    const row = toRow(record);
                    return (
                      <tr key={antenatalIdOf(record)} className="border-b border-base-200 last:border-0 hover:bg-base-200/40">
                        <td className="py-3">
                          <div className="flex flex-col gap-0.5">
                            <span className="max-w-[140px] truncate font-medium text-base-content">{orDash(patientName)}</span>
                            {badge}
                          </div>
                        </td>
                        <td className="py-3 font-medium">{row.due}</td>
                        <td className="py-3">
                          {row.delivered ? <span className="badge badge-success badge-sm">Delivered</span> : row.weeks}
                        </td>
                        <td className="py-3">{row.visits}</td>
                        <td className="py-3 text-base-content/70">{row.lastVisit}</td>
                        <td className="py-3">
                          <span className="block max-w-[180px] truncate">{row.createdBy}</span>
                          <span className="block text-xs text-base-content/60">{row.createdAt}</span>
                        </td>
                        <td className="py-3">
                          <div className="flex items-center justify-end gap-2">{actions(record)}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 sm:hidden">
              {records.map((record) => {
                const row = toRow(record);
                return (
                  <div key={antenatalIdOf(record)} className="space-y-2 rounded-lg border border-base-200 p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate font-medium">{orDash(patientName)}</span>
                        {badge}
                      </div>
                      <span className="shrink-0 text-right text-xs text-base-content/60">Due {row.due}</span>
                    </div>
                    <p className="text-base-content/80">
                      {row.delivered ? 'Delivered' : row.weeks} · {row.visits} {row.visits === 1 ? 'visit' : 'visits'}
                    </p>
                    <p className="truncate text-xs text-base-content/60">{row.createdBy}, {row.createdAt}</p>
                    <div className="flex gap-2">{actions(record, 'flex-1')}</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AntenatalRecordsTable;

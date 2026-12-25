import React from 'react';
import { FaCheck } from 'react-icons/fa';
import { EmptyState } from '@/components/common';
import { formatNigeriaTime } from '@/utils/openedPatient';
import { getStatusBadgeClass, getStatusDisplayText } from '@/utils/statusUtils';

const TYPE_LABELS = { patient: 'Patient', dependant: 'Dependant', opd: 'Walk-in' };

const isToday = (value) => new Date(value).toDateString() === new Date().toDateString();
const formatWhen = (value) =>
  isToday(value)
    ? formatNigeriaTime(value)
    : `${new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${formatNigeriaTime(value)}`;

const describe = ({ state, sentAt, openedAt, finishedAt }) => {
  if (state === 'done') return `done ${formatWhen(finishedAt)}`;
  if (openedAt) return `opened ${formatWhen(openedAt)}`;
  return `waiting since ${formatWhen(sentAt)}`;
};

const statusText = (status) => getStatusDisplayText(status).replace(/\b(Hmo|Md)\b/g, (word) => word.toUpperCase());

/** The switch between a desk's own list and the people it has sent on. */
export const QueueTabs = ({ active, onChange, waitingCount, sentOnCount }) => (
  <div className="flex flex-wrap gap-2" role="tablist" aria-label="Patient lists">
    {[
      { id: 'waiting', label: 'Waiting here', count: waitingCount },
      { id: 'sent', label: 'Sent on', count: sentOnCount },
    ].map((tab) => (
      <button
        key={tab.id}
        type="button"
        role="tab"
        aria-selected={active === tab.id}
        onClick={() => onChange(tab.id)}
        className={`btn btn-sm ${active === tab.id ? 'btn-primary' : 'btn-ghost border border-base-300'}`}
      >
        {tab.label} ({tab.count})
      </button>
    ))}
  </div>
);

/** People already paid for or approved who are still at the lab, scan or pharmacy. For following only. */
const SentOnList = ({ people, query = '' }) => {
  const search = query.trim().toLowerCase();
  const visible = people.filter((person) =>
    `${person.name} ${person.hospitalId || ''}`.toLowerCase().includes(search)
  );

  if (visible.length === 0) {
    return (
      <div className="py-16">
        <EmptyState
          title={search ? 'No matches' : 'Nobody to follow'}
          description={
            search
              ? 'No patients matched your search.'
              : 'Patients you send to the lab, scan or pharmacy show here until they are done.'
          }
        />
      </div>
    );
  }

  return (
    <ul className="divide-y divide-base-200">
      {visible.map((person) => (
        <li
          key={`${person.type}-${person.id}`}
          className="flex flex-col gap-2 px-4 py-3.5 sm:px-5 md:flex-row md:items-center md:justify-between"
        >
          <div className="min-w-0">
            <p className="truncate font-semibold capitalize text-base-content">{person.name}</p>
            <p className="text-xs text-base-content/60">
              {[person.hospitalId, TYPE_LABELS[person.type]].filter(Boolean).join(' · ')}
            </p>
            {person.currentStatus && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-base-content/70">
                Now:
                <span className={`${getStatusBadgeClass(person.currentStatus)} badge-sm whitespace-nowrap font-medium`}>
                  {statusText(person.currentStatus)}
                </span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {person.departments.map((department) => (
              <span
                key={department.name}
                className={`rounded-lg border px-2.5 py-1 text-xs ${
                  department.state === 'done'
                    ? 'border-success bg-success/15 text-base-content'
                    : 'border-warning bg-warning/15 text-base-content'
                }`}
              >
                {department.state === 'done' && <FaCheck aria-hidden="true" className="mr-1 inline text-success" />}
                <span className="font-semibold">{department.name}</span> {describe(department)}
              </span>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
};

export default SentOnList;

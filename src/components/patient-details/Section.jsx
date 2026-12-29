import React, { useState } from 'react';
import { FaTrash } from 'react-icons/fa';

/** One titled block of a details page. `id` is what the section links at the top jump to. */
export const Section = ({ id, icon: Icon, title, count, action, children }) => (
  <section
    id={id}
    aria-labelledby={`${id}-title`}
    className="scroll-mt-16 rounded-2xl border border-base-300 bg-base-100"
  >
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 px-4 py-3 sm:px-5">
      <h2 id={`${id}-title`} className="flex items-center gap-2.5 text-base font-semibold text-base-content">
        <Icon className="h-4 w-4 shrink-0 text-primary" />
        {title}
        {count > 0 && <span className="text-sm font-normal text-base-content/60">{count}</span>}
      </h2>
      {action}
    </div>
    <div className="p-4 sm:p-5">{children}</div>
  </section>
);

/** Links that jump to each section. Stays in view while the page scrolls. */
export const SectionNav = ({ sections }) => (
  <nav aria-label="Sections on this page" className="sticky -top-1 z-20 rounded-2xl border border-base-300 bg-base-100 sm:-top-4 lg:-top-6">
    <ul className="flex gap-1 overflow-x-auto p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {sections.map(({ id, label, count }) => (
        <li key={id}>
          <button
            type="button"
            onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium text-base-content/75 transition-colors hover:bg-base-200 hover:text-base-content"
          >
            {label}
            {count > 0 && <span className="ml-1.5 text-base-content/55">{count}</span>}
          </button>
        </li>
      ))}
    </ul>
  </nav>
);

/** A label with its value underneath. */
export const Field = ({ label, value, loading, capitalize, className = '' }) => (
  <div className={`min-w-0 ${className}`}>
    <dt className="text-sm text-base-content/60">{label}</dt>
    <dd className={`mt-0.5 break-words font-medium text-base-content ${capitalize && value ? 'capitalize' : ''}`}>
      {loading ? <span className="skeleton block h-5 w-32" /> : value || <span className="font-normal text-base-content/50">Not provided</span>}
    </dd>
  </div>
);

export const EmptyLine = ({ children }) => <p className="py-4 text-center text-sm text-base-content/60">{children}</p>;

const DOTS = {
  good: 'bg-success',
  waiting: 'bg-warning',
  bad: 'bg-error',
  info: 'bg-info',
  plain: 'bg-base-content/40',
};

export const StatusPill = ({ tone = 'plain', children }) => (
  <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-base-300 px-2.5 py-0.5 text-sm">
    <span className={`h-2 w-2 shrink-0 rounded-full ${DOTS[tone]}`} />
    <span className="inline-block first-letter:uppercase">{children}</span>
  </span>
);

const SHOWN_AT_FIRST = 5;

/**
 * Rows that each open a record. Only the newest few show until the rest are asked for.
 * `toRow` turns a record into { title, meta: [], date, status, tone, onOpen }.
 * With `onDelete`, each row also has a delete button.
 */
export const RecordList = ({ records, loading, empty, toRow, onDelete }) => {
  const [showAll, setShowAll] = useState(false);

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="skeleton h-12 w-full" />
        <div className="skeleton h-12 w-full" />
      </div>
    );
  }
  if (records.length === 0) return <EmptyLine>{empty}</EmptyLine>;

  const shown = showAll ? records : records.slice(0, SHOWN_AT_FIRST);
  return (
    <>
      <ul className="-my-2 divide-y divide-base-300">
        {shown.map((record, index) => {
          const { title, meta, date, status, tone, onOpen } = toRow(record, index);
          return (
            <li key={record.id || record._id || index} className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpen}
                className={`-ml-2 flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl px-2 py-3 text-left transition-colors hover:bg-base-200 sm:flex-row sm:items-center sm:gap-4 ${onDelete ? '' : '-mr-2'}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-base-content">{title}</span>
                  <span className="block truncate text-sm text-base-content/60 first-letter:uppercase">{meta.filter(Boolean).join(', ')}</span>
                </span>
                <span className="flex shrink-0 items-center gap-3 text-sm text-base-content/60">
                  {status && <StatusPill tone={tone}>{status}</StatusPill>}
                  <span className="whitespace-nowrap">{date}</span>
                </span>
              </button>
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(record)}
                  className="btn btn-ghost btn-sm btn-square shrink-0 text-error"
                  aria-label={`Delete ${title}${date ? `, ${date}` : ''}`}
                  title="Delete"
                >
                  <FaTrash />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {records.length > SHOWN_AT_FIRST && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="btn btn-ghost btn-sm mt-3 text-primary">
          {showAll ? 'Show fewer' : `Show all ${records.length}`}
        </button>
      )}
    </>
  );
};

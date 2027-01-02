import React, { useEffect, useState } from 'react';
import { FaArrowLeft } from 'react-icons/fa';
import { getPersonActivity, getStaffActivity } from '@/services/api/staffActivityAPI';
import { showErrorToast } from '@/utils/errorHandler';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { describeAction } from '@/utils/staffAction';

const PER_PAGE = 50;
const KINDS = [
  { value: '', label: 'Everything' },
  { value: 'page', label: 'Pages opened' },
  { value: 'view', label: 'Viewed' },
  { value: 'save', label: 'Saved or changed' },
];
const KIND_WORDS = { page: 'Page', view: 'Viewed', save: 'Saved' };

const clock = (value) =>
  value
    ? new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit' }).format(new Date(value))
    : '—';

/** The time, and how many times it happened when it was more than once. */
const Times = ({ values, pick, none }) =>
  values.length ? (
    <>
      <p className="font-semibold text-base-content">{clock(pick === 'first' ? values[0] : values.at(-1))}</p>
      {values.length > 1 && <p className="mt-0.5 text-base-content/60">{values.length} times</p>}
    </>
  ) : (
    <span className="text-base-content/60">{none}</span>
  );

const Pages = ({ page, total, loading, onPage }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-200 p-4 text-xs text-base-content/70">
    <span>
      {total === 0
        ? 'Nothing to show'
        : `Showing ${(page - 1) * PER_PAGE + 1} to ${Math.min(page * PER_PAGE, total)} of ${total.toLocaleString()}`}
    </span>
    <div className="flex gap-2">
      <button type="button" className="btn btn-sm" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)}>Previous</button>
      <button type="button" className="btn btn-sm" disabled={page * PER_PAGE >= total || loading} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  </div>
);

const Table = ({ headings, loading, empty, children }) => (
  <div className="overflow-x-auto">
    <table className="table table-zebra w-full text-xs [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3">
      <thead className="bg-base-200/50 text-xs font-semibold uppercase tracking-wider text-base-content/70">
        <tr>{headings.map((heading) => <th key={heading}>{heading}</th>)}</tr>
      </thead>
      <tbody className={loading ? 'opacity-60' : ''}>
        {React.Children.count(children) > 0 ? children : (
          <tr>
            <td colSpan={headings.length} className="!py-12 text-center text-sm text-base-content/70">
              {loading ? 'Loading...' : empty}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

/** Loads a page of something, and ignores an answer that arrives after the next question. */
const useLoaded = (load, key) => {
  const [state, setState] = useState({ data: null, loading: true });
  useEffect(() => {
    let current = true;
    setState((was) => ({ ...was, loading: true }));
    load()
      .then((data) => current && setState({ data, loading: false }))
      .catch((error) => {
        if (!current) return;
        setState((was) => ({ ...was, loading: false }));
        showErrorToast(error, 'Could not load staff activity');
      });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
};

const EVENT_WORDS = { login: 'Logged in', logout: 'Logged out', force_logout: 'Was logged out by an admin' };

const PersonDay = ({ person, date, onBack }) => {
  const [kind, setKind] = useState('');
  const [sort, setSort] = useState('last');
  const [page, setPage] = useState(1);
  const params = { date, kind: kind || undefined, sort, page, limit: PER_PAGE };
  const { data, loading } = useLoaded(() => getPersonActivity(person.userId, params), JSON.stringify([person.userId, params]));
  const change = (set) => (event) => {
    set(event.target.value);
    setPage(1);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-base-200 bg-base-100 shadow-sm">
      <div className="space-y-4 border-b border-base-200 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={onBack} className="btn btn-ghost btn-sm btn-square" aria-label="Back to all staff">
            <FaArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-base-content">{person.userName}</h3>
            <p className="text-xs capitalize text-base-content/70">
              {person.userRole.replace(/-/g, ' ')}, {formatNigeriaDate(date)}
            </p>
          </div>
          <select value={kind} onChange={change(setKind)} className="select select-bordered select-sm w-auto" aria-label="What to show">
            {KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <select value={sort} onChange={change(setSort)} className="select select-bordered select-sm w-auto" aria-label="Order">
            <option value="last">Latest first</option>
            <option value="count">Most times first</option>
          </select>
        </div>
        {data?.signIns?.length > 0 && (
          <ul className="flex flex-wrap gap-2 text-xs">
            {data.signIns.map((event) => (
              <li key={event._id} className="rounded-lg bg-base-200 px-3 py-1.5 text-base-content">
                {EVENT_WORDS[event.event]} <span className="font-semibold">{clock(event.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Table headings={['What They Did', 'Type', 'Times', 'First', 'Last']} loading={loading} empty="Nothing was recorded for this day">
        {data?.items.map((item) => {
          const { text, endpoint } = describeAction(item.action);
          return (
            <tr key={item._id}>
              <td>
                <p className="font-semibold text-base-content">{text}</p>
                <p className="mt-0.5 break-all font-mono text-[11px] text-base-content/60">{endpoint}</p>
              </td>
              <td>{KIND_WORDS[item.kind]}</td>
              <td>
                <p className="font-bold text-base-content">{item.count.toLocaleString()}</p>
                {item.failed > 0 && <p className="mt-0.5 whitespace-nowrap text-error">{item.failed} did not work</p>}
              </td>
              <td className="whitespace-nowrap">{clock(item.firstAt)}</td>
              <td className="whitespace-nowrap">{clock(item.lastAt)}</td>
            </tr>
          );
        })}
      </Table>
      <Pages page={page} total={data?.total || 0} loading={loading} onPage={setPage} />
    </div>
  );
};

/** Everyone who used the app on one day. Opening a person shows everything they did. */
const StaffActivity = ({ date, role, search, roleStyle }) => {
  const [page, setPage] = useState(1);
  const [person, setPerson] = useState(null);
  const filters = JSON.stringify([date, role, search]);
  const [shownFor, setShownFor] = useState(filters);
  if (shownFor !== filters) {
    setShownFor(filters);
    setPage(1);
    setPerson(null);
  }
  const params = { date: date || undefined, role: role !== 'all' ? role : undefined, search: search.trim() || undefined, page, limit: PER_PAGE };
  const { data, loading } = useLoaded(() => getStaffActivity(params), JSON.stringify(params));

  if (person) return <PersonDay person={person} date={data.date} onBack={() => setPerson(null)} />;

  return (
    <div className="overflow-hidden rounded-2xl border border-base-200 bg-base-100 shadow-sm">
      <div className="border-b border-base-200 p-4 sm:p-5">
        <h3 className="text-base font-bold text-base-content">
          Staff Activity{data ? `, ${formatNigeriaDate(data.date)} (${data.total})` : ''}
        </h3>
        <p className="text-xs text-base-content/70">
          Everyone who used the app that day, even if they only looked. Pick a name to see everything they did.
        </p>
      </div>
      <Table
        headings={['Staff Name', 'Role', 'First Login', 'Last Logout', 'Last Active', 'Pages Opened', 'Viewed', 'Saved']}
        loading={loading}
        empty="Nobody used the app on this day, or it was before activity was being recorded"
      >
        {data?.items.map((item) => (
          <tr key={item.userId} className="[&>td]:whitespace-nowrap">
            <td>
              <button type="button" onClick={() => setPerson(item)} className="text-left font-bold text-primary hover:underline">
                {item.userName}
              </button>
            </td>
            <td>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${roleStyle(item.userRole)}`}>
                {item.userRole.replace(/-/g, ' ')}
              </span>
            </td>
            <td><Times values={item.logins} pick="first" none="Already logged in" /></td>
            <td><Times values={item.logouts} pick="last" none="No logout recorded" /></td>
            <td>{clock(item.lastAt)}</td>
            <td>{item.pages.toLocaleString()}</td>
            <td>{item.views.toLocaleString()}</td>
            <td>{item.saves.toLocaleString()}</td>
          </tr>
        ))}
      </Table>
      <Pages page={page} total={data?.total || 0} loading={loading} onPage={setPage} />
    </div>
  );
};

export default StaffActivity;

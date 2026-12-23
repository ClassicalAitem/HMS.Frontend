import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAppSelector } from '@/store/hooks';
import RoleBasedLayout from '@/layouts/RoleBasedLayout';
import QuickReportModal from '@/components/ticket/QuickReportModal';
import { getAllTickets, getTicketStats } from '@/services/api/ticketAPI';
import TicketTable from '@/components/ticket/TicketTable';
import { TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES } from '@/components/ticket/ticketMeta';
import KolakLoader from '@/components/common/KolakLoader';
import { FaPlus, FaSearch } from 'react-icons/fa';

const TicketListPage = () => {
  const { user } = useAppSelector((state) => state.auth);

  const isAdmin =
    user?.role === 'super-admin' ||
    user?.role === 'developer' ||
    user?.role === 'it-support' ||
    user?.accountType === 'super-admin' ||
    user?.accountType === 'developer' ||
    user?.accountType === 'it-support';

  // State
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    open: 0,
    inProgress: 0,
    resolved: 0,
    closed: 0,
    critical: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const latestRequestRef = useRef(0);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Filters
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [onlyMine, setOnlyMine] = useState(!isAdmin);
  const [page, setPage] = useState(1);
  const [totalTickets, setTotalTickets] = useState(0);
  const limit = 15;

  const fetchTickets = useCallback(async () => {
    const request = ++latestRequestRef.current;
    setIsLoading(true);
    try {
      const params = {
        page,
        limit,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        search: search.trim() || undefined,
        onlyMine: onlyMine ? true : undefined,
      };

      const [ticketsRes, statsRes] = await Promise.all([
        getAllTickets(params),
        getTicketStats(),
      ]);

      // A newer search or filter is already on its way
      if (request !== latestRequestRef.current) return;
      setLoadFailed(false);
      if (ticketsRes?.data) {
        setTickets(ticketsRes.data.data || []);
        setTotalTickets(ticketsRes.data.total || 0);
      }
      if (statsRes?.data) {
        setStats(statsRes.data);
      }
    } catch (err) {
      console.error('Failed to load tickets:', err);
      if (request === latestRequestRef.current) setLoadFailed(true);
    } finally {
      if (request === latestRequestRef.current) {
        setIsLoading(false);
        setHasLoaded(true);
      }
    }
  }, [page, statusFilter, priorityFilter, categoryFilter, search, onlyMine]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  // Search once typing stops, not on every letter
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchText);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const totalPages = Math.ceil(totalTickets / limit) || 1;

  const hasFilters =
    statusFilter !== 'all' || priorityFilter !== 'all' || categoryFilter !== 'all' || Boolean(searchText);

  const filterBy = (setFilter) => (event) => {
    setFilter(event.target.value);
    setPage(1);
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    setCategoryFilter('all');
    setSearchText('');
    setSearch('');
    setPage(1);
  };

  const counts = [
    { label: 'All tickets', value: stats.total },
    { label: 'Open', value: stats.open },
    { label: 'In progress', value: stats.inProgress },
    { label: 'Resolved', value: stats.resolved },
    { label: 'Critical', value: stats.critical, isBad: stats.critical > 0 },
  ];

  const filters = [
    { label: 'Status', all: 'Status', value: statusFilter, set: setStatusFilter, options: TICKET_STATUSES },
    { label: 'Priority', all: 'Priority', value: priorityFilter, set: setPriorityFilter, options: TICKET_PRIORITIES },
    { label: 'Category', all: 'Category', value: categoryFilter, set: setCategoryFilter, options: TICKET_CATEGORIES },
  ];

  return (
    <RoleBasedLayout>
      <div className="space-y-4 pb-20 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Support tickets</h1>
            <p className="text-sm text-base-content/60">Report a problem and follow it until it is fixed.</p>
          </div>
          <button type="button" onClick={() => setIsModalOpen(true)} className="btn btn-primary btn-sm">
            <FaPlus className="text-xs" /> New ticket
          </button>
        </div>

        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-base-300 bg-base-300 sm:grid-cols-5">
          {counts.map(({ label, value, isBad }) => (
            <div key={label} className="bg-base-100 px-4 py-3">
              <dt className="text-sm text-base-content/60">{label}</dt>
              <dd className={`text-xl font-semibold ${isBad ? 'text-error' : ''}`}>{value}</dd>
            </div>
          ))}
          <div className="bg-base-100 sm:hidden" aria-hidden="true" />
        </dl>

        <div className="overflow-hidden rounded-2xl border border-base-300 bg-base-100">
          <div className="space-y-3 border-b border-base-300 p-4">
            {isAdmin && (
              <div className="flex gap-5 text-sm" role="tablist" aria-label="Whose tickets">
                {[
                  { label: 'Everyone', mine: false },
                  { label: 'Reported by me', mine: true },
                ].map(({ label, mine }) => (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    aria-selected={onlyMine === mine}
                    onClick={() => {
                      setOnlyMine(mine);
                      setPage(1);
                    }}
                    className={`border-b-2 pb-1.5 transition-colors ${
                      onlyMine === mine
                        ? 'border-primary font-semibold text-primary'
                        : 'border-transparent text-base-content/60 hover:text-base-content'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <label className="input input-sm w-full lg:flex-1">
                <FaSearch className="text-xs text-base-content/50" />
                <input
                  type="search"
                  placeholder="Search by title or ticket number"
                  aria-label="Search tickets"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
              </label>
              <div className="grid grid-cols-3 gap-2 lg:flex">
                {filters.map(({ label, all, value, set, options }) => (
                  <select
                    key={label}
                    aria-label={label}
                    value={value}
                    onChange={filterBy(set)}
                    className="select select-sm w-full min-w-0 lg:w-40"
                  >
                    <option value="all">{all}</option>
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
              {hasFilters && (
                <button type="button" onClick={clearFilters} className="btn btn-ghost btn-sm self-start lg:self-auto">
                  Clear
                </button>
              )}
            </div>
          </div>

          {!hasLoaded ? (
            <div className="flex justify-center py-20">
              <KolakLoader />
            </div>
          ) : loadFailed && tickets.length === 0 ? (
            <div className="px-4 py-14 text-center text-sm">
              <p className="font-medium">Tickets could not be loaded.</p>
              <button type="button" onClick={fetchTickets} className="btn btn-outline btn-sm mt-3">
                Try again
              </button>
            </div>
          ) : tickets.length === 0 ? (
            <div className="px-4 py-14 text-center text-sm">
              <p className="font-medium">{hasFilters ? 'No tickets match.' : 'No tickets yet.'}</p>
              <button
                type="button"
                onClick={hasFilters ? clearFilters : () => setIsModalOpen(true)}
                className="btn btn-outline btn-sm mt-3"
              >
                {hasFilters ? 'Clear search and filters' : 'Report a problem'}
              </button>
            </div>
          ) : (
            <div className={isLoading ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={isLoading}>
              <TicketTable tickets={tickets} showReporter={isAdmin && !onlyMine} />
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 border-t border-base-300 px-4 py-3 text-sm">
              <span className="text-base-content/60">
                Page {page} of {totalPages}, {totalTickets} tickets
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn btn-outline btn-sm"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="btn btn-outline btn-sm"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <QuickReportModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSuccess={fetchTickets} />
    </RoleBasedLayout>
  );
};

export default TicketListPage;

// src/pages/hmo/history/HMOPatients.jsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RiFilterLine, RiCloseLine } from 'react-icons/ri';
import { HmoLayout } from '@/layouts/hmo';
import { DataTable } from '@/components/common';
import { getBillingRecords } from '@/services/api/billingAPI';
import { getHmoPeople } from '@/services/api/hmoAPI';
import { useRecordPage } from '@/hooks/useRecordPage';
import { toHmoClaim } from '@/utils/hmoClaim';
import { fullNameOf } from '@/utils/person';
import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import KolakLoader from '@/components/common/KolakLoader';

const EVERYONE = {};

const toPerson = (person) => ({
  ...person,
  id: `${person.type}-${person.id}`,
  name: fullNameOf(person) || 'Unknown',
  displayId: person.displayId || '—',
  insurance: person.insurance || 'Self-pay',
});

const HMOPatients = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('q') || '';
  const [showFilters, setShowFilters] = useState(false);
  const [activeTab, setActiveTab] = useState('all_patients'); // Default to 'all_patients' (normal hospital registry)
  const [dateFilter, setDateFilter] = useState('all');
  const [decisionFilter, setDecisionFilter] = useState('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const people = useRecordPage(getHmoPeople, EVERYONE, urlSearch);
  const reviewed = useRecordPage(
    getBillingRecords,
    {
      period: dateFilter,
      customStart: customFrom,
      customEnd: customTo,
      hmo: 'decided',
      reviewed: 'true',
      decision: decisionFilter,
    },
    urlSearch
  );
  const allPeople = useMemo(() => people.records.map(toPerson), [people.records]);
  const records = useMemo(() => reviewed.records.map((bill) => toHmoClaim(bill, 'Self-pay')), [reviewed.records]);
  const shown = activeTab === 'all_patients' ? people : reviewed;
  const loading = shown.loading && !shown.totals && !shown.failed;

  // Both tabs look for the same words
  const { setSearch: searchPeople } = people;
  const { setSearch: searchReviewed } = reviewed;
  const searchBoth = useCallback(
    (query) => {
      searchPeople(query);
      searchReviewed(query);
    },
    [searchPeople, searchReviewed]
  );

  // If a search term is present in the URL, automatically switch to All Patients
  useEffect(() => {
    if (urlSearch) {
      searchBoth(urlSearch);
      setActiveTab('all_patients');
    }
  }, [urlSearch, searchBoth]);

  // Two-way sync with Header search bar & shortcuts
  useEffect(() => {
    const handleApplyTableSearch = (e) => {
      const q = (e?.detail?.query ?? '').trim();
      searchBoth(q);
      if (q) {
        setActiveTab('all_patients');
      }
    };
    const handleSyncHeaderSearch = (e) => searchBoth(e?.detail?.query ?? '');

    window.addEventListener('apply-table-search', handleApplyTableSearch);
    window.addEventListener('sync-header-search', handleSyncHeaderSearch);
    return () => {
      window.removeEventListener('apply-table-search', handleApplyTableSearch);
      window.removeEventListener('sync-header-search', handleSyncHeaderSearch);
    };
  }, [searchBoth]);

  const activeFilterCount =
    (dateFilter !== 'all' ? 1 : 0) +
    (decisionFilter !== 'all' ? 1 : 0) +
    (customFrom || customTo ? 1 : 0);

  const handleRefresh = () => {
    people.refresh();
    reviewed.refresh();
  };

  const DecisionBadge = ({ decision }) => {
    const map = {
      approved: 'badge-success',
      partial: 'badge-warning',
      rejected: 'badge-error',
      mixed: 'badge-info',
    };
    return <span className={`badge badge-sm ${map[decision] || 'badge-neutral'}`}>{decision}</span>;
  };

  const TypeBadge = ({ type, relationshipType }) =>
    type === 'dependant' ? (
      <span className="badge badge-secondary badge-sm">{relationshipType || 'Dependant'}</span>
    ) : (
      <span className="badge badge-outline badge-sm">Patient</span>
    );

  const handleViewDetails = (row) => {
    navigate(`/dashboard/hmo/incoming/${row.patientId}`, {
      state: {
        dependantId: row.dependantId,
      },
    });
  };

  const reviewedColumns = useMemo(() => [
    {
      key: 'displayId',
      title: 'Patient ID',
      sortable: true,
      className: 'text-base-content font-medium',
    },
    {
      key: 'name',
      title: 'Name',
      sortable: true,
      className: 'text-base-content font-medium',
    },
    {
      key: 'type',
      title: 'Type',
      sortable: true,
      render: (value, row) => <TypeBadge type={row.type} relationshipType={row.relationshipType} />,
    },
    {
      key: 'decision',
      title: 'Status',
      sortable: true,
      render: (value) => <DecisionBadge decision={value} />,
    },
    {
      key: 'claimStatus',
      title: 'Claims',
      sortable: false,
      render: (value) => {
        if (value === 'Fully Claimed') return <span className="badge badge-success badge-sm text-white">{value}</span>;
        if (value === 'Partially Claimed') return <span className="badge badge-warning badge-sm">{value}</span>;
        if (value === 'Pending Claim') return <span className="badge badge-error badge-sm text-white">{value}</span>;
        return <span className="text-xs text-base-content/50">—</span>;
      }
    },
    {
      key: 'hmoProvider',
      title: 'HMO Provider',
      sortable: true,
      className: 'text-base-content/70',
    },
    {
      key: 'approvedAt',
      title: 'Date',
      sortable: true,
      className: 'text-base-content/70',
      render: (value) => (value ? formatNigeriaDateTime(value) : '—'),
    },
    {
      key: 'actions',
      title: 'Actions',
      sortable: false,
      className: 'text-center',
      render: (value, row) => (
        <button
          onClick={() => handleViewDetails(row)}
          className="text-primary hover:text-primary/80 hover:underline text-sm font-medium"
        >
          View Details
        </button>
      ),
    },
  ], []);

  const allPeopleColumns = useMemo(() => [
    {
      key: 'displayId',
      title: 'Patient ID',
      sortable: true,
      className: 'text-base-content font-medium',
    },
    {
      key: 'name',
      title: 'Name',
      sortable: true,
      className: 'text-base-content font-medium',
    },
    {
      key: 'type',
      title: 'Type',
      sortable: true,
      render: (value, row) => <TypeBadge type={row.type} relationshipType={row.relationshipType} />,
    },
    {
      key: 'insurance',
      title: 'Insurance',
      sortable: true,
      className: 'text-base-content/70',
    },
    {
      key: 'phone',
      title: 'Phone Number',
      sortable: true,
      className: 'text-base-content/70',
      render: (value) => value || '—',
    },
    {
      key: 'createdAt',
      title: 'Registered',
      sortable: true,
      className: 'text-base-content/70',
      render: (value) => (value ? formatNigeriaDateTime(value) : '—'),
    },
    {
      key: 'actions',
      title: 'Actions',
      sortable: false,
      className: 'text-center',
      render: (value, row) => (
        <button
          onClick={() => handleViewDetails(row)}
          className="text-primary hover:text-primary/80 hover:underline text-sm font-medium"
        >
          View Details
        </button>
      ),
    },
  ], []);

  return (
    <HmoLayout>
      {loading && <KolakLoader fullscreen />}

      <div className="space-y-6 min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold sm:text-3xl">Patients</h1>
            <p className="text-sm text-base-content/70 sm:text-base">
              {activeTab === 'all_patients'
                ? 'All patients and dependants registered at the hospital.'
                : 'Patients whose billing items have been reviewed.'}
            </p>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-sm" onClick={handleRefresh} disabled={shown.loading}>
              Refresh
            </button>
            <button className="btn btn-sm btn-outline" onClick={() => navigate('/dashboard/hmo/incoming')}>
              ← Back to Incoming
            </button>
          </div>
        </div>

          <div className="flex gap-2 mb-6">
            <button
              onClick={() => setActiveTab('all_patients')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'all_patients'
                  ? 'bg-primary text-primary-content'
                  : 'bg-base-100 text-base-content/70 border border-base-300 hover:bg-base-200'
              }`}
            >
              All Patients {people.totals?.count > 0 && `(${people.totals.count.toLocaleString()})`}
            </button>
            <button
              onClick={() => setActiveTab('reviewed')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'reviewed'
                  ? 'bg-primary text-primary-content'
                  : 'bg-base-100 text-base-content/70 border border-base-300 hover:bg-base-200'
              }`}
            >
              Reviewed Patients {reviewed.totals?.count > 0 && `(${reviewed.totals.count.toLocaleString()})`}
            </button>
          </div>

          {/* Filters — only meaningful for the Reviewed tab (date/decision are billing-review fields) */}
          {activeTab === 'reviewed' && (
            <div className="mb-6">
              <button
                className="btn btn-sm btn-outline gap-2 mb-3 sm:hidden"
                onClick={() => setShowFilters((v) => !v)}
              >
                <RiFilterLine size={16} />
                Filters
                {activeFilterCount > 0 && (
                  <span className="badge badge-primary badge-xs">{activeFilterCount}</span>
                )}
              </button>

              <div
                className={`card border border-base-200 bg-base-100 p-4 ${
                  showFilters ? 'block' : 'hidden'
                } sm:block`}
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block text-xs font-medium text-base-content/60 mb-1">
                      Date Range
                    </label>
                    <select
                      className="select select-bordered select-sm w-full"
                      value={dateFilter}
                      onChange={(e) => {
                        setDateFilter(e.target.value);
                        setCustomFrom('');
                        setCustomTo('');
                      }}
                      disabled={!!(customFrom || customTo)}
                    >
                      <option value="all">All Time</option>
                      <option value="today">Today</option>
                      <option value="past_7">Past 1 Week</option>
                      <option value="past_14">Past 2 Weeks</option>
                      <option value="past_30">Past 1 Month</option>
                      <option value="past_90">Past 3 Months</option>
                      <option value="past_180">Past 6 Months</option>
                      <option value="custom">Custom Date Range</option>
                    </select>
                  </div>

                  {dateFilter === 'custom' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-base-content/60 mb-1">
                          From
                        </label>
                        <input
                          type="date"
                          className="input input-bordered input-sm w-full"
                          value={customFrom}
                          onChange={(e) => setCustomFrom(e.target.value)}
                          max={customTo || undefined}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-base-content/60 mb-1">
                          To
                        </label>
                        <input
                          type="date"
                          className="input input-bordered input-sm w-full"
                          value={customTo}
                          onChange={(e) => setCustomTo(e.target.value)}
                          min={customFrom || undefined}
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-base-content/60 mb-1">
                      Decision
                    </label>
                    <select
                      className="select select-bordered select-sm w-full"
                      value={decisionFilter}
                      onChange={(e) => setDecisionFilter(e.target.value)}
                    >
                      <option value="all">All Decisions</option>
                      <option value="approved">Approved</option>
                      <option value="partial">Partial</option>
                      <option value="rejected">Rejected</option>
                      <option value="mixed">Mixed</option>
                    </select>
                  </div>
                </div>

                {(customFrom || customTo) && (
                  <div className="mt-3">
                    <button
                      className="btn btn-ghost btn-xs gap-1"
                      onClick={() => { setCustomFrom(''); setCustomTo(''); }}
                    >
                      <RiCloseLine size={14} />
                      Clear custom range
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="w-full shadow-xl card bg-base-100">
            <div className="p-3 card-body sm:p-4 2xl:p-6">
              {loading ? (
                <div className="p-8 flex items-center justify-center">
                  <KolakLoader />
                </div>
              ) : activeTab === 'all_patients' ? (
                <DataTable
                  key="all-patients-table"
                  data={allPeople}
                  server={people.table}
                  columns={allPeopleColumns}
                  searchable={true}
                  sortable={true}
                  paginated={true}
                  maxHeight="max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]"
                  showEntries={true}
                  searchPlaceholder="Search patients by name, ID, or phone..."
                />
              ) : (
                <>
                  {reviewed.search.trim() && (
                    <div className="alert alert-info/10 border border-info/30 text-xs sm:text-sm py-2 px-3 rounded-lg mb-3 flex items-center justify-between">
                      <span>
                        Searching in Reviewed Patients. Looking for this patient in the general hospital registry?
                      </span>
                      <button
                        onClick={() => setActiveTab('all_patients')}
                        className="btn btn-xs btn-primary font-medium"
                      >
                        Search All Patients ({(people.totals?.count || 0).toLocaleString()}) →
                      </button>
                    </div>
                  )}
                  <DataTable
                    key="reviewed-patients-table"
                    data={records}
                    server={reviewed.table}
                    columns={reviewedColumns}
                    searchable={true}
                    sortable={true}
                    paginated={true}
                    maxHeight="max-h-[60vh] sm:max-h-[65vh] 2xl:max-h-[70vh]"
                    showEntries={true}
                    searchPlaceholder="Search reviewed patients by name or ID..."
                  />
                </>
              )}
            </div>
          </div>
        </div>
    </HmoLayout>
  );
};

export default HMOPatients;
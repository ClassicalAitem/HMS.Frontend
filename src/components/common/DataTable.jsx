/* eslint-disable no-unused-vars */
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FaSearch, FaSort, FaSortUp, FaSortDown, FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { IoClose } from 'react-icons/io5';
import { RECORD_PAGE_SIZES } from '@/hooks/useRecordPage';

const DataTable = ({
  data = [],
  columns = [],
  searchable = true,
  searchFilter = null,
  sortable = true,
  paginated = true,
  initialEntriesPerPage = 5,
  className = "",
  searchPlaceholder = "Search...",
  showEntries = true,
  maxHeight = "max-h-[62vh]", // Responsive default
  onRowClick = null,
  initialSearchTerm = "",
  // From useRecordPage: the server already searched, sorted and cut the page in `data`
  server = null,
  emptyNote = null
}) => {
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('q') || '';

  // State for search, sorting, and pagination
  const [localSearch, setLocalSearch] = useState(() => initialSearchTerm || urlSearch || '');
  const [localSort, setLocalSort] = useState({ key: null, direction: 'asc' });
  const [localPage, setLocalPage] = useState(1);
  const [localPageSize, setLocalPageSize] = useState(initialEntriesPerPage);
  const searchTerm = server ? server.search : localSearch;
  const setSearchTerm = server ? server.onSearch : setLocalSearch;
  const sortConfig = server ? server.sort : localSort;
  const setSortConfig = server ? server.onSort : setLocalSort;
  const currentPage = server ? server.page : localPage;
  const entriesPerPage = server ? server.pageSize : localPageSize;
  const setEntriesPerPage = server ? server.onPageSize : setLocalPageSize;
  // A new search on the server starts from page 1 by itself
  const setCurrentPage = server ? server.onPage : setLocalPage;
  const backToStart = () => !server && setLocalPage(1);
  const searchInputRef = useRef(null);

  // Sync searchTerm when URL search param changes
  useEffect(() => {
    if (urlSearch) {
      setSearchTerm(urlSearch);
      backToStart();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch]);

  // Listen to programmatically applied search (e.g. from Header search bar)
  useEffect(() => {
    const handleApplyTableSearch = (e) => {
      const q = e?.detail?.query ?? '';
      setSearchTerm(q);
      backToStart();
    };
    window.addEventListener('apply-table-search', handleApplyTableSearch);
    return () => window.removeEventListener('apply-table-search', handleApplyTableSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for focus-table-search shortcut trigger (Ctrl+K)
  useEffect(() => {
    const handleFocusSearch = () => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
        searchInputRef.current.select();
      }
    };
    window.addEventListener('focus-table-search', handleFocusSearch);
    return () => window.removeEventListener('focus-table-search', handleFocusSearch);
  }, []);

  // Real-time synchronization when typing directly in DataTable
  const handleTableSearchChange = (val) => {
    setSearchTerm(val);
    backToStart();

    // Two-way sync: update Header search bar live
    window.dispatchEvent(new CustomEvent('sync-header-search', { detail: { query: val } }));

    // In-place URL update without page reload
    const newUrl = new URL(window.location.href);
    if (val.trim()) {
      newUrl.searchParams.set('search', val.trim());
    } else {
      newUrl.searchParams.delete('search');
    }
    window.history.replaceState({}, '', newUrl.toString());
  };

  // Memoized data for performance
  const memoizedData = useMemo(() => data, [data]);

  // Filtering and sorting logic
  const filteredAndSortedData = useMemo(() => {
    let filtered = memoizedData;
    if (server) return filtered;

    // Apply search filter if searchable (token-based, multi-field, order-independent, case-insensitive)
    if (searchable && searchTerm) {
      const cleanTerm = searchTerm.trim().toLowerCase();
      const tokens = cleanTerm.replace(/[,;]/g, ' ').split(/\s+/).filter(Boolean);

      if (tokens.length > 0) {
        filtered = memoizedData.filter((item) => {
          if (!item) return false;

          if (typeof searchFilter === 'function') {
            return searchFilter(item, searchTerm, tokens);
          }

          const valuesToSearch = [];
          columns.forEach((column) => {
            const val = item[column.key];
            if (val !== null && val !== undefined && typeof val !== 'object') {
              valuesToSearch.push(String(val).toLowerCase());
            }
          });

          const extraFields = [
            item.name,
            item.fullName,
            item.firstName,
            item.middleName,
            item.lastName,
            item.reversedName,
            item.primaryPatientName,
            item.hospitalId,
            item.primaryPatientHospitalId,
            item.phone,
            item.phoneNumber,
            item.email,
            item.relationship,
            item.cardType,
            item.familyName,
            item.companyName,
            item.attendedSearch,
            item.searchableText,
            item.lastAttendedBy,
            item.doctor,
          ];

          extraFields.forEach((f) => {
            if (f !== null && f !== undefined && typeof f !== 'object') {
              valuesToSearch.push(String(f).toLowerCase());
            }
          });

          if (item.firstName && item.lastName) {
            valuesToSearch.push(`${item.firstName} ${item.lastName}`.toLowerCase());
            valuesToSearch.push(`${item.lastName} ${item.firstName}`.toLowerCase());
          }
          if (item.firstName && item.middleName && item.lastName) {
            valuesToSearch.push(`${item.lastName} ${item.firstName} ${item.middleName}`.toLowerCase());
            valuesToSearch.push(`${item.firstName} ${item.middleName} ${item.lastName}`.toLowerCase());
          }

          const combinedText = valuesToSearch.join(' ');
          return tokens.every((token) => combinedText.includes(token));
        });
      }
    }

    // Apply sorting if sortable
    if (sortable && sortConfig.key) {
      // Copy first: sorting in place would reorder the caller's own array
      filtered = [...filtered].sort((a, b) => {
        const aValue = a[sortConfig.key];
        const bValue = b[sortConfig.key];

        // Handle numeric sorting
        if (typeof aValue === 'number' && typeof bValue === 'number') {
          return sortConfig.direction === 'asc' ? aValue - bValue : bValue - aValue;
        }

        // Handle string sorting
        const aString = String(aValue || '').toLowerCase();
        const bString = String(bValue || '').toLowerCase();

        if (sortConfig.direction === 'asc') {
          return aString < bString ? -1 : aString > bString ? 1 : 0;
        } else {
          return aString > bString ? -1 : aString < bString ? 1 : 0;
        }
      });
    }

    return filtered;
  }, [memoizedData, searchTerm, sortConfig, columns, searchable, sortable, searchFilter, server]);

  // Pagination logic
  const totalEntries = server ? server.total : filteredAndSortedData.length;
  const totalPages = Math.ceil(totalEntries / entriesPerPage);
  // Rows can disappear while someone is on a later page (live queues, filters)
  const page = Math.min(currentPage, Math.max(totalPages, 1));
  const startIndex = (page - 1) * entriesPerPage;
  const endIndex = startIndex + entriesPerPage;
  const currentData = paginated && !server ? filteredAndSortedData.slice(startIndex, endIndex) : filteredAndSortedData;

  // Sorting handler
  const handleSort = (key) => {
    if (!sortable) return;
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  // Pagination handlers
  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handleEntriesChange = (entries) => {
    setEntriesPerPage(entries);
    backToStart();
  };

  // Sort icon renderer
  const getSortIcon = (columnKey) => {
    if (!sortable) return null;
    if (sortConfig.key !== columnKey) {
      return <FaSort className="w-3 h-3 opacity-50" />;
    }
    return sortConfig.direction === 'asc'
      ? <FaSortUp className="w-3 h-3 text-primary" />
      : <FaSortDown className="w-3 h-3 text-primary" />;
  };

  // Render cell content
  const renderCell = (item, column, rowIndex) => {
    if (column.render) {
      return column.render(item[column.key], item, rowIndex);
    }
    return item[column.key];
  };

  // Compact page-number list so pagination doesn't overflow small screens
  const getVisiblePages = () => {
    const maxVisible = 5;
    if (totalPages <= maxVisible) return Array.from({ length: totalPages }, (_, i) => i + 1);
    let start, end;
    if (page <= 3) {
      start = 1; end = maxVisible;
    } else if (page >= totalPages - 2) {
      start = totalPages - maxVisible + 1; end = totalPages;
    } else {
      start = page - 2; end = page + 2;
    }
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  };

  const emptyMessage = server?.failed ? (
    <>
      <p className="text-base-content/70">These records could not be loaded.</p>
      <button type="button" onClick={() => server.onRetry()} className="mt-2 font-medium text-primary hover:underline">
        Try again
      </button>
    </>
  ) : searchable && searchTerm ? (
    <>
      {emptyNote}
      <p className="text-base-content/70">Nothing matches “{searchTerm}”.</p>
      <button type="button" onClick={() => handleTableSearchChange('')} className="mt-2 font-medium text-primary hover:underline">
        Clear search
      </button>
    </>
  ) : (
    emptyNote || <p className="text-base-content/60">No records yet.</p>
  );

  return (
    <div className={`w-full min-w-0 ${className}`}>
      {/* Search Controls */}
      {searchable && (
        <div className="flex flex-col gap-3 items-stretch mb-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Search */}
          <div className="relative w-full max-w-md sm:flex-1">
            <div className="flex absolute inset-y-0 left-0 z-10 items-center pl-3 pointer-events-none">
              <FaSearch className="w-4 h-4 text-base-content/50" />
            </div>
            <input
              ref={searchInputRef}
              type="text"
              placeholder={searchPlaceholder}
              value={searchTerm}
              onChange={(e) => handleTableSearchChange(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="pl-10 w-full input input-bordered input-sm"
            />
            {searchTerm && (
              <button
                onClick={() => handleTableSearchChange('')}
                className="absolute right-3 top-1/2 transition-colors transform -translate-y-1/2 text-base-content/50 hover:text-base-content"
              >
                <IoClose className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className={`overflow-hidden rounded-xl border border-base-300 bg-base-100 w-full min-w-0 transition-opacity ${server?.loading ? 'opacity-50' : ''}`}
        aria-busy={server ? server.loading : undefined}
      >

        {/* ---------- Mobile: stacked label/value cards (below sm) ---------- */}
        <div className={`sm:hidden overflow-auto ${maxHeight}`}>
          {currentData.length > 0 ? (
            <div className="divide-y divide-base-300/40">
              {currentData.map((item, index) => (
                <div
                  key={item.id || index}
                  className={`p-3 ${onRowClick ? 'cursor-pointer active:bg-base-200/60' : ''}`}
                  onClick={(e) => {
                    if (e.target.closest('button, a, input, select, textarea, [role="button"]')) return;
                    onRowClick && onRowClick(item);
                  }}
                >
                  <div className="flex flex-col gap-1.5">
                    {columns.map((column) => (
                      <div key={column.key} className="flex items-start justify-between gap-3">
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-base-content/50 pt-0.5">
                          {column.title || column.key}
                        </span>
                        <span className={`text-right text-xs ${column.className || 'text-base-content/80'}`}>
                          {renderCell(item, column, startIndex + index)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-4 py-10 text-center text-sm">{emptyMessage}</div>
          )}
        </div>

        {/* ---------- Desktop/tablet: table (sm and up) ---------- */}
        <div className={`hidden sm:block overflow-x-auto overflow-y-auto ${maxHeight}`}>
          <table className="table w-full">
            <thead className="sticky top-0 z-10 bg-base-200">
              <tr className="">
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className={`border-b border-base-300 px-4 py-3 text-left text-xs font-semibold text-base-content/70 ${
                      sortable && column.sortable !== false
                        ? 'cursor-pointer hover:bg-base-300 transition-colors'
                        : ''
                    }`}
                    aria-sort={sortConfig.key === column.key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                    onClick={() => column.sortable !== false && handleSort(column.key)}
                  >
                    <div className="flex gap-2 items-center">
                      {column.title || column.key}
                      {column.sortable !== false && getSortIcon(column.key)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {currentData.length > 0 ? (
                currentData.map((item, index) => (
                  <tr
                    key={item.id || index}
                    className={`text-sm transition-colors hover:bg-base-200/60 ${
                      onRowClick ? 'cursor-pointer' : ''
                    }`}
                    onClick={(e) => {
                      if (e.target.closest('button, a, input, select, textarea, [role="button"]')) return;
                      onRowClick && onRowClick(item);
                    }}
                  >
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={`border-b border-base-200 px-4 py-3 text-sm ${column.className || 'text-base-content/80'} ${
                          column.truncate ? 'max-w-xs truncate' : 'whitespace-nowrap'
                        }`}
                      >
                        {renderCell(item, column, startIndex + index)}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-12 text-center text-sm">
                    {emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination and Info - Always show when paginated */}
      {paginated && (
        <div className="flex flex-col gap-3 justify-between items-center px-2 mt-4 lg:flex-row">
          <div className="py-1 text-xs sm:text-sm text-base-content/70 text-center lg:text-left">
            {totalEntries === 0
              ? 'No entries'
              : `Showing ${startIndex + 1} to ${Math.min(endIndex, totalEntries)} of ${totalEntries.toLocaleString()} entries`}
          </div>

          <div className="flex flex-col gap-3 items-center w-full sm:w-auto sm:flex-row sm:gap-4">
            {/* Show Entries - Always visible when paginated */}
            {showEntries && (
              <div className="flex flex-shrink-0 gap-1 items-center lg:gap-2">
                <span className="text-xs sm:text-sm text-base-content/70">Show</span>
                <select
                  value={entriesPerPage}
                  onChange={(e) => handleEntriesChange(Number(e.target.value))}
                  className="w-16 sm:w-20 select select-bordered select-xs sm:select-sm"
                >
                  {(server ? RECORD_PAGE_SIZES : [5, 10, 15, 25, 50]).map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
                <span className="text-xs sm:text-sm text-base-content/70">entries</span>
              </div>
            )}

            {/* Pagination Controls - Only show when multiple pages */}
            {totalPages > 1 && (
              <div className="flex gap-1 sm:gap-2 items-center flex-wrap justify-center">
                <button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page === 1}
                  className="btn btn-xs sm:btn-sm btn-circle btn-ghost disabled:opacity-50"
                >
                  <FaChevronLeft className="w-3 h-3" />
                </button>

                <div className="flex gap-1 items-center">
                  {getVisiblePages().map((number) => (
                    <button
                      key={number}
                      onClick={() => handlePageChange(number)}
                      className={`btn btn-xs sm:btn-sm ${
                        page === number
                          ? 'btn-primary'
                          : 'btn-ghost'
                      }`}
                    >
                      {number}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page === totalPages}
                  className="btn btn-xs sm:btn-sm btn-circle btn-ghost disabled:opacity-50"
                >
                  <FaChevronRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DataTable;
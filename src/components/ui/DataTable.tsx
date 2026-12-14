'use client';

import React, { useState, useMemo, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { 
  ChevronLeft, 
  ChevronRight, 
  ChevronsLeft, 
  ChevronsRight, 
  ArrowUpDown, 
  ArrowUp, 
  ArrowDown, 
  Download, 
  SlidersHorizontal, 
  Search, 
  Check, 
  X,
  FileSpreadsheet
} from 'lucide-react';
import { EmptyState, Skeleton } from './EmptyState';
import { clsx } from 'clsx';

export interface Column<T> {
  key: string;
  header: string;
  accessor?: (item: T) => React.ReactNode;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  width?: string;
  hideOnMobile?: boolean;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T) => string;
  isLoading?: boolean;
  totalCount?: number;
  page?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  onSearchChange?: (term: string) => void;
  searchPlaceholder?: string;
  searchValue?: string;
  selectedIds?: string[];
  onSelectIdsChange?: (ids: string[]) => void;
  bulkActions?: React.ReactNode;
  exportFileName?: string;
  mobileCardRenderer?: (item: T) => React.ReactNode;
  extraFilters?: React.ReactNode;
  /** Runs on a click anywhere in the row except on a control inside it. */
  onRowClick?: (item: T) => void;
}

function DataTableInner<T extends Record<string, any>>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  totalCount,
  page = 1,
  pageSize = 15,
  onPageChange,
  onPageSizeChange,
  onSearchChange,
  searchPlaceholder = 'Tabloda ara...',
  searchValue = '',
  selectedIds = [],
  onSelectIdsChange,
  bulkActions,
  exportFileName = 'export-data',
  mobileCardRenderer,
  extraFilters,
  onRowClick,
}: DataTableProps<T>) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  // What the person turned off, so a column a page adds later, once it knows their permissions, still shows.
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const [showColMenu, setShowColMenu] = useState(false);
  const [searchTerm, setSearchTerm] = useState(searchValue);

  // Sync search input
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchChange) {
      onSearchChange(searchTerm);
    } else {
      const params = new URLSearchParams(searchParams ? searchParams.toString() : '');
      if (searchTerm) {
        params.set('search', searchTerm);
      } else {
        params.delete('search');
      }
      params.set('page', '1');
      router.push(`${pathname}?${params.toString()}`);
    }
  };

  // Client-side sorting fallback if no server sorting provided
  const processedData = useMemo(() => {
    if (!sortKey) return data;
    return [...data].sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (valA === valB) return 0;
      if (valA === null || valA === undefined) return 1;
      if (valB === null || valB === undefined) return -1;
      const res = valA > valB ? 1 : -1;
      return sortOrder === 'asc' ? res : -res;
    });
  }, [data, sortKey, sortOrder]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      if (sortOrder === 'asc') setSortOrder('desc');
      else {
        setSortKey(null);
        setSortOrder('asc');
      }
    } else {
      setSortKey(key);
      setSortOrder('asc');
    }
  };

  // Selection handlers
  const isAllSelected = data.length > 0 && data.every(item => selectedIds.includes(keyExtractor(item)));

  const toggleSelectAll = () => {
    if (!onSelectIdsChange) return;
    if (isAllSelected) {
      onSelectIdsChange([]);
    } else {
      onSelectIdsChange(data.map(item => keyExtractor(item)));
    }
  };

  const toggleSelectOne = (id: string) => {
    if (!onSelectIdsChange) return;
    if (selectedIds.includes(id)) {
      onSelectIdsChange(selectedIds.filter(i => i !== id));
    } else {
      onSelectIdsChange([...selectedIds, id]);
    }
  };

  // CSV Export
  const exportToCSV = () => {
    if (!data || data.length === 0) return;
    const headerRow = columns.map(c => `"${c.header.replace(/"/g, '""')}"`).join(',');
    const dataRows = data.map(item => {
      return columns.map(c => {
        let val = item[c.key];
        if (typeof val === 'object' && val !== null) val = JSON.stringify(val);
        return `"${String(val ?? '').replace(/"/g, '""')}"`;
      }).join(',');
    });
    const csvContent = '\uFEFF' + [headerRow, ...dataRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${exportFileName}-${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalPages = totalCount ? Math.ceil(totalCount / pageSize) : 1;

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    if (onPageChange) {
      onPageChange(newPage);
    } else {
      const params = new URLSearchParams(searchParams ? searchParams.toString() : '');
      params.set('page', String(newPage));
      router.push(`${pathname}?${params.toString()}`);
    }
  };

  const activeColumns = columns.filter(c => !hiddenColumns.includes(c.key));

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden space-y-0">
      {/* Top Controls Bar */}
      <div className="p-3 sm:p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full text-xs bg-white border border-slate-200 rounded-lg pl-9 pr-8 py-2 font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                if (onSearchChange) onSearchChange('');
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          {extraFilters}

          {/* Column Toggle Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowColMenu(!showColMenu)}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Sütunlar</span>
            </button>

            {showColMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-30 p-2 text-xs space-y-1">
                <div className="font-bold text-slate-500 px-2 py-1 uppercase tracking-wider text-[10px]">
                  Sütun Görünürlüğü
                </div>
                {columns.map((col) => (
                  <label
                    key={col.key}
                    className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 cursor-pointer text-slate-700 font-medium"
                  >
                    <input
                      type="checkbox"
                      checked={!hiddenColumns.includes(col.key)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setHiddenColumns(hiddenColumns.filter(k => k !== col.key));
                        } else {
                          if (activeColumns.length > 1) {
                            setHiddenColumns([...hiddenColumns, col.key]);
                          }
                        }
                      }}
                      className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    <span>{col.header}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* CSV Export Button */}
          <button
            type="button"
            onClick={exportToCSV}
            title="CSV Dışa Aktar"
            className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden sm:inline">CSV Dışa Aktar</span>
          </button>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs animate-fade-in">
          <div className="flex items-center gap-2 font-medium">
            <span className="bg-slate-800 border border-slate-700 text-slate-200 px-2 py-0.5 rounded font-bold">
              {selectedIds.length}
            </span>
            <span>öğe seçildi</span>
          </div>
          <div className="flex items-center gap-2">
            {bulkActions}
            <button
              onClick={() => onSelectIdsChange?.([])}
              className="text-slate-400 hover:text-white font-semibold text-xs ml-2 border-l border-slate-700 pl-2"
            >
              Seçimi Temizle
            </button>
          </div>
        </div>
      )}

      {/* Desktop Table View */}
      <div className="overflow-x-auto min-h-[300px]">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : processedData.length === 0 ? (
          <EmptyState />
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px] sticky top-0 z-10">
                {onSelectIdsChange && (
                  <th className="p-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                  </th>
                )}
                {activeColumns.map((col) => (
                  <th
                    key={col.key}
                    style={{ width: col.width }}
                    className={clsx(
                      'p-3',
                      col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                      col.hideOnMobile && 'hidden md:table-cell'
                    )}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-slate-900 font-bold"
                      >
                        <span>{col.header}</span>
                        {sortKey === col.key ? (
                          sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-slate-900" /> : <ArrowDown className="w-3.5 h-3.5 text-slate-900" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    ) : (
                      <span>{col.header}</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {processedData.map((item) => {
                const id = keyExtractor(item);
                const isSelected = selectedIds.includes(id);
                return (
                  <tr
                    key={id}
                    onClick={
                      onRowClick &&
                      ((e) => {
                        if (!(e.target as HTMLElement).closest('button, input, select, a, label')) onRowClick(item);
                      })
                    }
                    className={clsx(
                      'hover:bg-slate-50/80 transition-colors',
                      onRowClick && 'cursor-pointer',
                      isSelected && 'bg-slate-50/90 font-semibold'
                    )}
                  >
                    {onSelectIdsChange && (
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(id)}
                          className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                        />
                      </td>
                    )}
                    {activeColumns.map((col) => (
                      <td
                        key={col.key}
                        className={clsx(
                          'p-3 align-middle',
                          col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                          col.hideOnMobile && 'hidden md:table-cell'
                        )}
                      >
                        {col.accessor ? col.accessor(item) : item[col.key]}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Footer */}
      <div className="p-3 sm:p-4 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <span>Sayfa başına:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
            className="bg-white border border-slate-200 rounded-md text-xs font-semibold px-2 py-1 text-slate-700 focus:outline-none"
          >
            <option value={10}>10</option>
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          {totalCount !== undefined && (
            <span className="text-slate-500 ml-2">
              Toplam <strong className="text-slate-800">{totalCount}</strong> kayıttan {((page - 1) * pageSize) + 1} - {Math.min(page * pageSize, totalCount)} gösteriliyor
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => handlePageChange(1)}
            disabled={page <= 1}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => handlePageChange(page - 1)}
            disabled={page <= 1}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3 font-semibold text-slate-800">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => handlePageChange(page + 1)}
            disabled={page >= totalPages}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => handlePageChange(totalPages)}
            disabled={page >= totalPages}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function DataTable<T extends Record<string, any>>(props: DataTableProps<T>) {
  return (
    <Suspense fallback={<div className="p-4 border border-slate-200 rounded-xl bg-white"><Skeleton className="h-10 w-full" /></div>}>
      <DataTableInner {...props} />
    </Suspense>
  );
}

import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  FileText,
  Calendar,
  HardDrive,
  Database,
  Columns2,
  ArrowBigUp,
  Bookmark,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ListFilter,
  Search,
  Maximize2,
  Minimize2,
  Pencil,
  Archive,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { UserAvatar } from '@/components/UserAvatar';
import { datasetsApi, type ZipEntry } from '@/api/datasets';
import { pushRecentlyViewed } from '@/lib/recent-storage';
import { useUpvote } from '@/hooks/useUpvote';
import { useBookmark } from '@/hooks/useBookmark';
import { useAuthStore } from '@/store/auth.store';
import { CATEGORY_COLORS, formatFileSize } from '@/lib/dataset-utils';
import { DataPreviewColumnTab } from '@/components/datasets/DataPreviewColumnTab';
import { darkToast } from '@/components/ui/dark-toast';
import { DescriptionEditor } from '@/components/datasets/DescriptionEditor';
import { TagDrawer } from '@/components/ui/TagDrawer';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import DOMPurify from 'dompurify';
import type { DatasetDetail, DatasetAuthor } from '@/types/api.types';

// ─── Table View ────────────────────────────────────────────────────────────────
function TableView({
  headers,
  rows,
  columnTypes,
  visibleColumns,
  sortColumn,
  sortDirection,
  onSort,
  isFullscreen,
}: {
  headers: string[];
  rows: Record<string, unknown>[];
  columnTypes: Record<string, string>;
  visibleColumns: string[];
  sortColumn: string | null;
  sortDirection: 'asc' | 'desc';
  onSort: (col: string) => void;
  compact?: boolean;
  isFullscreen?: boolean;
}) {
  const cols = headers.filter((h) => visibleColumns.includes(h));

  const typeChar = (col: string) =>
    (columnTypes[col] ?? 'string') === 'number' ? '#' : '△';

  return (
    <div className={isFullscreen ? 'flex-1 overflow-x-auto overflow-y-auto' : 'max-h-[480px] overflow-x-auto overflow-y-auto'}>
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-20 bg-white">
          <tr className="border-b border-[#e2e8f0]">
            {cols.map((col, idx) => (
              <th
                key={col}
                className={`whitespace-nowrap bg-white px-3 py-2.5 text-left border-r border-[#e2e8f0] last:border-r-0 ${
                  idx === 0 ? 'sticky left-0 z-30' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => onSort(col)}
                    className="flex min-w-0 cursor-pointer items-center gap-1"
                  >
                    <span className="shrink-0 font-normal text-[#94a3b8]">{typeChar(col)}</span>
                    <span className="truncate max-w-[120px] font-medium text-[#0f172a]">{col}</span>
                    {sortColumn === col && (
                      sortDirection === 'asc'
                        ? <ChevronUp className="size-3 shrink-0 text-[#0f172a]" />
                        : <ChevronDown className="size-3 shrink-0 text-[#0f172a]" />
                    )}
                  </button>
                  <ListFilter className="size-3 shrink-0 text-[#cbd5e1]" />
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              className="group border-b border-[#e2e8f0] last:border-0 hover:bg-[#f8fafc] transition-colors"
            >
              {cols.map((col, idx) => {
                const val = row[col];
                const isNull = val === null || val === undefined || val === '';
                return (
                  <td
                    key={col}
                    title={isNull ? undefined : String(val)}
                    className={`px-3 py-1.5 border-r border-[#e2e8f0] last:border-r-0 ${
                      idx === 0
                        ? 'sticky left-0 z-10 bg-white group-hover:bg-[#f8fafc]'
                        : ''
                    }`}
                  >
                    {isNull ? (
                      <span className="text-[#94a3b8]">—</span>
                    ) : (
                      <span className="block max-w-[200px] truncate text-[#0f172a]">
                        {String(val)}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Data Preview Section ──────────────────────────────────────────────────────
function DataPreviewSection({
  dataset,
  onDownload,
}: {
  dataset: DatasetDetail;
  onDownload: () => void;
}) {
  const isZip = dataset.fileFormat === 'zip';

  // ZIP-specific state
  const [zipEntries, setZipEntries] = useState<ZipEntry[] | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<string | null>(null);
  const [entryPreview, setEntryPreview] = useState<typeof dataset.preview>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const entryCache = useRef<Map<string, typeof dataset.preview>>(new Map());

  // Load ZIP entry list on mount
  useEffect(() => {
    if (!isZip) return;
    datasetsApi.zipEntries(dataset.id).then(({ entries }) => {
      setZipEntries(entries);
      // Seed cache with the stored preview for the first previewable entry
      const first = entries.find((e) => e.previewable);
      if (first && dataset.preview?.headers.length) {
        entryCache.current.set(first.name, dataset.preview);
      }
      if (first) setSelectedEntry(first.name);
    }).catch(() => setZipEntries([]));
  }, [dataset.id, isZip]);

  // When user switches entry, serve from cache or fetch once
  useEffect(() => {
    if (!isZip || !selectedEntry) return;
    const cached = entryCache.current.get(selectedEntry);
    if (cached) {
      setEntryPreview(cached);
      return;
    }
    setEntryLoading(true);
    setEntryPreview(null);
    datasetsApi
      .zipPreview(dataset.id, selectedEntry)
      .then((data) => {
        entryCache.current.set(selectedEntry, data);
        setEntryPreview(data);
      })
      .catch(() => setEntryPreview(null))
      .finally(() => setEntryLoading(false));
  }, [dataset.id, selectedEntry, isZip]);

  // Which preview to render
  const activePreview = isZip ? entryPreview : dataset.preview;
  const allHeaders = activePreview?.headers ?? [];

  const [activeTab, setActiveTab] = useState<'compact' | 'column'>('compact');
  const [visibleColumns, setVisibleColumns] = useState<string[]>([]);
  const [columnSelectorOpen, setColumnSelectorOpen] = useState(false);
  const [draftColumns, setDraftColumns] = useState<string[]>([]);
  const [columnSearch, setColumnSearch] = useState('');
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const selectorRef = useRef<HTMLDivElement>(null);

  // Reset column selection when preview changes
  useEffect(() => {
    setVisibleColumns(allHeaders.slice(0, Math.min(10, allHeaders.length)));
    setSortColumn(null);
    setSortDirection('asc');
  }, [activePreview]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (selectorRef.current && !selectorRef.current.contains(e.target as Node)) {
        setColumnSelectorOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isFullscreen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isFullscreen]);

  // For non-ZIP: check stored preview
  if (!isZip) {
    const hasData = activePreview && activePreview.headers.length > 0;
    if (!hasData) {
      return (
        <div className="flex items-center justify-center rounded-lg border border-[#e2e8f0] py-12 text-sm text-[#64748b]">
          Preview not available for {dataset.fileFormat.toUpperCase()} files
        </div>
      );
    }
  }

  const { headers = [], rows = [], columnTypes = {}, nullCounts = {} } = activePreview ?? {};

  // Detect raw text view: new sentinel format OR old line/content format for .txt entries
  const isNewRawText = headers[0] === '__raw_text__';
  const isOldRawText = headers[0] === 'line' && headers[1] === 'content' &&
    (dataset.fileFormat === 'txt' || selectedEntry?.toLowerCase().endsWith('.txt'));
  const isRawText = isNewRawText || isOldRawText;
  const rawTextContent = isNewRawText
    ? (rows[0]?.['__raw_text__'] as string ?? '')
    : rows.map((r) => String(r['content'] ?? '')).join('\n');

  const sortedRows = sortColumn
    ? [...rows].sort((a, b) => {
        const va = a[sortColumn];
        const vb = b[sortColumn];
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        const cmp = String(va).localeCompare(String(vb), undefined, { numeric: true });
        return sortDirection === 'asc' ? cmp : -cmp;
      })
    : rows;

  const handleSort = (col: string) => {
    if (sortColumn === col) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection('asc');
    }
  };

  const openColumnSelector = () => {
    setDraftColumns([...visibleColumns]);
    setColumnSearch('');
    setColumnSelectorOpen(true);
  };

  const applyColumns = () => {
    if (draftColumns.length > 0) setVisibleColumns(draftColumns);
    setColumnSelectorOpen(false);
  };

  const filteredHeaders = (headers: string[]) =>
    headers.filter((h) => h.toLowerCase().includes(columnSearch.toLowerCase()));

  const toggleDraftColumn = (col: string) => {
    setDraftColumns((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col],
    );
  };

  const toggleSelectAll = (headers: string[]) => {
    const filtered = filteredHeaders(headers);
    const allSelected = filtered.every((h) => draftColumns.includes(h));
    if (allSelected) {
      setDraftColumns((prev) => prev.filter((c) => !filtered.includes(c)));
    } else {
      setDraftColumns((prev) => [...new Set([...prev, ...filtered])]);
    }
  };

  const tabs: Array<'compact' | 'column'> = ['compact', 'column'];

  return (
    <div
      className={`bg-white transition-all duration-200 ${
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col overflow-hidden'
          : 'rounded-lg border border-[#e2e8f0]'
      }`}
    >
      {/* ── Header ── */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
        <div className="flex min-w-0 items-baseline gap-2">
          {isZip && zipEntries !== null && zipEntries.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex min-w-0 cursor-pointer items-center gap-1 font-mono font-bold text-[#0f172a] outline-none">
                <span className="truncate">
                  {selectedEntry
                    ? (selectedEntry.split('/').pop() ?? selectedEntry)
                    : zipEntries[0]?.name.split('/').pop()}
                </span>
                <ChevronDown className="size-3.5 shrink-0 text-[#64748b]" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-56">
                {zipEntries.map((entry) => {
                  const baseName = entry.name.split('/').pop() ?? entry.name;
                  const isSelected = selectedEntry === entry.name;
                  return (
                    <DropdownMenuItem
                      key={entry.name}
                      disabled={!entry.previewable}
                      onClick={() => entry.previewable && setSelectedEntry(entry.name)}
                      className={`font-mono text-sm py-1.5 ${isSelected ? 'font-semibold text-[#0f172a]' : ''}`}
                    >
                      {baseName}
                      {!entry.previewable && (
                        <span className="ml-auto text-[#94a3b8]">(no preview)</span>
                      )}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : isZip && zipEntries === null ? (
            <div className="h-5 w-48 animate-pulse rounded bg-[#f1f5f9]" />
          ) : (
            <span className="truncate font-mono font-bold text-[#0f172a]">
              {dataset.fileName}
            </span>
          )}
          <span className="shrink-0 text-sm text-[#94a3b8]">
            ({isZip && selectedEntry
              ? formatFileSize(zipEntries?.find((e) => e.name === selectedEntry)?.size ?? 0)
              : formatFileSize(dataset.fileSize)})
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={onDownload}
            title="Download dataset"
            className="rounded p-1.5 text-[#64748b] transition-colors hover:bg-[#f8fafc] hover:text-[#0f172a]"
          >
            <Download className="size-4" />
          </button>
          <button
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="rounded p-1.5 text-[#64748b] transition-colors hover:bg-[#f8fafc] hover:text-[#0f172a]"
          >
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        </div>
      </div>

      {/* ── Tab bar + column selector ── */}
      {!isRawText && <div className="flex shrink-0 items-center justify-between border-b border-[#e2e8f0] px-5">
        <div className="flex">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`-mb-px mr-6 border-b-2 py-2.5 text-sm transition-colors ${
                activeTab === tab
                  ? 'border-[#0f172a] font-semibold text-[#0f172a]'
                  : 'border-transparent text-[#64748b] hover:text-[#0f172a]'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

          <div ref={selectorRef} className="relative py-2.5">
            <button
              onClick={() => (columnSelectorOpen ? setColumnSelectorOpen(false) : openColumnSelector())}
              className="flex items-center gap-1 text-sm text-[#64748b] transition-colors hover:text-[#0f172a]"
            >
              {visibleColumns.length} of {headers.length} columns
              {columnSelectorOpen
                ? <ChevronUp className="size-3.5" />
                : <ChevronDown className="size-3.5" />}
            </button>

            {columnSelectorOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-[380px] overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-2xl">
                {/* Search */}
                <div className="px-4 pt-4 pb-3">
                  <div className="flex items-center gap-3 rounded-full border border-[#cbd5e1] px-4 py-2.5">
                    <input
                      type="text"
                      value={columnSearch}
                      onChange={(e) => setColumnSearch(e.target.value)}
                      autoFocus
                      className="flex-1 bg-transparent text-sm outline-none"
                    />
                    <Search className="size-4 shrink-0 text-[#64748b]" />
                  </div>
                </div>

                {/* Select all */}
                <label className="flex cursor-pointer items-center justify-between px-5 py-3 hover:bg-[#f8fafc]">
                  <div className="flex items-center gap-4">
                    <input
                      type="checkbox"
                      checked={
                        filteredHeaders(headers).length > 0 &&
                        filteredHeaders(headers).every((h) => draftColumns.includes(h))
                      }
                      onChange={() => toggleSelectAll(headers)}
                      className="size-5 accent-[#0f172a]"
                    />
                    <span className="text-sm font-bold text-[#0f172a]">Select all</span>
                  </div>
                  <span className="text-sm font-bold text-[#0f172a]">
                    {draftColumns.length} of {headers.length} selected
                  </span>
                </label>

                {/* Column list */}
                <div className="max-h-60 overflow-y-auto">
                  {filteredHeaders(headers).map((col) => (
                    <label
                      key={col}
                      className="flex cursor-pointer items-center gap-4 px-5 py-3 hover:bg-[#f8fafc]"
                    >
                      <input
                        type="checkbox"
                        checked={draftColumns.includes(col)}
                        onChange={() => toggleDraftColumn(col)}
                        className="size-5 shrink-0 accent-[#0f172a]"
                      />
                      <span className="text-sm text-[#0f172a]">{col}</span>
                    </label>
                  ))}
                  {filteredHeaders(headers).length === 0 && (
                    <p className="px-5 py-3 text-sm text-[#64748b]">No columns match</p>
                  )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 px-5 py-4">
                  <button
                    onClick={() => setColumnSelectorOpen(false)}
                    className="rounded-full border border-[#d1d5db] px-6 py-2 text-sm font-medium text-[#0f172a] transition-colors hover:bg-[#f8fafc]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={applyColumns}
                    className="rounded-full bg-[#0f172a] px-6 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1e293b]"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>
      </div>}

      {/* ── Content ── */}
      <div className={isFullscreen ? 'flex flex-1 flex-col overflow-hidden' : 'overflow-hidden rounded-b-lg'}>
        {entryLoading ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748b]">
            Loading preview…
          </div>
        ) : !activePreview || headers.length === 0 ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748b]">
            {isZip && selectedEntry
              ? 'Preview not available for this file type'
              : `Preview not available for ${dataset.fileFormat.toUpperCase()} files`}
          </div>
        ) : isRawText ? (
          <div className={`overflow-auto ${isFullscreen ? 'flex-1' : 'max-h-[520px]'}`}>
            <pre className="px-6 py-5 font-mono text-xs leading-relaxed text-[#0f172a] whitespace-pre-wrap break-words">
              {rawTextContent}
            </pre>
          </div>
        ) : activeTab === 'column' ? (
          <DataPreviewColumnTab
            headers={visibleColumns}
            rows={rows}
            columnTypes={columnTypes}
            nullCounts={nullCounts}
            isFullscreen={isFullscreen}
          />
        ) : (
          <TableView
            headers={headers}
            rows={sortedRows}
            columnTypes={columnTypes}
            visibleColumns={visibleColumns}
            sortColumn={sortColumn}
            sortDirection={sortDirection}
            onSort={handleSort}
            isFullscreen={isFullscreen}
          />
        )}
      </div>
    </div>
  );
}

// ─── Author Popover ────────────────────────────────────────────────────────────
function AuthorPopover({ author }: { author: DatasetAuthor }) {
  const [open, setOpen] = useState(false);
  const showTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const scheduleShow = () => {
    clearTimeout(hideTimer.current);
    showTimer.current = setTimeout(() => setOpen(true), 150);
  };

  const scheduleHide = () => {
    clearTimeout(showTimer.current);
    hideTimer.current = setTimeout(() => setOpen(false), 150);
  };

  return (
    <div className="relative" onMouseEnter={scheduleShow} onMouseLeave={scheduleHide}>
      <Link
        to={`/profile/${author.username ?? author.id}`}
        className="flex items-center gap-1.5 font-semibold text-[#0f172a] hover:underline underline-offset-4"
      >
        <UserAvatar
          name={author.name}
          avatarUrl={author.avatarUrl}
          className="size-6 shrink-0 ring-1 ring-border"
        />
        {author.name}
      </Link>

      {open && (
        <div
          onMouseEnter={scheduleShow}
          onMouseLeave={scheduleHide}
          className="absolute bottom-full left-0 z-50 mb-2 w-72 rounded-xl border border-border bg-background p-4 shadow-xl"
        >
          <div className="mb-3 flex items-center gap-4">
            <UserAvatar name={author.name} avatarUrl={author.avatarUrl} className="size-16 shrink-0" />
            <p className="text-base font-semibold leading-snug">{author.name}</p>
          </div>
          {author.bio && (
            <p className="mb-3 line-clamp-3 text-sm text-muted-foreground">{author.bio}</p>
          )}
          <Link
            to={`/profile/${author.username ?? author.id}`}
            className="text-sm text-foreground underline underline-offset-4 hover:text-muted-foreground"
          >
            View profile →
          </Link>
        </div>
      )}
    </div>
  );
}

// ─── Author Card ───────────────────────────────────────────────────────────────
function AuthorCard({ author }: { author: DatasetAuthor }) {
  return (
    <div className="rounded-lg border border-[#e2e8f0] p-4">
      <div className="mb-3 flex items-center gap-3">
        <UserAvatar name={author.name} avatarUrl={author.avatarUrl} className="size-12 shrink-0" />
        <div>
          <p className="text-sm font-semibold text-[#0f172a]">{author.name}</p>
          <p className="text-xs text-[#64748b]">Data Publisher</p>
        </div>
      </div>
      {author.bio && (
        <p className="mb-3 text-xs leading-relaxed text-[#64748b]">{author.bio}</p>
      )}
      <Link
        to={`/profile/${author.username ?? author.id}`}
        className="text-sm font-medium text-[#0f172a] hover:underline underline-offset-4"
      >
        View Profile →
      </Link>
    </div>
  );
}

// ─── Skeleton ──────────────────────────────────────────────────────────────────
function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Skeleton className="mb-6 h-4 w-28" />
      <div className="flex gap-8">
        <div className="flex-1 space-y-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-px w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
        <div className="w-80 shrink-0 space-y-4">
          <Skeleton className="h-11 w-full rounded-full" />
          <div className="flex gap-2">
            <Skeleton className="h-10 flex-1 rounded-full" />
            <Skeleton className="h-10 flex-1 rounded-full" />
          </div>
          <Skeleton className="h-px w-full" />
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────────
export default function DatasetDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user: currentUser } = useAuthStore();
  const [dataset, setDataset] = useState<DatasetDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [isArchiving, setIsArchiving] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [showTagDrawer, setShowTagDrawer] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [isSavingTitle, setIsSavingTitle] = useState(false);

  const { upvoted, count: upvoteCount, toggleUpvote, isPending: isUpvotePending } = useUpvote(
    dataset?.id ?? '',
    dataset?.upvoteCount ?? 0,
    dataset?.hasUpvoted ?? false,
  );

  const { bookmarked, toggleBookmark, isPending: isBookmarkPending } = useBookmark(
    dataset?.id ?? '',
    dataset?.hasBookmarked ?? false,
  );

  useEffect(() => {
    if (!slug) return;
    setIsLoading(true);
    setNotFound(false);
    document.title = 'Loading... | KH DataHub';
    datasetsApi
      .get(slug)
      .then((d) => {
        setDataset(d);
        document.title = `${d.title} | KH DataHub`;
        // Strip HTML tags from description for the recent-list preview line
        const plain = d.description.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        pushRecentlyViewed({
          id: d.id,
          slug: d.slug,
          title: d.title,
          description: plain.length > 120 ? plain.slice(0, 117) + '…' : plain,
          fileFormat: d.fileFormat,
        });
      })
      .catch(() => {
        setNotFound(true);
        document.title = 'Dataset Not Found | KH DataHub';
      })
      .finally(() => setIsLoading(false));
  }, [slug]);

  const handleDownload = async () => {
    if (!dataset) return;
    setIsDownloading(true);
    setDownloadError('');
    try {
      const { url, fileName } = await datasetsApi.download(dataset.id);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      setDownloadError('Download failed. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!dataset || isArchiving) return;
    setIsArchiving(true);
    try {
      const isArchived = !!dataset.archivedAt;
      if (isArchived) {
        await datasetsApi.unarchive(dataset.id);
        setDataset((d) => d ? { ...d, archivedAt: null } : d);
        darkToast('Unarchived');
      } else {
        const result = await datasetsApi.archive(dataset.id);
        setDataset((d) => d ? { ...d, archivedAt: result.archivedAt } : d);
        darkToast('Dataset Archived');
      }
    } catch {
      // error is swallowed — button simply re-enables
    } finally {
      setIsArchiving(false);
    }
  };

  const handleSaveTitle = async () => {
    if (!dataset || !titleDraft.trim() || isSavingTitle) return;
    setIsSavingTitle(true);
    try {
      const updated = await datasetsApi.update(dataset.id, { title: titleDraft.trim() });
      setDataset((d) => d ? { ...d, title: updated.title, slug: updated.slug } : d);
      document.title = `${updated.title} | KH DataHub`;
      setIsEditingTitle(false);
    } catch {
      darkToast('Failed to update title');
    } finally {
      setIsSavingTitle(false);
    }
  };

  if (isLoading) return <DetailSkeleton />;

  if (notFound || !dataset) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-[#0f172a]">Dataset not found</p>
        <p className="mt-1 text-sm text-[#64748b]">
          This dataset may have been removed or made private.
        </p>
        <Link to="/datasets">
          <Button variant="outline" size="sm" className="mt-4">
            Back to datasets
          </Button>
        </Link>
      </div>
    );
  }

  const isOwner = currentUser?.id === dataset.userId;

  const createdDate = new Date(dataset.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Breadcrumb */}
      <Link
        to="/datasets"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-[#64748b] transition-colors hover:text-[#0f172a]"
      >
        <ArrowLeft className="size-3.5" />
        Datasets
      </Link>

      {/* Two-column layout */}
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        {/* ── Left: main content ── */}
        <div className="min-w-0 flex-1">
          {/* Badges row */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${CATEGORY_COLORS[dataset.category] ?? CATEGORY_COLORS.other}`}
            >
              {dataset.category}
            </span>
            <span className="inline-flex items-center rounded-full border border-[#e2e8f0] bg-white px-2.5 py-0.5 text-xs font-medium text-[#64748b]">
              {dataset.fileFormat.toUpperCase()}
            </span>
          </div>

          {/* Title + edit button */}
          <div className="mb-4">
            {isEditingTitle ? (
              <div className="flex flex-col gap-2">
                <input
                  autoFocus
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setIsEditingTitle(false);
                    if (e.key === 'Enter' && !isSavingTitle) handleSaveTitle();
                  }}
                  className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 text-2xl font-bold text-[#0f172a] outline-none focus:border-[#cbd5e1]"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => setIsEditingTitle(false)}
                    className="px-4 py-1.5 text-xs font-medium text-[#64748b] transition-colors hover:text-[#0f172a]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveTitle}
                    disabled={isSavingTitle || !titleDraft.trim()}
                    className="rounded-full bg-[#0f172a] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1e293b] disabled:opacity-50"
                  >
                    {isSavingTitle ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <h1 className="text-4xl font-bold leading-tight tracking-tight text-[#0f172a]">
                  {dataset.title}
                </h1>
                {isOwner && (
                  <button
                    onClick={() => { setTitleDraft(dataset.title); setIsEditingTitle(true); }}
                    className="mt-2 shrink-0"
                  >
                    <Button variant="outline" size="sm" className="gap-1.5">
                      <Pencil className="size-3.5" />
                      Edit
                    </Button>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Author row */}
          <div className="mb-5 flex flex-wrap items-center gap-3 text-sm text-[#64748b]">
            <AuthorPopover author={dataset.author} />
            <span className="flex items-center gap-1">
              <Calendar className="size-3.5" />
              {createdDate}
            </span>
            <span className="flex items-center gap-1">
              <Download className="size-3.5" />
              {dataset.downloadCount.toLocaleString()} downloads
            </span>
          </div>

          <hr className="mb-6 border-[#e2e8f0]" />

          {/* About Dataset */}
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0f172a]">About Dataset</h2>
            {isOwner && !isEditingDescription && (
              <button
                onClick={() => setIsEditingDescription(true)}
                className="flex items-center gap-1 rounded-full border border-[#e2e8f0] px-3 py-1 text-xs text-[#64748b] transition-colors hover:border-[#94a3b8] hover:text-[#0f172a]"
              >
                <Pencil className="size-3" />
                Edit
              </button>
            )}
          </div>

          {isEditingDescription ? (
            <div className="mb-8">
              <DescriptionEditor
                datasetId={dataset.id}
                initialContent={dataset.description}
                onSave={(html) => {
                  setDataset((d) => d ? { ...d, description: html } : d);
                  setIsEditingDescription(false);
                }}
                onCancel={() => setIsEditingDescription(false)}
              />
            </div>
          ) : dataset.description ? (
            <div
              className="mb-8 tiptap-content text-sm leading-relaxed text-[#64748b]"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(dataset.description) }}
            />
          ) : (
            <p className="mb-8 text-sm text-[#94a3b8] italic">No description yet.</p>
          )}

          {/* Data Preview */}
          <h2 className="mb-3 text-lg font-bold text-[#0f172a]">Data preview</h2>
          <DataPreviewSection dataset={dataset} onDownload={handleDownload} />

          {/* Versions */}
          <h2 className="mb-3 mt-10 text-lg font-bold text-[#0f172a]">Versions</h2>
          <div className="flex items-center justify-between rounded-lg border border-[#e2e8f0] px-4 py-3">
            <div>
              <p className="text-sm font-bold text-[#0f172a]">
                Version 1{' '}
                <span className="font-normal text-[#64748b]">(Current)</span>
              </p>
              <p className="mt-0.5 text-xs text-[#64748b]">{createdDate} · Initial release</p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-[#64748b]" />
          </div>

          {isOwner && (
            <Button variant="outline" size="sm" className="mt-3 gap-1.5">
              <Download className="size-3.5" />
              Upload new version
            </Button>
          )}
        </div>

        {/* ── Right: sticky sidebar ── */}
        <div className="w-full shrink-0 lg:sticky lg:top-6 lg:w-80">
          {/* Download button */}
          <Button
            onClick={handleDownload}
            disabled={isDownloading}
            className="mb-3 w-full gap-2 rounded-full bg-[#0f172a] py-2.5 text-sm font-semibold text-white hover:bg-[#1e293b]"
          >
            <Download className="size-4" />
            {isDownloading ? 'Preparing…' : 'Download'}
          </Button>

          {downloadError && (
            <p className="mb-3 text-xs text-red-600">{downloadError}</p>
          )}

          {/* Upvote + Bookmark side by side */}
          <div className="mb-4 flex gap-2">
            <Button
              variant="outline"
              onClick={toggleUpvote}
              disabled={isUpvotePending}
              className={`flex-1 gap-1.5 rounded-full border-[#e2e8f0] text-sm ${upvoted ? 'border-[#0f172a] bg-[#0f172a] text-white hover:bg-[#1e293b] hover:text-white' : ''}`}
            >
              <ArrowBigUp className={`size-4 transition-colors ${upvoted ? 'fill-white' : ''}`} />
              Upvote ({upvoteCount.toLocaleString()})
            </Button>
            <Button
              variant="outline"
              onClick={toggleBookmark}
              disabled={isBookmarkPending}
              className={`flex-1 gap-1.5 rounded-full border-[#e2e8f0] text-sm ${bookmarked ? 'border-[#0f172a] bg-[#0f172a] text-white hover:bg-[#1e293b] hover:text-white' : ''}`}
            >
              <Bookmark className={`size-4 ${bookmarked ? 'fill-white' : ''}`} />
              Bookmark
            </Button>
          </div>

          {isOwner && (
            <Button
              variant="outline"
              size="sm"
              disabled={isArchiving}
              onClick={handleArchiveToggle}
              className="mb-4 w-full gap-1.5"
            >
              <Archive className="size-3.5" />
              {isArchiving
                ? (dataset.archivedAt ? 'Unarchiving…' : 'Archiving…')
                : (dataset.archivedAt ? 'Unarchive' : 'Archive')}
            </Button>
          )}

          <hr className="mb-4 border-[#e2e8f0]" />

          {/* File metadata */}
          <div className="mb-4 grid grid-cols-2 gap-x-4 gap-y-4">
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-xs text-[#64748b]">
                <HardDrive className="size-3.5" />
                File size
              </div>
              <p className="text-sm text-[#0f172a]">{formatFileSize(dataset.fileSize)}</p>
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-xs text-[#64748b]">
                <Database className="size-3.5" />
                Rows
              </div>
              <p className="text-sm text-[#0f172a]">
                {dataset.rowCount !== null ? dataset.rowCount.toLocaleString() : '—'}
              </p>
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-xs text-[#64748b]">
                <Columns2 className="size-3.5" />
                Columns
              </div>
              <p className="text-sm text-[#0f172a]">
                {dataset.columnCount !== null ? String(dataset.columnCount) : '—'}
              </p>
            </div>
            <div />
            <div className="col-span-2">
              <div className="mb-1 flex items-center gap-1.5 text-xs text-[#64748b]">
                <FileText className="size-3.5" />
                File name
              </div>
              <p className="break-all text-sm text-[#0f172a]">{dataset.fileName}</p>
            </div>
          </div>

          <hr className="mb-4 border-[#e2e8f0]" />

          {/* Tags */}
          {(dataset.tags.length > 0 || isOwner) && (
            <>
              <p className="mb-2 text-sm font-bold text-[#0f172a]">Tags</p>
              <div className="mb-4 flex flex-wrap items-center gap-1.5">
                {dataset.tags.map((tag) => (
                  <Link key={tag} to={`/datasets?search=${encodeURIComponent(tag)}`}>
                    <span className="inline-flex cursor-pointer items-center rounded-full border border-[#e2e8f0] px-2.5 py-0.5 text-xs text-[#0f172a] transition-colors hover:border-[#0f172a]">
                      {tag}
                    </span>
                  </Link>
                ))}

                {isOwner && dataset.tags.length > 0 && (
                  <div className="group relative">
                    <button
                      onClick={() => setShowTagDrawer(true)}
                      className="flex items-center rounded-full p-1 text-[#94a3b8] transition-colors hover:text-[#0f172a]"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <div className="pointer-events-none absolute left-1/2 top-full z-10 mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-[#0f172a] px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
                      Edit tags
                    </div>
                  </div>
                )}

                {isOwner && dataset.tags.length === 0 && (
                  <button
                    onClick={() => setShowTagDrawer(true)}
                    className="inline-flex items-center rounded-full border border-[#e2e8f0] px-2.5 py-0.5 text-xs font-medium text-[#0f172a] transition-colors hover:border-[#0f172a]"
                  >
                    Add Tags
                  </button>
                )}
              </div>
              <hr className="mb-4 border-[#e2e8f0]" />
            </>
          )}

          {/* Author card */}
          <AuthorCard author={dataset.author} />
        </div>
      </div>

      <TagDrawer
        open={showTagDrawer}
        onClose={() => setShowTagDrawer(false)}
        value={dataset.tags}
        onChange={(newTags) => setDataset((d) => d ? { ...d, tags: newTags } : d)}
        datasetId={dataset.id}
      />
    </div>
  );
}

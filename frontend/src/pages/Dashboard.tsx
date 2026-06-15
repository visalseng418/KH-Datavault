import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Download,
  FileText,
  Globe,
  Lock,
  ChevronLeft,
  ChevronRight,
  Upload,
  Bookmark,
  AlertCircle,
  Trash2,
  Archive,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DashboardDatasetRow } from '@/components/dashboard/DashboardDatasetRow';
import { DashboardFilterBar } from '@/components/dashboard/DashboardFilterBar';
import { DatasetEllipsisMenu } from '@/components/datasets/DatasetEllipsisMenu';
import { darkToast } from '@/components/ui/dark-toast';
import { datasetsApi } from '@/api/datasets';
import { usersApi } from '@/api/users';
import { useAuthStore } from '@/store/auth.store';
import type { DashboardData, Dataset, PaginatedResponse } from '@/types/api.types';

const DATASETS_LIMIT = 20;
const BOOKMARKS_LIMIT = 12;

// --- Sub-components -----------------------------------------------------------

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className="size-4 text-muted-foreground" />
      </div>
      <p className="mt-2 text-2xl font-semibold text-foreground tabular-nums">
        {value.toLocaleString()}
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Skeleton className="mb-8 h-7 w-36" />
      <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
      <Skeleton className="mb-0 h-px w-full" />
      <div className="mb-6 flex gap-6 border-b border-border">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-[60px] rounded-none" />
        ))}
      </div>
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-[60px] rounded-none" />
      ))}
    </div>
  );
}

function PaginationBar({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
    .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('ellipsis');
      acc.push(p);
      return acc;
    }, []);

  return (
    <div className="mt-8 flex items-center justify-center gap-1">
      <Button
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className="gap-1"
      >
        <ChevronLeft className="size-4" /> Prev
      </Button>

      {pages.map((item, idx) =>
        item === 'ellipsis' ? (
          <span key={`e-${idx}`} className="px-1 text-sm text-muted-foreground">
            …
          </span>
        ) : (
          <Button
            key={item}
            variant={item === page ? 'default' : 'outline'}
            size="sm"
            onClick={() => onPageChange(item as number)}
            className="w-8"
          >
            {item}
          </Button>
        )
      )}

      <Button
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        className="gap-1"
      >
        Next <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

// --- SelectionBar -------------------------------------------------------------

function SelectionBar({
  count,
  total,
  tab,
  onSelectAll,
  onDeselectAll,
  onBulkAction,
  isActing,
}: {
  count: number;
  total: number;
  tab: 'datasets' | 'bookmarks';
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onBulkAction: () => void;
  isActing: boolean;
}) {
  const allSelected = total > 0 && count === total;

  return (
    <div className="mb-3 flex items-center justify-between px-1 py-2">
      <div className="flex items-center gap-3">
        <Checkbox
          checked={allSelected ? true : false}
          onCheckedChange={() => {
            if (allSelected) onDeselectAll();
            else onSelectAll();
          }}
          aria-label="Select all rows"
        />
        <span className="text-sm text-foreground">
          {count > 0 ? `${count} selected` : 'Select all'}
        </span>
      </div>
      <Button
        variant="ghost"
        size="sm"
        disabled={count === 0 || isActing}
        onClick={onBulkAction}
        className={`gap-1.5 ${count > 0 ? 'text-foreground hover:text-foreground' : 'text-muted-foreground'}`}
      >
        <Trash2 className="size-4" />
        {tab === 'bookmarks' && <span>Remove bookmarks</span>}
      </Button>
    </div>
  );
}

// --- Page ---------------------------------------------------------------------

export default function Dashboard() {
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => { document.title = 'Dashboard | KH DataHub'; }, []);

  const rawTab = searchParams.get('tab');
  const tab: 'datasets' | 'bookmarks' | 'archived' =
    rawTab === 'bookmarks' ? 'bookmarks' : rawTab === 'archived' ? 'archived' : 'datasets';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1'));

  // Filter state — read from URL
  const search = searchParams.get('search') ?? '';
  const category = searchParams.get('category') ?? '';
  const format = searchParams.get('format') ?? '';
  const tag = searchParams.get('tag') ?? '';
  const isPublic = searchParams.get('isPublic') ?? '';
  const sort = searchParams.get('sort') ?? 'recent';

  const hasActiveFilters = !!(search || category || format || tag || isPublic || sort !== 'recent');

  // Datasets state
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Bookmarks state
  const [bookmarksData, setBookmarksData] = useState<PaginatedResponse<Dataset> | null>(null);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [bookmarksError, setBookmarksError] = useState(false);
  const [removedBookmarkIds, setRemovedBookmarkIds] = useState<Set<string>>(new Set());

  // Archived state
  const [archivedData, setArchivedData] = useState<PaginatedResponse<Dataset> | null>(null);
  const [archivedLoading, setArchivedLoading] = useState(false);
  const [archivedError, setArchivedError] = useState(false);
  const [unarchivedIds, setUnarchivedIds] = useState<Set<string>>(new Set());

  // Multi-select state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isBulkActing, setIsBulkActing] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    usersApi
      .myDatasets(page, DATASETS_LIMIT, {
        search: search || undefined,
        category: category || undefined,
        format: format || undefined,
        tag: tag || undefined,
        isPublic: isPublic || undefined,
        sort,
      })
      .then(setData)
      .finally(() => setIsLoading(false));
  }, [page, search, category, format, tag, isPublic, sort]);

  useEffect(() => {
    if (tab !== 'bookmarks') return;
    setBookmarksLoading(true);
    setBookmarksError(false);
    setRemovedBookmarkIds(new Set());
    usersApi
      .myBookmarks(page, BOOKMARKS_LIMIT, {
        search: search || undefined,
        category: category || undefined,
        format: format || undefined,
        tag: tag || undefined,
        sort,
      })
      .then(setBookmarksData)
      .catch(() => setBookmarksError(true))
      .finally(() => setBookmarksLoading(false));
  }, [tab, page, search, category, format, tag, sort]);

  useEffect(() => {
    if (tab !== 'archived') return;
    setArchivedLoading(true);
    setArchivedError(false);
    setUnarchivedIds(new Set());
    usersApi
      .myArchivedDatasets(page)
      .then(setArchivedData)
      .catch(() => setArchivedError(true))
      .finally(() => setArchivedLoading(false));
  }, [tab, page]);

  const switchTab = (t: 'datasets' | 'bookmarks' | 'archived') => {
    // Clears all filter/page params — only tab is preserved
    setSearchParams({ tab: t, page: '1' });
    setSelectedIds(new Set());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goToPage = (p: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('page', String(p));
      return next;
    });
    setSelectedIds(new Set());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFilterChange = useCallback(
    (updates: Partial<{ search: string; format: string; isPublic: string; sort: string }>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, val] of Object.entries(updates)) {
          if (val) next.set(key, val);
          else next.delete(key);
        }
        next.set('page', '1');
        return next;
      });
    },
    [setSearchParams]
  );

  const clearFilters = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('search');
      next.delete('category');
      next.delete('format');
      next.delete('tag');
      next.delete('isPublic');
      next.delete('sort');
      next.set('page', '1');
      return next;
    });
  }, [setSearchParams]);

  const handleSelectRow = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    const ids = [...selectedIds];
    setIsDeleteModalOpen(false);
    setIsBulkActing(true);
    let deleted = 0, failed = 0;

    for (const id of ids) {
      try {
        await datasetsApi.remove(id);
        setData((prev) => {
          if (!prev) return prev;
          const removed = prev.datasets.data.find((d) => d.id === id);
          return {
            stats: {
              ...prev.stats,
              total: Math.max(0, prev.stats.total - 1),
              totalDownloads: Math.max(0, prev.stats.totalDownloads - (removed?.downloadCount ?? 0)),
              publicCount: removed?.isPublic
                ? Math.max(0, prev.stats.publicCount - 1)
                : prev.stats.publicCount,
              privateCount: removed?.isPublic === false
                ? Math.max(0, prev.stats.privateCount - 1)
                : prev.stats.privateCount,
            },
            datasets: {
              ...prev.datasets,
              data: prev.datasets.data.filter((d) => d.id !== id),
              total: Math.max(0, prev.datasets.total - 1),
            },
          };
        });
        deleted++;
      } catch {
        failed++;
      }
    }

    setSelectedIds(new Set());
    setIsBulkActing(false);

    if (failed === 0) {
      darkToast(`${deleted} dataset${deleted !== 1 ? 's' : ''} deleted`);
    } else {
      toast.error(`${deleted} deleted, ${failed} failed`);
    }
  };

  const handleBulkRemoveBookmarks = async () => {
    const ids = [...selectedIds];
    setIsBulkActing(true);

    // Optimistic removal
    setRemovedBookmarkIds((prev) => new Set([...prev, ...ids]));
    setBookmarksData((prev) =>
      prev ? { ...prev, total: Math.max(0, prev.total - ids.length) } : null
    );
    setSelectedIds(new Set());

    let removed = 0, failed = 0;
    const failedIds: string[] = [];

    for (const id of ids) {
      try {
        await datasetsApi.bookmark(id);
        removed++;
      } catch {
        failed++;
        failedIds.push(id);
      }
    }

    // Roll back any that failed
    if (failedIds.length > 0) {
      setRemovedBookmarkIds((prev) => {
        const next = new Set(prev);
        failedIds.forEach((id) => next.delete(id));
        return next;
      });
      setBookmarksData((prev) =>
        prev ? { ...prev, total: prev.total + failedIds.length } : null
      );
      toast.error(`${removed} removed, ${failed} failed`);
    } else {
      darkToast(`${ids.length} bookmark${ids.length !== 1 ? 's' : ''} removed`);
    }

    setIsBulkActing(false);
  };

  const handleRemoveBookmark = (datasetId: string) => {
    setRemovedBookmarkIds((prev) => new Set([...prev, datasetId]));
    setBookmarksData((prev) =>
      prev ? { ...prev, total: Math.max(0, prev.total - 1) } : null
    );
  };

  const retryBookmarks = () => {
    setBookmarksLoading(true);
    setBookmarksError(false);
    usersApi
      .myBookmarks(page, BOOKMARKS_LIMIT, {
        search: search || undefined,
        category: category || undefined,
        format: format || undefined,
        tag: tag || undefined,
        sort,
      })
      .then(setBookmarksData)
      .catch(() => setBookmarksError(true))
      .finally(() => setBookmarksLoading(false));
  };

  const handleVisibilityChange = useCallback((datasetId: string, newIsPublic: boolean) => {
    setData((prev) => {
      if (!prev) return prev;
      const dataset = prev.datasets.data.find((d) => d.id === datasetId);
      if (!dataset || dataset.isPublic === newIsPublic) return prev;
      return {
        ...prev,
        stats: {
          ...prev.stats,
          publicCount: newIsPublic
            ? prev.stats.publicCount + 1
            : Math.max(0, prev.stats.publicCount - 1),
          privateCount: newIsPublic
            ? Math.max(0, prev.stats.privateCount - 1)
            : prev.stats.privateCount + 1,
        },
        datasets: {
          ...prev.datasets,
          data: prev.datasets.data.map((d) =>
            d.id === datasetId ? { ...d, isPublic: newIsPublic } : d
          ),
        },
      };
    });
  }, []);

  const refetchDatasets = useCallback(() => {
    usersApi
      .myDatasets(page, DATASETS_LIMIT, {
        search: search || undefined,
        category: category || undefined,
        format: format || undefined,
        tag: tag || undefined,
        isPublic: isPublic || undefined,
        sort,
      })
      .then(setData);
  }, [page, search, category, format, tag, isPublic, sort]);

  const handleUnarchive = (datasetId: string) => {
    setUnarchivedIds((prev) => new Set([...prev, datasetId]));
    setArchivedData((prev) =>
      prev ? { ...prev, total: Math.max(0, prev.total - 1) } : null
    );
  };

  const retryArchived = () => {
    setArchivedLoading(true);
    setArchivedError(false);
    usersApi
      .myArchivedDatasets(page)
      .then(setArchivedData)
      .catch(() => setArchivedError(true))
      .finally(() => setArchivedLoading(false));
  };

  if (isLoading) return <DashboardSkeleton />;
  if (!data || !user) return null;

  const { stats, datasets: { data: rows, totalPages: datasetsTotalPages } } = data;
  const bookmarkRows = (bookmarksData?.data ?? []).filter(
    (d) => !removedBookmarkIds.has(d.id)
  );
  const bookmarksTotal = bookmarksData?.total ?? 0;
  const bookmarksTotalPages = bookmarksData?.totalPages ?? 1;

  const archivedRows = (archivedData?.data ?? []).filter((d) => !unarchivedIds.has(d.id));
  const archivedTotal = archivedData ? Math.max(0, archivedData.total - unarchivedIds.size) : null;
  const archivedTotalPages = archivedData?.totalPages ?? 1;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-xl font-semibold text-foreground">Dashboard</h1>

      {/* Stats — always visible */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Total Datasets" value={stats.total} icon={FileText} />
        <StatCard label="Total Downloads" value={stats.totalDownloads} icon={Download} />
        <StatCard label="Public" value={stats.publicCount} icon={Globe} />
        <StatCard label="Private" value={stats.privateCount} icon={Lock} />
      </div>

      {/* Filter bar — hidden on Archived tab */}
      {tab !== 'archived' && (
        <div className="mb-4">
          <DashboardFilterBar
            key={tab}
            tab={tab}
            search={search}
            category={category}
            format={format}
            tag={tag}
            isPublic={isPublic}
            sort={sort}
            hasActiveFilters={hasActiveFilters}
            onChange={handleFilterChange}
            onClear={clearFilters}
          />
        </div>
      )}

      <Separator className="mb-0" />

      {/* Tab switcher */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex">
          {(['datasets', 'bookmarks', 'archived'] as const).map((t) => (
            <button
              key={t}
              onClick={() => switchTab(t)}
              className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                tab === t
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {t === 'datasets'
                ? `Your Datasets (${stats.total})`
                : t === 'bookmarks'
                  ? `Bookmarks${bookmarksData ? ` (${bookmarksTotal})` : ''}`
                  : `Archived${archivedTotal !== null ? ` (${archivedTotal})` : ''}`}
            </button>
          ))}
        </div>

        {tab === 'datasets' && (
          <Link to="/upload">
            <Button size="sm" className="gap-1.5">
              <Upload className="size-3.5" />
              Upload
            </Button>
          </Link>
        )}
      </div>

      {/* Delete confirmation modal */}
      <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Delete {selectedIds.size} dataset{selectedIds.size !== 1 ? 's' : ''}?
            </DialogTitle>
            <DialogDescription>
              This will permanently delete the files and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleBulkDelete}
              disabled={isBulkActing}
            >
              {isBulkActing ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Your Datasets tab ── */}
      {tab === 'datasets' && (
        <>
          {rows.length === 0 ? (
            hasActiveFilters ? (
              <div className="py-16 text-center">
                <p className="mb-4 text-sm text-muted-foreground">No datasets match your search.</p>
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            ) : (
              <div className="py-16 text-center text-sm text-muted-foreground">
                No datasets yet.{' '}
                <Link to="/upload" className="text-foreground underline underline-offset-4">
                  Upload your first dataset
                </Link>
              </div>
            )
          ) : (
            <>
              <SelectionBar
                count={selectedIds.size}
                total={rows.length}
                tab="datasets"
                onSelectAll={() => setSelectedIds(new Set(rows.map((r) => r.id)))}
                onDeselectAll={() => setSelectedIds(new Set())}
                onBulkAction={() => setIsDeleteModalOpen(true)}
                isActing={isBulkActing}
              />
              <div className="divide-y divide-border rounded-lg border border-border">
                {rows.map((dataset) => (
                  <DashboardDatasetRow
                    key={dataset.id}
                    dataset={dataset}
                    isSelected={selectedIds.has(dataset.id)}
                    onSelect={handleSelectRow}
                    actions={
                      <DatasetEllipsisMenu
                        datasetId={dataset.id}
                        datasetSlug={dataset.slug}
                        hasBookmarked={dataset.hasBookmarked}
                        isPublic={dataset.isPublic}
                        onVisibilityChange={(v) => handleVisibilityChange(dataset.id, v)}
                        onVisibilitySuccess={refetchDatasets}
                        showEdit
                        align="end"
                      />
                    }
                  />
                ))}
              </div>
            </>
          )}

          <PaginationBar
            page={page}
            totalPages={datasetsTotalPages}
            onPageChange={goToPage}
          />
        </>
      )}

      {/* ── Bookmarks tab ── */}
      {tab === 'bookmarks' && (
        <>
          {bookmarksLoading ? (
            <RowsSkeleton />
          ) : bookmarksError ? (
            <div className="py-16 text-center">
              <AlertCircle className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="mb-4 text-sm text-muted-foreground">Failed to load bookmarks.</p>
              <Button variant="outline" size="sm" onClick={retryBookmarks}>
                Retry
              </Button>
            </div>
          ) : bookmarkRows.length === 0 ? (
            hasActiveFilters ? (
              <div className="py-16 text-center">
                <p className="mb-4 text-sm text-muted-foreground">No bookmarks match your search.</p>
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            ) : (
              <div className="py-16 text-center">
                <Bookmark className="mx-auto mb-3 size-8 text-muted-foreground" />
                <p className="mb-1 text-sm font-medium text-foreground">No bookmarks yet</p>
                <p className="mb-5 text-xs text-muted-foreground">
                  Save datasets you want to revisit later.
                </p>
                <Link to="/datasets">
                  <Button variant="outline" size="sm">
                    Browse datasets
                  </Button>
                </Link>
              </div>
            )
          ) : (
            <>
              <SelectionBar
                count={selectedIds.size}
                total={bookmarkRows.length}
                tab="bookmarks"
                onSelectAll={() => setSelectedIds(new Set(bookmarkRows.map((r) => r.id)))}
                onDeselectAll={() => setSelectedIds(new Set())}
                onBulkAction={handleBulkRemoveBookmarks}
                isActing={isBulkActing}
              />
              <div className="divide-y divide-border rounded-lg border border-border">
                {bookmarkRows.map((dataset) => (
                  <DashboardDatasetRow
                    key={dataset.id}
                    dataset={dataset}
                    isSelected={selectedIds.has(dataset.id)}
                    onSelect={handleSelectRow}
                    actions={
                      <DatasetEllipsisMenu
                        datasetId={dataset.id}
                        hasBookmarked={true}
                        onRemoveBookmark={() => handleRemoveBookmark(dataset.id)}
                        align="end"
                      />
                    }
                  />
                ))}
              </div>
            </>
          )}

          {!bookmarksLoading && !bookmarksError && (
            <PaginationBar
              page={page}
              totalPages={bookmarksTotalPages}
              onPageChange={goToPage}
            />
          )}
        </>
      )}

      {/* ── Archived tab ── */}
      {tab === 'archived' && (
        <>
          {archivedLoading ? (
            <RowsSkeleton />
          ) : archivedError ? (
            <div className="py-16 text-center">
              <AlertCircle className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="mb-4 text-sm text-muted-foreground">Failed to load archived datasets.</p>
              <Button variant="outline" size="sm" onClick={retryArchived}>
                Retry
              </Button>
            </div>
          ) : archivedRows.length === 0 ? (
            <div className="py-16 text-center">
              <Archive className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="mb-1 text-sm font-medium text-foreground">No archived datasets</p>
              <p className="text-xs text-muted-foreground">
                Datasets you archive will appear here.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-border rounded-lg border border-border">
                {archivedRows.map((dataset) => (
                  <DashboardDatasetRow
                    key={dataset.id}
                    dataset={dataset}
                    showCheckbox={false}
                    isSelected={false}
                    onSelect={() => {}}
                    actions={
                      <DatasetEllipsisMenu
                        datasetId={dataset.id}
                        hasBookmarked={dataset.hasBookmarked}
                        showArchived
                        onUnarchive={() => handleUnarchive(dataset.id)}
                        align="end"
                      />
                    }
                  />
                ))}
              </div>

              <PaginationBar
                page={page}
                totalPages={archivedTotalPages}
                onPageChange={goToPage}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatasetCard, DatasetCardSkeleton } from '@/components/datasets/DatasetCard';
import { datasetsApi } from '@/api/datasets';
import type { Dataset } from '@/types/api.types';

const CATEGORIES = [
  'economics', 'health', 'education', 'environment',
  'population', 'infrastructure', 'agriculture', 'other',
] as const;

const FORMATS = ['csv', 'json', 'xlsx', 'parquet', 'zip'] as const;

const SORT_OPTIONS = [
  { value: 'recent', label: 'Most recent' },
  { value: 'popular', label: 'Most popular' },
  { value: 'relevance', label: 'Relevance' },
] as const;

const filterSelectClass =
  'h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none ' +
  'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 ' +
  'text-foreground disabled:opacity-50 cursor-pointer';

export default function Datasets() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read current filter state from URL
  const urlSearch = searchParams.get('search') ?? '';
  const category = searchParams.get('category') ?? '';
  const format = searchParams.get('format') ?? '';
  const sort = (searchParams.get('sort') ?? 'recent') as 'recent' | 'popular' | 'relevance';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1'));

  // Local search input — debounced before writing to URL
  const [searchInput, setSearchInput] = useState(urlSearch);

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const LIMIT = 12;

  const updateParam = useCallback(
    (key: string, value: string) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (value) {
          next.set(key, value);
        } else {
          next.delete(key);
        }
        // Reset to page 1 whenever a filter changes
        if (key !== 'page') next.delete('page');
        return next;
      });
    },
    [setSearchParams]
  );

  // Debounce search input → URL
  useEffect(() => {
    const timer = setTimeout(() => {
      updateParam('search', searchInput);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, updateParam]);

  // Sync URL search param back to input when navigating (e.g. from hero search)
  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  // Fetch on any filter/page change
  useEffect(() => {
    setIsLoading(true);
    datasetsApi
      .list({
        search: urlSearch || undefined,
        category: category || undefined,
        format: format || undefined,
        sort,
        page,
        limit: LIMIT,
      })
      .then((res) => {
        setDatasets(res.data);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .catch(() => {
        setDatasets([]);
        setTotal(0);
        setTotalPages(0);
      })
      .finally(() => setIsLoading(false));
  }, [urlSearch, category, format, sort, page]);

  const hasActiveFilters = !!(urlSearch || category || format);

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Datasets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Browse and download open datasets about Cambodia
        </p>
      </div>

      {/* Filter bar */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {/* Search */}
        <div className="relative flex-1 min-w-48">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search datasets…"
            className="pl-9 h-8 text-sm"
          />
        </div>

        {/* Category */}
        <select
          value={category}
          onChange={(e) => updateParam('category', e.target.value)}
          className={filterSelectClass}
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c} className="capitalize">{c.charAt(0).toUpperCase() + c.slice(1)}</option>
          ))}
        </select>

        {/* Format */}
        <select
          value={format}
          onChange={(e) => updateParam('format', e.target.value)}
          className={filterSelectClass}
        >
          <option value="">All formats</option>
          {FORMATS.map((f) => (
            <option key={f} value={f}>{f.toUpperCase()}</option>
          ))}
        </select>

        {/* Sort */}
        <select
          value={sort}
          onChange={(e) => updateParam('sort', e.target.value)}
          className={filterSelectClass}
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        {/* Clear filters */}
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1 text-muted-foreground">
            <X className="size-3.5" />
            Clear
          </Button>
        )}
      </div>

      {/* Result count */}
      {!isLoading && (
        <p className="mb-4 text-sm text-muted-foreground">
          {total === 0
            ? 'No datasets found'
            : `${total} dataset${total === 1 ? '' : 's'}`}
        </p>
      )}

      {/* Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading
          ? Array.from({ length: LIMIT }).map((_, i) => <DatasetCardSkeleton key={i} />)
          : datasets.map((d) => <DatasetCard key={d.id} dataset={d} />)}
      </div>

      {/* Empty state */}
      {!isLoading && datasets.length === 0 && (
        <div className="py-20 text-center">
          <p className="text-sm text-muted-foreground">
            No datasets match your filters.{' '}
            <button onClick={clearFilters} className="underline underline-offset-2 hover:text-foreground">
              Clear filters
            </button>
          </p>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => updateParam('page', String(page - 1))}
            className="gap-1"
          >
            <ChevronLeft className="size-4" /> Prev
          </Button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
            .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
              if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('ellipsis');
              acc.push(p);
              return acc;
            }, [])
            .map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`ellipsis-${idx}`} className="px-1 text-sm text-muted-foreground">…</span>
              ) : (
                <Button
                  key={item}
                  variant={item === page ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => updateParam('page', String(item))}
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
            onClick={() => updateParam('page', String(page + 1))}
            className="gap-1"
          >
            Next <ChevronRight className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

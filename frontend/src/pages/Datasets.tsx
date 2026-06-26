import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, SlidersHorizontal, Plus } from 'lucide-react';
import { SearchDropdown } from '@/components/search/SearchDropdown';
import { DatasetCard, DatasetCardSkeleton } from '@/components/datasets/DatasetCard';
import { datasetsApi } from '@/api/datasets';
import { pushRecentQuery } from '@/lib/recent-storage';
import type { Dataset } from '@/types/api.types';
import { DATASET_CATEGORIES, FILE_FORMATS } from '@shared/types/dataset.types';

const CATEGORIES = DATASET_CATEGORIES;
const FORMATS = FILE_FORMATS;

const SORT_OPTIONS = [
  { value: 'recent', label: 'Most recent' },
  { value: 'popular', label: 'Most popular' },
  { value: 'relevance', label: 'Relevance' },
] as const;


export default function Datasets() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => { document.title = 'Datasets | KH DataHub'; }, []);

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

  // Quick-filter category chips, computed from DB on the backend and cached.
  const [popularCategories, setPopularCategories] = useState<string[]>([]);
  useEffect(() => {
    datasetsApi
      .popularCategories()
      .then(({ categories }) => setPopularCategories(categories.map((c) => c.category)))
      .catch(() => setPopularCategories([]));
  }, []);

  // Filter modal — draft state so selections only commit when Apply is pressed
  const [filterOpen, setFilterOpen] = useState(false);
  useEffect(() => {
    document.body.style.overflow = filterOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [filterOpen]);
  const [draftCategory, setDraftCategory] = useState(category);
  const [draftFormat, setDraftFormat] = useState(format);
  const [draftSort, setDraftSort] = useState(sort);

  // Sync draft from URL whenever the modal opens
  useEffect(() => {
    if (filterOpen) {
      setDraftCategory(category);
      setDraftFormat(format);
      setDraftSort(sort);
    }
  }, [filterOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyFilters = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (draftCategory) next.set('category', draftCategory); else next.delete('category');
      if (draftFormat) next.set('format', draftFormat); else next.delete('format');
      if (draftSort !== 'recent') next.set('sort', draftSort); else next.delete('sort');
      next.delete('page');
      return next;
    });
    setFilterOpen(false);
  };

  const clearDraft = () => {
    setDraftCategory('');
    setDraftFormat('');
    setDraftSort('recent');
    // Apply the cleared state immediately and close
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('category');
      next.delete('format');
      next.delete('sort');
      next.delete('page');
      return next;
    });
    setFilterOpen(false);
  };

  const activeFilterCount = [category, format, sort !== 'recent' ? sort : ''].filter(Boolean).length;

  const LIMIT = 9;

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

  // Debounce search input → URL, but only when the input actually differs from the URL.
  // Without this guard the effect re-fires whenever updateParam is recreated (React Router
  // rebuild on every render), which calls updateParam('search', '') 400 ms after any
  // navigation and strips the `page` param, bouncing the user back to page 1.
  useEffect(() => {
    if (searchInput === urlSearch) return;
    const timer = setTimeout(() => {
      updateParam('search', searchInput);
      if (searchInput.trim()) pushRecentQuery(searchInput.trim());
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, urlSearch, updateParam]);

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

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Datasets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Browse and download open datasets about Cambodia
        </p>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/upload')}
            className="flex items-center gap-1 rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background transition-colors hover:bg-foreground/85"
          >
            <Plus className="size-3.5" />
            New Dataset
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="rounded-full border border-[#e5e7eb] px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-[#f9fafb]"
          >
            Your Work
          </button>
        </div>
      </div>

      {/* Search + Filters bar — wrapper is relative so the popup anchors to it */}
      <div className="relative mb-6">
        <div className="flex items-center rounded-full border border-[#e5e7eb] bg-white">
          <SearchDropdown
            value={searchInput}
            onChange={setSearchInput}
            onSubmit={(q) => {
              setSearchInput(q);
              updateParam('search', q);
              pushRecentQuery(q);
            }}
            placeholder="Search datasets…"
            noInputBorder
            className="flex-1 min-w-0"
          />
          <div className="h-5 w-px shrink-0 bg-[#e5e7eb]" />
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-r-full px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-[#f9fafb]"
          >
            <SlidersHorizontal className="size-4 text-foreground" />
            Filters
            {activeFilterCount > 0 && (
              <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-[10px] font-bold text-background">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Filter popup — anchored below the search bar, right-aligned */}
        <>
          <div
            className={`fixed inset-0 z-10 transition-opacity duration-200 ${filterOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}`}
            onClick={() => setFilterOpen(false)}
          />
          <div className={`absolute right-0 top-full z-20 mt-2 flex w-[440px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl bg-white shadow-xl transition-all duration-200 ${filterOpen ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 -translate-y-2 pointer-events-none'}`}>
            <div className="p-6">

              {/* CATEGORY */}
              <section className="mb-6">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Category
                </h3>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => {
                    const active = draftCategory === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setDraftCategory(active ? '' : c)}
                        className={`rounded-full px-3 py-1.5 text-sm capitalize transition-colors ${
                          active
                            ? 'bg-[#e5e7eb] font-semibold text-foreground'
                            : 'border border-[#e5e7eb] text-foreground hover:border-foreground'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* FILE TYPES */}
              <section className="mb-6">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  File Types
                </h3>
                <div className="flex flex-wrap gap-2">
                  {FORMATS.map((f) => {
                    const active = draftFormat === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setDraftFormat(active ? '' : f)}
                        className={`rounded-full px-3 py-1.5 text-sm uppercase transition-colors ${
                          active
                            ? 'bg-[#e5e7eb] font-semibold text-foreground'
                            : 'border border-[#e5e7eb] text-foreground hover:border-foreground'
                        }`}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* SORT BY */}
              <section>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Sort By
                </h3>
                <div className="flex flex-wrap gap-2">
                  {SORT_OPTIONS.map((o) => {
                    const active = draftSort === o.value;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        onClick={() => setDraftSort(o.value)}
                        className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                          active
                            ? 'bg-[#e5e7eb] font-semibold text-foreground'
                            : 'border border-[#e5e7eb] text-foreground hover:border-foreground'
                        }`}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-[#e5e7eb] px-6 py-4">
              <button
                type="button"
                onClick={clearDraft}
                className="rounded-full px-6 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-[#e5e7eb]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={applyFilters}
                className="rounded-full bg-foreground px-7 py-2 text-sm font-semibold text-background transition-colors hover:bg-foreground/90"
              >
                Apply
              </button>
            </div>
          </div>
        </>
      </div>

      {/* Quick-filter category chips — driven by /api/datasets/categories/popular */}
      <div className="mb-2 text-xs font-medium text-muted-foreground">Popular categories</div>
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => updateParam('category', '')}
          className={`rounded-full px-3 py-1 text-xs transition-colors ${
            category === ''
              ? 'bg-[#d1d5db] font-bold text-foreground'
              : 'border border-border text-foreground hover:border-foreground'
          }`}
        >
          All datasets
        </button>
        {popularCategories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => updateParam('category', c)}
            className={`rounded-full px-3 py-1 text-xs capitalize transition-colors ${
              category === c
                ? 'bg-[#d1d5db] font-bold text-foreground'
                : 'border border-border text-foreground hover:border-foreground'
            }`}
          >
            {c}
          </button>
        ))}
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
        <div className="mt-10 flex items-center justify-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => updateParam('page', String(page - 1))}
            className="flex size-8 items-center justify-center rounded-full text-foreground transition-colors hover:bg-[#f3f4f6] disabled:opacity-30"
          >
            <ChevronLeft className="size-4" />
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
            .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
              if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('ellipsis');
              acc.push(p);
              return acc;
            }, [])
            .map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`ellipsis-${idx}`} className="flex size-8 items-center justify-center text-sm text-muted-foreground">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => updateParam('page', String(item))}
                  className={`flex size-8 items-center justify-center rounded-full text-sm transition-colors ${
                    item === page
                      ? 'bg-foreground font-semibold text-background'
                      : 'text-foreground hover:bg-[#f3f4f6]'
                  }`}
                >
                  {item}
                </button>
              )
            )}

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => updateParam('page', String(page + 1))}
            className="flex size-8 items-center justify-center rounded-full text-foreground transition-colors hover:bg-[#f3f4f6] disabled:opacity-30"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

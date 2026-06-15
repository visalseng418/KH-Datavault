import { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, X, History, FileText } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { datasetsApi } from '@/api/datasets';
import {
  getRecentQueries,
  pushRecentQuery,
  removeRecentQuery,
  clearRecentQueries,
  getRecentlyViewed,
  type RecentDataset,
} from '@/lib/recent-storage';

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (v: string) => void;
  placeholder?: string;
  className?: string;
  noInputBorder?: boolean;
}

interface PopularTag {
  tag: string;
  count: number;
}

const SUGGEST_DEBOUNCE_MS = 150;

export function SearchDropdown({ value, onChange, onSubmit, placeholder, className, noInputBorder }: Props) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [popularTags, setPopularTags] = useState<PopularTag[]>([]);
  const [recentQueries, setRecentQueries] = useState<string[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<RecentDataset[]>([]);
  const [highlight, setHighlight] = useState(-1);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Refresh recents from localStorage whenever the dropdown opens — picks up
  // entries pushed by other pages (DatasetDetail, etc.) without prop drilling.
  useEffect(() => {
    if (!open) return;
    setRecentQueries(getRecentQueries());
    setRecentlyViewed(getRecentlyViewed());
  }, [open]);

  // Popular tags fetched once on first open.
  useEffect(() => {
    if (!open || popularTags.length > 0) return;
    datasetsApi
      .popularTags()
      .then(({ tags }) => setPopularTags(tags.slice(0, 8)))
      .catch(() => {});
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced suggest fetch — only fires when the user is actively typing.
  useEffect(() => {
    const q = value.trim();
    if (!open || q.length === 0) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      datasetsApi
        .suggest(q, 8)
        .then(({ suggestions }) => setSuggestions(suggestions))
        .catch(() => setSuggestions([]));
    }, SUGGEST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value, open]);

  // Close on click outside.
  useEffect(() => {
    if (!open) return;
    const handle = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setHighlight(-1);
      }
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [open]);

  const typing = value.trim().length > 0;

  // Flat list of items the user can navigate with arrow keys. Order mirrors
  // the rendered panel so highlight index lines up visually.
  const navigableItems: { kind: 'query' | 'tag'; value: string }[] = useMemo(() => {
    if (typing) {
      return suggestions.map((s) => ({ kind: 'query' as const, value: s }));
    }
    return [
      ...recentQueries.map((q) => ({ kind: 'query' as const, value: q })),
      ...popularTags.map((t) => ({ kind: 'tag' as const, value: t.tag })),
    ];
  }, [typing, suggestions, recentQueries, popularTags]);

  const submit = (q: string) => {
    pushRecentQuery(q);
    setRecentQueries(getRecentQueries());
    setOpen(false);
    setHighlight(-1);
    onSubmit(q);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHighlight((h) => Math.min(h + 1, navigableItems.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = highlight >= 0 ? navigableItems[highlight]?.value : value;
      if (picked) submit(picked);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setHighlight(-1);
    }
  };

  const removeRecent = (e: React.MouseEvent, query: string) => {
    e.stopPropagation();
    removeRecentQuery(query);
    setRecentQueries(getRecentQueries());
  };

  return (
    <div ref={wrapperRef} className={`relative ${className ?? ''}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground" />
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setHighlight(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder ?? 'Search datasets…'}
        className={`pl-9 h-8 text-sm ${noInputBorder ? 'border-0 shadow-none focus-visible:ring-0 focus-visible:border-0 bg-transparent' : ''}`}
      />
      {value && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => { onChange(''); inputRef.current?.focus(); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Clear search"
        >
          <X className="size-3.5" />
        </button>
      )}

      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
          {typing ? (
            <SuggestionsPanel
              suggestions={suggestions}
              highlight={highlight}
              onPick={submit}
              onHover={setHighlight}
              query={value}
            />
          ) : (
            <DefaultPanel
              recentQueries={recentQueries}
              recentlyViewed={recentlyViewed}
              popularTags={popularTags}
              highlight={highlight}
              onPickQuery={submit}
              onHover={setHighlight}
              onRemoveRecent={removeRecent}
              onClearRecents={() => { clearRecentQueries(); setRecentQueries([]); }}
              onPickDataset={() => { setOpen(false); setHighlight(-1); }}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Panels ────────────────────────────────────────────────────────────────────

function SectionHeader({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between px-4 pb-2 pt-3">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {children}
      </span>
      {action}
    </div>
  );
}

function SuggestionsPanel({
  suggestions,
  highlight,
  onPick,
  onHover,
  query,
}: {
  suggestions: string[];
  highlight: number;
  onPick: (q: string) => void;
  onHover: (i: number) => void;
  query: string;
}) {
  if (suggestions.length === 0) {
    return (
      <div className="px-4 py-4 text-sm text-muted-foreground">
        Press Enter to search for &ldquo;{query}&rdquo;
      </div>
    );
  }
  return (
    <div className="py-1">
      {suggestions.map((s, i) => (
        <button
          key={s}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(s)}
          onMouseEnter={() => onHover(i)}
          className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors ${
            highlight === i ? 'bg-muted' : 'hover:bg-muted/60'
          }`}
        >
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{s}</span>
        </button>
      ))}
    </div>
  );
}

function DefaultPanel({
  recentQueries,
  recentlyViewed,
  popularTags,
  highlight,
  onPickQuery,
  onHover,
  onRemoveRecent,
  onClearRecents,
  onPickDataset,
}: {
  recentQueries: string[];
  recentlyViewed: RecentDataset[];
  popularTags: PopularTag[];
  highlight: number;
  onPickQuery: (q: string) => void;
  onHover: (i: number) => void;
  onRemoveRecent: (e: React.MouseEvent, q: string) => void;
  onClearRecents: () => void;
  onPickDataset: () => void;
}) {
  const hasRecents = recentQueries.length > 0;
  const hasViewed = recentlyViewed.length > 0;
  const hasTags = popularTags.length > 0;

  if (!hasRecents && !hasViewed && !hasTags) {
    return (
      <div className="px-4 py-4 text-sm text-muted-foreground">
        Start typing to search datasets.
      </div>
    );
  }

  return (
    <div className="max-h-[480px] overflow-y-auto pb-2">
      {hasRecents && (
        <>
          <SectionHeader
            action={
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onClearRecents}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Clear
              </button>
            }
          >
            Recent Queries
          </SectionHeader>
          <div>
            {recentQueries.map((q, i) => (
              <button
                key={q}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onPickQuery(q)}
                onMouseEnter={() => onHover(i)}
                className={`group flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors ${
                  highlight === i ? 'bg-muted' : 'hover:bg-muted/60'
                }`}
              >
                <History className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate">{q}</span>
                <span
                  role="button"
                  tabIndex={-1}
                  onClick={(e) => onRemoveRecent(e, q)}
                  className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground group-hover:opacity-100"
                  aria-label={`Remove ${q}`}
                >
                  <X className="size-3.5" />
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {hasViewed && (
        <>
          <SectionHeader>Recently Viewed</SectionHeader>
          <div>
            {recentlyViewed.map((d) => (
              <Link
                key={d.id}
                to={`/datasets/${d.slug}`}
                onClick={onPickDataset}
                className="flex items-start gap-3 px-4 py-2 text-sm transition-colors hover:bg-muted/60"
              >
                <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{d.title}</p>
                  {d.description && (
                    <p className="truncate text-xs text-muted-foreground">{d.description}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}

      {hasTags && (
        <>
          <SectionHeader>Related Tags</SectionHeader>
          <div className="flex flex-wrap gap-1.5 px-4 pb-2">
            {popularTags.map((t, i) => {
              const idx = recentQueries.length + i;
              return (
                <button
                  key={t.tag}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onPickQuery(t.tag)}
                  onMouseEnter={() => onHover(idx)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                    highlight === idx
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border text-foreground hover:border-foreground/50'
                  }`}
                >
                  {t.tag}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

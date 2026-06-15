import { useState, useEffect } from 'react';
import { Search, Tag, X, ChevronDown } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

// ── Shared option types ────────────────────────────────────────────────────────

const CATEGORIES = [
  'economics', 'health', 'education', 'environment',
  'population', 'infrastructure', 'agriculture', 'other',
] as const;

const FORMATS = ['csv', 'json', 'xlsx', 'parquet', 'zip'] as const;

const SORT_OPTIONS = [
  { value: 'recent', label: 'Most recent' },
  { value: 'downloads', label: 'Most downloaded' },
  { value: 'upvotes', label: 'Most upvoted' },
] as const;

// ── FilterDropdown ─────────────────────────────────────────────────────────────

interface FilterDropdownOption {
  value: string;
  label: string;
}

interface FilterDropdownProps {
  /** Label shown when no option is selected (default state). */
  label: string;
  value: string;
  /** Value considered the default — no active styling when value === defaultValue. */
  defaultValue?: string;
  options: FilterDropdownOption[];
  onChange: (value: string) => void;
  /** Clicking the currently selected option resets to defaultValue. */
  deselectable?: boolean;
}

function FilterDropdown({
  label,
  value,
  defaultValue = '',
  options,
  onChange,
  deselectable = false,
}: FilterDropdownProps) {
  const isActive = value !== defaultValue;
  const selectedLabel = isActive
    ? (options.find((o) => o.value === value)?.label ?? label)
    : label;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'group inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isActive
            ? 'border-foreground font-medium text-foreground hover:bg-accent/50'
            : 'border-input text-foreground hover:bg-accent'
        )}
      >
        {selectedLabel}
        <ChevronDown className="size-3.5 text-muted-foreground transition-transform duration-150 group-data-[popup-open]:rotate-180" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="min-w-[160px] p-1">
        {options.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() =>
              onChange(deselectable && value === option.value ? defaultValue : option.value)
            }
            className={cn(
              'rounded-md px-3 py-2 text-sm cursor-pointer',
              value === option.value
                ? 'bg-accent text-foreground'
                : 'text-foreground'
            )}
          >
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Public types ──────────────────────────────────────────────────────────────

export interface FilterValues {
  search: string;
  category: string;
  format: string;
  tag: string;
  isPublic: string;
  sort: string;
}

interface Props extends FilterValues {
  tab: 'datasets' | 'bookmarks';
  hasActiveFilters: boolean;
  onChange: (updates: Partial<FilterValues>) => void;
  onClear: () => void;
}

// ── DashboardFilterBar ─────────────────────────────────────────────────────────

export function DashboardFilterBar({
  tab,
  search,
  category,
  format,
  tag,
  isPublic,
  sort,
  hasActiveFilters,
  onChange,
  onClear,
}: Props) {
  const [searchInput, setSearchInput] = useState(search);
  const [tagInput, setTagInput] = useState(tag);

  useEffect(() => { setSearchInput(search); }, [search]);
  useEffect(() => { setTagInput(tag); }, [tag]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== search) onChange({ search: searchInput });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (tagInput !== tag) onChange({ tag: tagInput });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagInput]);

  return (
    <div className="flex flex-col gap-2">
      {/* Row 1 — full-width search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder={tab === 'datasets' ? 'Search your datasets...' : 'Search your bookmarks...'}
          className="h-9 rounded-full pl-9 text-sm"
        />
      </div>

      {/* Row 2 — filters left, sort far right */}
      <div className="flex items-center justify-between gap-2">
        {/* Left: filter dropdowns */}
        <div className="flex flex-wrap items-center gap-2">
          <FilterDropdown
            label="All categories"
            value={category}
            options={CATEGORIES.map((c) => ({
              value: c,
              label: c.charAt(0).toUpperCase() + c.slice(1),
            }))}
            onChange={(v) => onChange({ category: v })}
            deselectable
          />

          <FilterDropdown
            label="All types"
            value={format}
            options={FORMATS.map((f) => ({ value: f, label: f.toUpperCase() }))}
            onChange={(v) => onChange({ format: v })}
            deselectable
          />

          {/* Tag text input — styled as a pill to match the other filters */}
          <div className="relative">
            <Tag className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="Filter by tag..."
              className={cn(
                'h-8 w-[155px] rounded-full pl-8 text-sm',
                tagInput && 'border-foreground font-medium'
              )}
            />
          </div>

          {tab === 'datasets' && (
            <FilterDropdown
              label="All Visibility"
              value={isPublic}
              options={[
                { value: 'true', label: 'Public' },
                { value: 'false', label: 'Private' },
              ]}
              onChange={(v) => onChange({ isPublic: v })}
              deselectable
            />
          )}

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClear}
              className="gap-1 text-muted-foreground"
            >
              <X className="size-3.5" />
              Clear
            </Button>
          )}
        </div>

        {/* Right: sort */}
        <FilterDropdown
          label="Most recent"
          value={sort}
          defaultValue="recent"
          options={[...SORT_OPTIONS]}
          onChange={(v) => onChange({ sort: v })}
        />
      </div>
    </div>
  );
}

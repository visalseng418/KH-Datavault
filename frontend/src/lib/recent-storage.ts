/**
 * Lightweight localStorage helpers for recent search queries and recently
 * viewed datasets. Used by the search dropdown to surface a "you recently…"
 * panel à la Kaggle.
 *
 * Quotas are intentionally tiny — these lists are UX hints, not history.
 * Failures (private mode, full quota) are swallowed; an empty list is fine.
 */

const KEY_QUERIES = 'kh:recent-queries';
const KEY_VIEWED = 'kh:recently-viewed';

const MAX_QUERIES = 5;
const MAX_VIEWED = 5;

export interface RecentDataset {
  id: string;
  slug: string;
  title: string;
  description?: string;
  fileFormat?: string;
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode / quota exceeded — fine, recents are non-critical
  }
}

// ── Recent search queries ────────────────────────────────────────────────────

export function getRecentQueries(): string[] {
  return readJSON<string[]>(KEY_QUERIES, []);
}

export function pushRecentQuery(query: string): void {
  const trimmed = query.trim();
  if (!trimmed) return;
  const lower = trimmed.toLowerCase();
  const existing = getRecentQueries().filter((q) => q.toLowerCase() !== lower);
  const next = [trimmed, ...existing].slice(0, MAX_QUERIES);
  writeJSON(KEY_QUERIES, next);
}

export function removeRecentQuery(query: string): void {
  const lower = query.toLowerCase();
  writeJSON(KEY_QUERIES, getRecentQueries().filter((q) => q.toLowerCase() !== lower));
}

export function clearRecentQueries(): void {
  writeJSON(KEY_QUERIES, []);
}

// ── Recently viewed datasets ─────────────────────────────────────────────────

export function getRecentlyViewed(): RecentDataset[] {
  return readJSON<RecentDataset[]>(KEY_VIEWED, []);
}

export function pushRecentlyViewed(dataset: RecentDataset): void {
  const existing = getRecentlyViewed().filter((d) => d.id !== dataset.id);
  const next = [dataset, ...existing].slice(0, MAX_VIEWED);
  writeJSON(KEY_VIEWED, next);
}

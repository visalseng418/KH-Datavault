/**
 * In-memory autocomplete index for dataset titles and tags.
 *
 * Backed by a Trie — see utils/trie.ts. Built once at process start from all
 * public, non-archived datasets, then kept in sync by the service layer on
 * upload / update / delete / archive mutations.
 *
 * Lives in-process: rebuilds on every restart (one query). Not shared across
 * instances — when this app horizontally scales, swap to Redis Sorted Sets
 * with the ZRANGEBYLEX prefix-completion pattern.
 */

import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@config/database/db';
import { datasets } from '@config/database/schema';
import logger from '@utils/logger';
import { Trie } from '@utils/trie';

const trie = new Trie();

// Common English stopwords and dataset-specific noise words. Excluded from
// title-derived suggestions so users see meaningful completions.
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'this', 'that', 'data', 'dataset',
  'datasets', 'all', 'new', 'old', 'about', 'into', 'over', 'list',
]);

const MIN_WORD_LENGTH = 3;

/** Tokenise a title into lowercase alphanumeric words, stripping stopwords. */
function extractTitleWords(title: string): string[] {
  return title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= MIN_WORD_LENGTH && !STOPWORDS.has(w));
}

export async function initSuggestionsIndex(): Promise<void> {
  trie.clear();
  const rows = await db
    .select({ title: datasets.title, tags: datasets.tags })
    .from(datasets)
    .where(and(eq(datasets.isPublic, true), isNull(datasets.archivedAt)));

  for (const row of rows) {
    for (const word of extractTitleWords(row.title)) trie.insert(word);
    for (const tag of row.tags) trie.insert(tag);
  }
  logger.info('Suggestions index initialised', { datasets: rows.length });
}

export function addDatasetToSuggestions(title: string, tags: string[]): void {
  for (const word of extractTitleWords(title)) trie.insert(word);
  for (const tag of tags) trie.insert(tag);
}

export function removeDatasetFromSuggestions(title: string, tags: string[]): void {
  for (const word of extractTitleWords(title)) trie.remove(word);
  for (const tag of tags) trie.remove(tag);
}

export function getSuggestions(query: string, limit: number): string[] {
  return trie.suggest(query, limit);
}

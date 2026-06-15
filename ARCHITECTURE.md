# KH DataHub — Architecture

> Living document. Updated whenever a major service or architectural decision is added.

---

## Overview

KH DataHub is a **dataset sharing platform** for Cambodian tech students and professionals — think Kaggle focused on Cambodia. Users upload, browse, download, and annotate datasets.

**Deployment target:** Oracle VM + Docker Compose (single-instance monolith, splittable later).

```
Browser / API Client
       │
       ▼
   Express API  (Node.js + TypeScript)
       │
   ┌───┴──────────────────────────────────┐
   │  Redis (cache)   PostgreSQL (store)  │
   └───────────────────────────────────── ┘
       │
   Cloudflare R2  (file storage — 3 buckets)
```

---

## Authentication — Google OAuth2 + JWT

**Why Google-only:** No password reset flow, no credential storage, faster to build, lower attack surface.

### Flow

```
Browser → GET /api/auth/google
       → Google OAuth2 consent
       → GET /api/auth/google/callback
       → Backend exchanges code for profile
       → Upserts user in DB (users table)
       → Issues signed JWT (access 15 min, refresh 7 days)
       → Redirects browser to CLIENT_URL with tokens in cookies
```

- **Library:** `passport-google-oauth20`
- **Tokens:** JWT signed with `JWT_SECRET` (min 32 chars). Access token lifetime and refresh token lifetime are defined as named constants in `src/config/env.ts` — never hardcoded elsewhere.
- **Cookie:** `HttpOnly; Secure; SameSite=Strict` — not readable by JavaScript.
- **Middleware:** `authenticate` (requires valid JWT), `optionalAuth` (populates `req.user` when token present, continues if absent — used on public endpoints to personalise responses).

---

## Caching — Redis

**Why Redis:** PostgreSQL queries for dataset lists and full-text search are expensive at scale. Redis provides sub-millisecond reads for the most frequently hit endpoints.

### Client

`src/config/redis.ts` — single `ioredis` instance with `lazyConnect: true`. Connection is established (and failures surfaced) at server startup in `server.ts`. If Redis is unreachable on startup the process exits with a clear error message.

Runtime errors (Redis going down after startup) are caught in the cache helpers and treated as **cache misses** — requests always fall through to the database, so Redis is not a hard dependency for correctness, only for performance.

### Cache Helpers (`src/utils/cache.ts`)

| Function | Behaviour |
|---|---|
| `getCache<T>(key)` | Returns parsed JSON or `null` on miss/error |
| `setCache<T>(key, value, ttlSeconds)` | Serialises to JSON with TTL, swallows errors |
| `deleteCache(key)` | Removes a single key, swallows errors |
| `deleteCacheByPattern(pattern)` | SCAN + DEL loop — non-blocking cursor iteration |

### Cache Keys and TTLs

| Constant | Key pattern | TTL |
|---|---|---|
| `POPULAR_TAGS` | `tags:popular` | 5 min |
| `DATASET_DETAIL` | `datasets:detail:{slug}` | 5 min |
| `DATASET_LIST` | `datasets:list:{JSON.stringify(query)}` | 2 min |
| `PLATFORM_STATS` | `datasets:stats` | 10 min |
| `USER_PROFILE` | `users:profile:{id}:{page}:{limit}` | 5 min |

### Cache Strategy

- **List and detail endpoints cache only anonymous (unauthenticated) responses** because authenticated responses include per-user `hasUpvoted` / `hasBookmarked` fields that differ per user.
- **Write mutations invalidate** relevant keys immediately after the DB write succeeds. Invalidation uses exact `deleteCache` when the key is known, or `deleteCacheByPattern` with a prefix glob (e.g. `datasets:list:*`) when the affected set is unbounded.

### Invalidation Map

| Mutation | Invalidates |
|---|---|
| `uploadDataset` | `datasets:list:*`, `datasets:stats` |
| `updateDataset` | `datasets:detail:{slug}`, `datasets:list:*` |
| `deleteDataset` | `datasets:detail:{slug}`, `datasets:list:*`, `datasets:stats` |
| `archiveDataset` | `datasets:detail:{slug}`, `datasets:list:*` |
| `unarchiveDataset` | `datasets:detail:{slug}`, `datasets:list:*` |
| `addDatasetVersion` | `datasets:detail:{slug}` |
| `toggleUpvote` | `datasets:detail:{slug}`, `datasets:list:*` |
| `updateMyProfile` | `users:profile:{id}:*` |
| `uploadAvatar` | `users:profile:{id}:*` |
| `deleteMyAccount` | `users:profile:{id}:*` |

---

## File Storage — Cloudflare R2

**Why R2 over S3:** No egress fees — critical for a dataset download platform where files can be hundreds of MB.

Three buckets, each with an independent public URL:

| Bucket env var | Purpose |
|---|---|
| `R2_DATA_BUCKET` | Dataset uploads (CSV, JSON, XLSX, Parquet, ZIP) |
| `R2_ASSETS_BUCKET` | User avatars and static assets |
| `R2_IMAGES_BUCKET` | Images embedded in dataset descriptions |

### Upload Flow (datasets)

```
Browser multipart/form-data
  → Multer (memoryStorage — never touches VM disk)
  → Buffer streamed to R2_DATA_BUCKET
  → Parse first 100 rows + infer column types
  → Save metadata + preview to PostgreSQL
```

### Download Flow

```
GET /api/datasets/:id/download
  → Backend generates R2 presigned URL (15 min TTL)
  → Logs download to downloads table
  → Returns { url } — browser redirects directly to R2/CDN
  → Backend is NOT in the download path
```

This means bandwidth does not pass through the VM.

### Description Images

Images embedded via the rich-text description editor are stored at `description-images/{userId}/{datasetId}/{uuid}.{ext}` in `R2_IMAGES_BUCKET`. Orphaned images (removed from description before or after saving) are deleted server-side in `updateDataset` and `deleteDataset`.

---

## Database — PostgreSQL + Drizzle ORM

**Schema highlights:**

- `datasets.search_vector` — `tsvector` column maintained by a PostgreSQL trigger (`datasets_search_vector_trigger`). Strips HTML tags from `description` with `regexp_replace` before indexing so rich-text markup doesn't pollute search results.
- `upvotes` / `bookmarks` — junction tables with `UNIQUE(userId, datasetId)` — toggle semantics handled in a single transaction.
- `dataset_versions` — append-only version history; current file pointed to by `datasets.fileKey`.
- All foreign keys use `ON DELETE CASCADE` (user deletion removes all owned content) except `downloads.user_id` which uses `SET NULL` to preserve download analytics.

**Migrations:** Drizzle Kit (`npm run db:generate` / `db:migrate`). Migration files are in `backend/drizzle/`. Trigger changes are written as raw SQL migrations since Drizzle does not track trigger DDL in its snapshot.

---

## Search — PostgreSQL Full-Text Search

`tsvector` column on `datasets` with a GIN index. Weights:

| Field | Weight |
|---|---|
| `title` | A (highest) |
| `tags` | B |
| `description` (HTML-stripped) | C (lowest) |

The list endpoint runs a four-way `OR` in the `WHERE` clause so a single query covers exact word matches, prefix completion, substring matches, and typos:

```
search_vector @@ tsQuery              -- whole-word FTS + ranking
OR title ILIKE '%query%'              -- substring match
OR description ILIKE '%query%'        -- substring match
OR $query <% title                    -- pg_trgm word_similarity (typo tolerance)
```

`<%` (word_similarity) is used instead of `%` (similarity) because the latter compares the query against the entire title — for long titles the denominator dilutes the score below threshold even for clear typos. `<%` matches the query against the closest word-extent inside the title, so `cmbodia <% 'Cambodia GDP Growth 2000-2023'` scores ~0.63 (matches) while `cmbodia % '...'` scores ~0.21 (misses).

`tsQuery` is built dynamically: single clean words use `to_tsquery('english', 'word:*')` for prefix matching (`touris` → `tourism`); multi-word or special-character queries use `websearch_to_tsquery` which supports quoted phrases, `-exclusions`, and `OR`. Ranking via `ts_rank` is applied when `sort=relevance`.

All four branches use GIN indexes:
- `search_vector` → `gin (search_vector)`
- `title ILIKE` and `title %` → `gin (title gin_trgm_ops)`
- `description ILIKE` → `gin (description gin_trgm_ops)`

No Elasticsearch — PostgreSQL FTS + pg_trgm is sufficient at this scale and saves ~1 GB RAM on the VM.

---

## Data Structures in Use

This section documents the algorithmic data structures the app relies on, where they live, and why each was chosen over alternatives. Most of them are implementation details, but they're load-bearing for performance — recording them here so future contributors don't replace them by accident.

### Storage-layer (PostgreSQL)

| Structure | Where | What it does |
|---|---|---|
| **GIN inverted index** (lexeme → posting list) | `datasets_search_idx` on `search_vector` | Whole-word FTS lookups in `O(log n)` regardless of dataset count. Postings are pre-sorted dataset IDs that intersect cheaply. |
| **GIN trigram inverted index** | `datasets_title_trgm_idx`, `datasets_description_trgm_idx` | Indexes every 3-character gram of each text. Powers `ILIKE '%substr%'` (substring search) and `%` (typo-tolerant similarity) without sequential scans. |
| **B-tree indexes** | `datasets_user_id_idx`, `datasets_category_idx`, `datasets_created_at_idx`, etc. | Standard ordered indexes for equality and range scans on hot filter columns. |
| **TF-IDF scoring** | `ts_rank()` | Built-in relevance ranking. Higher score for matches in higher-weighted fields (title > tags > description) and for rarer terms. |

### Application-layer (in-process)

| Structure | Where | What it does |
|---|---|---|
| **Trie (prefix tree)** | `src/utils/trie.ts`, hosted in `src/modules/datasets/datasets.suggestions.ts` | In-memory autocomplete index over dataset titles + tags. `O(k)` prefix lookup where `k = query length`, independent of total dataset count. Built once at server start, kept in sync by the service layer on `uploadDataset` / `updateDataset` / `deleteDataset` / `archiveDataset` / `unarchiveDataset`. Reference-counted so the same word inserted from N datasets requires N removals to disappear. |
| **`Set<string>`** | `listDatasets`, `getMyBookmarks`, `getPopularTags`, `purgeOrphanedDescriptionImages` | `O(1)` membership lookup. Used to mark per-user `hasUpvoted` / `hasBookmarked` across a page of datasets and to compute orphaned-image diffs without `O(n²)` scans. |
| **Hash map (`Record<string, T>`)** | `CONTENT_TYPES`, `DESCRIPTION_IMAGE_MIME_TO_EXT` in datasets module | `O(1)` MIME-type → extension lookups during upload. |
| **Canonical-form cache key** | `normalizeListInputKey` in `datasets.service.ts` | Maps semantically-equivalent list queries to the same Redis key. Sorts the `tags` array, lowercases and collapses whitespace in `search` — so `?tags=cambodia&tags=tourism` and `?tags=tourism&tags=cambodia` hit one cache entry instead of two. |

### Cross-instance (Redis)

| Structure | Where | What it does |
|---|---|---|
| **String key/value with TTL** | `getCache` / `setCache` in `src/utils/cache.ts` | Standard cached response payloads (`GET` then on miss `SET` with TTL). |
| **`SCAN` cursor iteration** | `deleteCacheByPattern` | Non-blocking bulk delete by key pattern. Avoids `KEYS *` which scans the whole keyspace in one shot. |

### Endpoint × Structure Map

| Endpoint | Hot data structures involved |
|---|---|
| `GET /api/datasets` | tsvector GIN + trigram GIN + Set (per-user flags) + Redis cache (canonical key) |
| `GET /api/datasets/:slug` | B-tree on `slug` + Redis cache |
| `GET /api/datasets/suggest` | In-memory Trie only — never touches Postgres or Redis |
| `GET /api/datasets/tags/popular` | Sequential scan + GROUP BY (small N) + Set dedup + Redis cache |
| `GET /api/datasets/stats` | Aggregate scan + Redis cache |
| `GET /api/users/:id` | B-tree on `id` + Redis cache (per page/limit) |

### When to upgrade

These are the natural breakpoints when scale forces a different structure:

- **Trie outgrows process memory** (millions of unique tokens) → swap to Redis Sorted Sets with the `ZRANGEBYLEX` autocomplete pattern. Same `O(log n + k)` lookup, shared across instances.
- **`ORDER BY download_count DESC LIMIT N` slows** (~100k+ rows) → maintain a Redis Sorted Set (`ZSET`, skip list + hash map) updated on every download. `O(log n)` writes, `O(log n + k)` top-N reads.
- **Cache fragmentation grows** despite canonical-form keys → introduce result-ID-only caching (cache the ordered ID list, hydrate live from DB for current `download_count` / `upvote_count`).
- **`pg_trgm` ILIKE becomes too slow** (millions of rows) → migrate to Elasticsearch / Typesense. Avoid this until you genuinely need it — PostgreSQL FTS + pg_trgm cover most cases through the low-millions.

---

## Infrastructure

```
docker-compose.yml
  postgres:16       — primary data store
  redis:7-alpine    — caching layer
```

The application itself runs outside Docker in development (`npm run dev`) but is containerised for production deployment on the Oracle VM.

**Environment validation:** All required env vars are checked at process start in `src/config/env.ts`. The process exits immediately with a descriptive error if any are missing or malformed (e.g. `JWT_SECRET` shorter than 32 chars).

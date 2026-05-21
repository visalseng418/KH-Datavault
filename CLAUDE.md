# CLAUDE.md — KH-DATAHUB

## What Is This Project?

A dataset sharing platform for Cambodian tech students and professionals — think Kaggle but focused on Cambodia. Users can upload, browse, and download datasets. Built as a portfolio project demonstrating senior-level full stack engineering skills with emphasis on file storage architecture, search, and scalable data handling.

---

## Tech Stack

- **Backend**: Node.js + Express + TypeScript, PostgreSQL (Drizzle ORM), Cloudflare R2 (file storage), Google OAuth2 (no passwords), Multer (file upload), AWS SDK v3 (R2 client), Zod (validation)
- **Frontend**: React + Vite + TypeScript, Tailwind CSS, shadcn/ui, Zustand, PapaParse (CSV preview), SheetJS (Excel preview)
- **Shared types**: `/shared/types/` — used by both frontend and backend
- **Search**: PostgreSQL full-text search (`tsvector`) — no Elasticsearch needed at this scale
- **Deployment**: Oracle VM (Docker) + Cloudflare R2

---

## Architecture

### Modular Monolith

Self-contained modules, single deployment, splittable into microservices later if needed.

### Key Decisions

- **Stream files directly to R2** — never write to VM disk. Multer memory storage → stream to R2. Avoids disk space issues and double writes
- **Presigned URLs for downloads** — files served directly from R2/CDN, backend not in the download path. Saves bandwidth and VM resources
- **PostgreSQL full-text search** — `tsvector` column on datasets table, auto-updated via trigger. No Elasticsearch needed at this scale
- **Server-side preview generation** — parse first 100 rows + column types on upload, store in `dataset_previews`. Consistent across all file types
- **Slugs for dataset URLs** — `/datasets/cambodia-population-2024` over `/datasets/uuid`. Better UX and SEO
- **Guest downloads allowed** — lower friction = more downloads = more useful platform. Log IP for anonymous downloads
- **Cloudflare R2 over AWS S3** — no egress fees, critical for a free-tier file download platform
- **Two R2 buckets** — `data-files` for dataset uploads (served at `R2_DATA_PUBLIC_URL`); `asset-files` for user avatars and static assets (served at `R2_ASSETS_PUBLIC_URL`). Keeps dataset storage costs and access patterns separate from UI assets
- **Global error handler** — all errors flow via `next(error)` to `errorHandler.ts`. No try/catch in controllers
- **Custom error classes** — `AppError`, `NotFoundError`, `ConflictError`, `UnauthorizedError`, `ForbiddenError`, `ValidationError` in `src/utils/errors.ts`
- **Thin controllers** — validate input, call service, send response only
- **Services have no HTTP knowledge** — never import `req`/`res` in service layer
- **Path aliases** — always use `@config/*`, `@utils/*`, `@modules/*`, `@middlewares/*`, `@shared/*`. Never relative imports
- **Environment validation** — all env vars validated at startup. App crashes immediately with clear error if any are missing

### File Upload Flow

```
Browser selects file
  → POST /api/datasets (multipart/form-data)
  → Multer memory storage (never touches disk)
  → Stream buffer to Cloudflare R2
  → R2 returns file key
  → Parse first 100 rows + infer column types
  → Save metadata to PostgreSQL (datasets table)
  → Save preview to dataset_previews table
  → Return dataset to frontend
```

### Download Flow

```
User clicks download
  → GET /api/datasets/:id/download (auth optional)
  → Backend generates R2 presigned URL (15min expiry)
  → Log download to downloads table
  → Return presigned URL to frontend
  → Frontend redirects to presigned URL
  → File served directly from R2/CDN (backend not in path)
```

---

## Project Structure

```
khmer-data/
├── backend/src/
│   ├── config/          # database, r2, schema, axios
│   ├── middlewares/     # authenticate.ts, errorHandler.ts (always last in app.ts), upload.ts (multer)
│   ├── modules/
│   │   ├── auth/        # Google OAuth2 (using passport-oauth20 library)
│   │   ├── datasets/    # upload, browse, detail, delete, download
│   │   └── users/       # profile, dashboard
│   ├── utils/           # errors.ts, logger.ts, slugify.ts
│   ├── app.ts
│   └── server.ts
├── shared/types/        # dataset.types.ts, auth.types.ts, user.types.ts
├── frontend/
└── docker-compose.yml
```

---

## Database Schema

```
users:
  id (uuid PK), email (unique), name, avatar_url, google_id,
  bio (nullable), created_at

datasets:
  id (uuid PK), user_id→users, title, slug (unique),
  description, category (enum), tags (text[]),
  file_key (R2 object key), file_name, file_size (bigint),
  file_format (enum: csv/json/xlsx/parquet/zip),
  row_count (nullable), column_count (nullable),
  download_count (default 0), is_public (bool default true),
  search_vector (tsvector), created_at, updated_at

dataset_previews:
  id (uuid PK), dataset_id→datasets,
  headers (jsonb), rows (jsonb — first 100 rows),
  column_types (jsonb), null_counts (jsonb), created_at

downloads:
  id (uuid PK), dataset_id→datasets,
  user_id→users (nullable — guest downloads allowed),
  ip_address, downloaded_at
```

---

## API Routes

```
GET  /api/auth/google
GET  /api/auth/google/callback
POST /api/auth/logout                  (auth)
GET  /api/auth/me                      (auth)

GET    /api/datasets                   — list, search, filter, paginate
GET    /api/datasets/:slug             — detail + preview
POST   /api/datasets                   — upload (auth, multipart/form-data)
PUT    /api/datasets/:id               — edit metadata (auth, owner only)
DELETE /api/datasets/:id               — delete dataset + R2 file (auth, owner only)
GET    /api/datasets/:id/download      — presigned URL + log download

GET  /api/users/:id                    — public profile + datasets
PUT  /api/users/me                     — update profile (auth)
```

---

## Environment Variables

```bash
# App
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:3000

# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/khmer_data

# Cloudflare R2 — two buckets
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_DATA_BUCKET=data-files           # stores dataset uploads (CSV, JSON, XLSX, Parquet)
R2_DATA_PUBLIC_URL=                 # public URL for data-files bucket
R2_ASSETS_BUCKET=asset-files        # stores user avatars and static assets
R2_ASSETS_PUBLIC_URL=               # public URL for asset-files bucket

# Google OAuth2
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:5000/api/auth/google/callback

# JWT
JWT_SECRET=must_be_at_least_32_characters_long
JWT_EXPIRES_IN=7d
```

---

## Coding Rules

### Always

- Path aliases only — never relative imports
- All shared types in `shared/types/` — never define types inside modules unless truly private
- Every new module: service, controller, router, validator
- Register new routers in `app.ts` above the error handler
- Error handler is always the last middleware in `app.ts`
- Use `logger.info/debug/error/warn` — never `console.log`
- Use `AppError` subclasses — never expose internal errors to client
- Never commit `.env` — only `.env.example`
- Never use `any` in TypeScript without a comment explaining why
- Never write uploaded files to VM disk — always stream to R2
- Always delete R2 file when deleting a dataset from DB

### Never

- Store files in PostgreSQL
- Store files on VM disk
- Expose R2 credentials to frontend
- Generate download URLs that never expire — always use presigned URLs with short TTL

### Commit Convention

`feat` / `fix` / `refactor` / `chore` / `docs` / `test`

---

## How to Think & Work

- Think like a senior software engineer before implementing anything
- Consider scalability, performance, and security before choosing an approach
- When multiple solutions exist, briefly explain the tradeoff and recommend the best one
- Don't just do what I ask — flag if there's a better approach
- After completing any task, summarize what was created/changed and explain how the pieces connect

---

## Progress

- ✅ Phase 1: Project setup (TypeScript, ESLint, Prettier, Docker, folder structure)
- ✅ Phase 2: Database schema + Drizzle migrations
- ✅ Phase 3: Auth (Google OAuth2 implementation using passport-google-oauth2)
- ✅ Phase 4: Cloudflare R2 integration (upload, download, delete, presigned URLs)
- ⬜ Phase 5: Dataset upload API (stream to R2, parse preview, save metadata)
- ⬜ Phase 6: Dataset browse + search (full-text search, filters, pagination)
- ⬜ Phase 7: Dataset detail page + CSV/Excel preview table
- ⬜ Phase 8: Download tracking + presigned URL generation
- ⬜ Phase 9: User profiles + dashboard
- ⬜ Phase 10: Frontend (all pages)
- ⬜ Phase 11: Deploy

### Frontend Pages (Phase 10)

```
/                   — landing page, featured datasets, search bar
/datasets           — browse all, filter by category/format/tags
/datasets/:slug     — detail page, preview table, download button
/upload             — drag & drop upload form
/profile/:id        — public user profile + their datasets
/dashboard          — logged in user's datasets + download stats
```

---

## Known Tradeoffs

| Decision                          | Reason                                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------- |
| Cloudflare R2 over AWS S3         | No egress fees — critical for file download platform on free tier                             |
| Two R2 buckets (data + assets)    | Separate dataset files from avatars/static assets; independent access control and public URLs |
| Stream to R2, never disk          | VM storage limited, streaming is cleaner and faster                                           |
| PostgreSQL FTS over Elasticsearch | Elasticsearch needs 1GB+ RAM alone, overkill for MVP                                          |
| Server-side preview generation    | Consistent across all file types, no browser memory issues                                    |
| Presigned URLs for download       | Files served from CDN, backend not in download path                                           |
| Guest downloads allowed           | Lower friction = more downloads = more useful platform                                        |
| Slugs over UUIDs in URLs          | Better UX and SEO — `/datasets/cambodia-population-2024`                                      |
| OAuth only (no email/password)    | Simpler auth, no password reset flow, faster to build                                         |

## Future Optimization (Not implementing right now)

1. prefix with date partition (e.g. datasets/YYYY/MM/{userId}/{uuid}) for improved listing performance at millions of files

# ── Stage 1: build ────────────────────────────────────────────────────────────
# Build context must be set to the project root so shared/ is accessible.
FROM node:20-alpine AS builder

WORKDIR /app

# Install all deps (devDeps needed for tsc + tsc-alias)
COPY backend/package*.json ./
RUN npm install --include=dev

# Compile TypeScript and rewrite path aliases in the output
COPY backend/tsconfig.json ./
COPY backend/src/ ./src/
# shared/ lives at the project root; @shared/* alias resolves to ../shared/
# relative to /app, that means /shared/ — copy it there.
COPY shared/ /shared/
RUN npm run build

# ── Stage 2: runtime ──────────────────────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Production dependencies only
COPY backend/package*.json ./
RUN npm install --omit=dev && npm cache clean --force

# Compiled JavaScript from the builder
COPY --from=builder /app/dist ./dist

# Drizzle SQL migrations folder — needed by the migrate service
COPY backend/drizzle/ ./drizzle/

EXPOSE 5000

CMD ["node", "dist/app/src/server.js"]

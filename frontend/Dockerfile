# ── Stage 1: build ────────────────────────────────────────────────────────────
# Build context must be the project root so shared/ is accessible.
FROM node:20-alpine AS builder

WORKDIR /app

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ .
# shared/ is one level up from frontend/ — @shared/* alias resolves to ../shared/
COPY shared/ /shared/

RUN npm run build

# ── Stage 2: serve with nginx ──────────────────────────────────────────────────
FROM nginx:alpine AS runner

# Copy compiled React app
COPY --from=builder /app/dist /usr/share/nginx/html

# Custom nginx config (SPA routing + /api proxy)
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]

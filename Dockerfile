# syntax=docker/dockerfile:1

# ---------- Build stage ----------
# Latest bun (1.5.0) — the lockfile is pinned, and the project is built with
# the same bun that is declared in package.json.
FROM oven/bun:1.5.0 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts

COPY tsconfig.json vite.config.ts index.html ./
COPY src ./src
COPY public ./public

# typecheck + production build → dist/
RUN bun run build

# ---------- Serve stage ----------
# Latest unprivileged nginx (1.31.7-alpine3.24) — runs as uid 101, port 8080
FROM nginxinc/nginx-unprivileged:1.31.7-alpine3.24 AS serve

# SPA config (static — copied from the build context)
COPY build/nginx.conf /etc/nginx/conf.d/default.conf

# static output
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]

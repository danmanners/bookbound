# syntax=docker/dockerfile:1

# ---------- Build stage ----------
# Latest bun (1.5.0) — the lockfile is pinned, and the project is built with
# the same bun that is declared in package.json.
FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS build
WORKDIR /app

# Public-by-design Firebase client config (same values ship in the browser
# bundle — never secret). Injected at build time via --build-arg; absent →
# the build stays fully local-only. See .env.example.
ARG VITE_FIREBASE_API_KEY=
ARG VITE_FIREBASE_PROJECT_ID=
ARG VITE_FIREBASE_APP_ID=
ARG VITE_FIREBASE_AUTH_DOMAIN=
ARG VITE_FIREBASE_STORAGE_BUCKET=
ARG VITE_FIREBASE_MESSAGING_SENDER_ID=
ARG VITE_FIREBASE_RECAPTCHA_KEY=
ENV VITE_FIREBASE_API_KEY=${VITE_FIREBASE_API_KEY} \
    VITE_FIREBASE_PROJECT_ID=${VITE_FIREBASE_PROJECT_ID} \
    VITE_FIREBASE_APP_ID=${VITE_FIREBASE_APP_ID} \
    VITE_FIREBASE_AUTH_DOMAIN=${VITE_FIREBASE_AUTH_DOMAIN} \
    VITE_FIREBASE_STORAGE_BUCKET=${VITE_FIREBASE_STORAGE_BUCKET} \
    VITE_FIREBASE_MESSAGING_SENDER_ID=${VITE_FIREBASE_MESSAGING_SENDER_ID} \
    VITE_FIREBASE_RECAPTCHA_KEY=${VITE_FIREBASE_RECAPTCHA_KEY}

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts

COPY tsconfig.json vite.config.ts index.html ./
COPY src ./src
COPY public ./public

# typecheck + production build → dist/
RUN bun run build

# ---------- Serve stage ----------
# Latest unprivileged nginx (1.31.7-alpine3.24) — runs as uid 101, port 8080
FROM nginxinc/nginx-unprivileged:1.31.7-alpine3.24@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e AS serve

# Refresh packages to pick up fixes for the CVEs reported by Trivy —
# the latest published nginx-unprivileged still ships alpine 3.24.2
# packages with 33 HIGH/CRITICAL findings.
USER root
RUN apk upgrade --no-cache
USER 101

# SPA config (static — copied from the build context)
COPY build/nginx.conf /etc/nginx/conf.d/default.conf
COPY build/csp.conf /etc/nginx/csp.conf

# static output
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]

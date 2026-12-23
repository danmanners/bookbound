# syntax=docker/dockerfile:1

# ── Build stage ─────────────────────────────────────────────────────────
# oven/bun, pinned to a specific digest + tag for reproducibility.
FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS build

WORKDIR /app
COPY package.json ./
# No runtime dependencies (Bun stdlib only) — no lockfile needed.
COPY index.ts normalize.ts ./

# ── Serve stage ─────────────────────────────────────────────────────────
# The service runs as the bun image's non-root user (bun:1000) — no extra
# user/permission experiments.
FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS serve

WORKDIR /app
COPY --from=build /app/index.ts /app/normalize.ts ./

ENV PORT=8080
EXPOSE 8080

# Health check via bun itself (the image ships no wget/curl).
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:8080/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))

CMD ["bun", "index.ts"]

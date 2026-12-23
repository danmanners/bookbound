# Bookbound

A cozy bookshop coffee-shop mashup of Goodreads + romance.io + a physical library manager — mobile-first, installable PWA. Three pillars on one collection:

| Pillar | What it gives you |
|---|---|
| **A — Library tracking** | Shelves, 5-star ratings, reviews & notes, reading progress, goals, streaks, barcode scanning |
| **B — Romance discovery** | Spice-flame rated (1–5) romance titles, trope tags, a swipe deck, pairing suggestions |
| **C — Physical library** | Locations with capacity, conditions, checkout/return with overdue alerts |

Design system: parchment-and-espresso — latte cream `#f3e8d7`, roasted mocha `#7c4a2d`, caramel `#9c5e2d`, eucalyptus sage and plum. Fraunces (display) + Inter (body), self-hosted.

**Status:** v0.1.0 — MVP in progress. See `docs/spec.md` for the full product spec and milestones.

## Local development

Requires **bun** ≥ 1.4.5 (latest, LTS) and **Node** ≥ 20 for tooling.

```bash
bun install          # install deps (lockfile-frozen reproducible)
bun run dev          # dev server — open the printed URL (localhost:5173)
bun run check        # tsc + eslint + vitest in one gate
bun run test         # vitest only
bun run build        # typecheck + production build → dist/
```

### What runs where

- **Client only** — all data lives in `localStorage` (key `bookbound-v1`), versioned and exportable. No accounts, no backend in v1 (Firebase sync is post-MVP, see spec §11).
- **No secrets** — the v1 app ships zero keys. Copying secrets into this repo is blocked by a pre-commit hook + gitleaks CI.

## Tech

React 19 · TypeScript 6 (ESLint-compatible pin, see spec R1) · Vite 8 · Tailwind CSS 4 · react-router-dom 7 · zustand 5 + persist · framer-motion 15 · @zxing/browser 0.2.1 · vite-plugin-pwa (Workbox `generateSW`, autoUpdate) · vitest 5.

## Layout

```
src/lib/      pure logic (model, seed, dates, stats, isbn, lookup) — unit-tested
src/store/    zustand store (persisted); actions are the only writers
src/components/ shared UI (Shell, EmptyState, Cover, Charts…)
src/screens/  one file per route (lazy-loaded)
src/test/     vitest setup + colocated tests
infra/        OpenTofu/Terraform for the Firebase backend (post-MVP)
docs/         spec, terrakube setup
```

## Container (M6)

Production builds are static SPA served by `nginxinc/nginx-unprivileged` on port **8080** (non-root, `/healthz`, SPA fallback) — see spec §6. Kubernetes manifests are post-MVP.

## Security

No secrets in the repo, no server-side code, non-root container, App Check + Firestore rules post-MVP. See `SECURITY.md` for the 2-minute revocation runbook.

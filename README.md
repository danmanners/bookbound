# Bookbound

A cozy bookshop coffee-shop mashup of Goodreads + romance.io + a physical library manager — mobile-first, installable PWA. Three features on one collection:

| Feature | What it gives you |
|---|---|
| **Library tracking** | Shelves, 5-star ratings, reviews & notes, reading progress, goals, streaks, barcode scanning |
| **Romance discovery** | Spice-flame rated (1–5) romance titles, trope tags, a swipe deck (live Readark bestseller list for signed-in users), pairing suggestions (demo deck) |
| **Physical library** | Locations with capacity, conditions, checkout/return with overdue alerts |

Design system: parchment-and-espresso — latte cream `#f3e8d7`, roasted mocha `#7c4a2d`, caramel `#9c5e2d`, eucalyptus sage and plum. Fraunces (display) + Inter (body), self-hosted.

**Status:** v0.7.0 — MVP complete; Firebase sync live (post-MVP). See `docs/spec.md` for the full product spec and milestones.

## Local development

Requires **bun** ≥ 1.4.5 (latest, LTS) and **Node** ≥ 20 for tooling.

```bash
bun install          # install deps (lockfile-frozen reproducible)
bun run dev          # dev server — open the printed URL (localhost:5173)
bun run check        # tsc + eslint + vitest in one gate
bun run test         # vitest only
bun run test:rules   # Firestore rules suite against the local emulator (needs the emulator)
bun run build        # typecheck + production build → dist/
```

### What runs where

- **Client only** — all data lives in `localStorage` (key `bookbound-v1`), versioned and exportable. No accounts, no backend in v1 (Firebase sync is post-MVP, see spec §11).
- **No secrets** — the v1 app ships zero keys. Copying secrets into this repo is blocked by a pre-commit hook + gitleaks CI.

## Tech

React 19 · TypeScript 6 (ESLint-compatible pin, see spec R1) · Vite 8 · Tailwind CSS 4 · react-router-dom 7 · zustand 5 + persist · framer-motion 15 · @zxing/browser 0.2.1 · vite-plugin-pwa (Workbox `generateSW`, autoUpdate) · vitest 5.

## Layout

```
src/lib/      pure logic (model, seed, dates, stats, isbn, lookup, coverImage,
              deleteAccount) — unit-tested
src/store/    zustand store (persisted); actions are the only writers
src/components/ shared UI (Shell, EmptyState, Cover, Charts…)
src/screens/  one file per route (lazy-loaded)
src/test/     vitest setup + colocated tests
infra/        OpenTofu/Terraform for the Firebase backend + shared Firestore rules (sharing boundary)
docs/         spec, terrakube setup
```

## Features

- **Library tracking** — shelves, ratings, 5-star review, reading progress, goals, streaks, archive.org ISBN lookup (13→10 conversion), barcode scanning — with an optional **compressed cover image** per book (Open Library covers, canvas-compressed ≤ ~150KB, stored with the book, works offline).
- **Romance discovery** — spice-flame ratings, trope tags, swipe deck, pairing suggestions. **Guests get the demo deck** (guest-only seed cards, never synced). **Signed-in accounts get the live Readark bestseller list** — real titles, real spice ratings, real covers, real bestseller ranks, subgenres and book-page links. The deck is a shared 24-hour Firestore snapshot (`discoverCache/bestseller:24`) served without touching the API on a warm session; the API is called at most once per 24h across all users, via a single client-side queue (~1 request/second). Real cards carry honestly-marked fields (no fabricated year/rating/tropes — the list endpoint doesn't publish them), and the guest pairing panel is seed-only.
- **Physical library** — locations with capacity, conditions, checkout/return with overdue alerts.
- **Sync** — Firestore-first, offline-first (localStorage cache), profile-per-user, App Check enforced.
- **Accounts** — email/password auth (or Google SSO, M9). Delete your account from Settings (typed-email confirm; wipes Firestore + local state + the auth user).
- **Sharing** — share your library with someone else in Settings ("Share your library"). The owner sees, inline, who they've shared with ("With access" + "Pending" lists, with revoke/cancel) — every invite goes through a small invite sheet: **by email** or **by handle (@handle)**. You invite as **Librarian** (view + manage — checkout/return, add/edit/delete books and copies) or **Patron** (read-only). Nothing is shared until they accept — no email is sent; the invitation lives inside Bookbound. Shared books appear inline in the Library tagged "Shared by <label>" — no separate section. In Settings → "Name & handle" you set your name + handle **and the label you present** — email / first name / full name / handle (no "none") — that's frozen into the share at invite time ("Shared by Dan Manners", "Shared by @danmanners"), display-only. Handle invites always present as the handle. The add-book sheet (+ FAB) lets you pick WHICH shared library (Librarian-access only) to add a book to, defaulting to your own library. The target leaves with a "Leave" button on the shared library. Revocation cuts access at the next read (the rules check the live share, not the membership doc left behind). Covered by emulator rules tests (`bun run test:rules`) — the sharing boundary, not just the happy path.
- **Name & handle** — Settings → "Name & handle" (first/last + optional @handle), persisted with the settings doc and copied onto the share at invite time for display.
- **Spice meter** — a real rating from the free Readark Book Data API, via
  a "Look up spice" button in the add/edit form. Results are cached permanently
  in a shared Firestore collection (`spiceCache/{slug}` — append-only, no user
  data), so the API is only hit on a cache miss (~1 request/second via a
  client-side queue; the API is unauthenticated and free). Cache hits serve
  with zero network calls. Ratings shown carry Readark's required credit
  ("via readark.app" + the book's own page link).
- **Shelf add** — the Add-book form offers "Add a copy to a shelf" — pick an existing shelf (and a condition) when adding a book; the copy is created with the book. In the shared library, the same form places the copy in the owner's shelf.
- **App updates** — the PWA registers in `prompt` mode; when a new version is waiting, a small modal offers to reload (never on a first-ever load).

## Internal books proxy (`bookbound-worker`)

`services/books-proxy/` is a small Bun service (no dependencies, non-root) that owns the Google Books API key. The app's nginx proxies `/api/books` to it (same-origin, no CORS, no key in the client bundle) — the internal service is `ClusterIP`-only with no route of its own. It returns `{ query, total, items: [{ title, author, year, isbn, coverUrl, description, genre }] }` (max 20) and fails honestly (400/502/503) rather than serving fake success.

Deployment lives in `home-enterprise-labops` as the `worker` controller of the **single** `bookbound` ArgoCD app (`kubernetes/services/bookbound/`): one app renders the public SPA + this internal proxy. The worker is named `bookbound-worker` (the internal service) and `bookbound-worker` (the deployment) — no separate Argo application. ESO renders the key from OpenBao (`secret/dan/bookbound/books-api-key`) into the `books-api-key` secret, which the worker env-mounts as `GOOGLE_BOOKS_API_KEY`. The service is wired into the Add-book form (ISBN lookup): the client calls `/api/books?q=isbn:<isbn>&max=1` through the same origin and fills the title/author/year/genre from the result — genre is the first Google Books category (e.g. "Biography & Autobiography"). Discovery stays demo-only for now.

## Container (M6)

Production builds are static SPA served by `nginxinc/nginx-unprivileged:1.31.7-alpine3.24` on port **8080** (non-root uid 101, `/healthz`, SPA fallback, no direct write paths) — see spec §6. Kubernetes manifests are post-MVP.

```bash
# Public-by-design Firebase client config — passed as build args (never committed).
# Missing args → the app stays fully local-only.
# Load .env.local into the shell (public-by-design values), build with them
eval "$(grep -v '^#' .env.local | grep -v '^\s*$')"
podman build --format docker \
  --build-arg VITE_FIREBASE_API_KEY="$VITE_FIREBASE_API_KEY" \
  --build-arg VITE_FIREBASE_PROJECT_ID="$VITE_FIREBASE_PROJECT_ID" \
  --build-arg VITE_FIREBASE_APP_ID="$VITE_FIREBASE_APP_ID" \
  --build-arg VITE_FIREBASE_AUTH_DOMAIN="$VITE_FIREBASE_AUTH_DOMAIN" \
  --build-arg VITE_FIREBASE_STORAGE_BUCKET="$VITE_FIREBASE_STORAGE_BUCKET" \
  --build-arg VITE_FIREBASE_MESSAGING_SENDER_ID="$VITE_FIREBASE_MESSAGING_SENDER_ID" \
  --build-arg VITE_FIREBASE_RECAPTCHA_KEY="$VITE_FIREBASE_RECAPTCHA_KEY" \
  -t bookbound:0.2.0 .
podman run -d --name bookbound-web -p 0.0.0.0:8080:8080 bookbound:0.2.0
# → http://<your-lan-ip>:8080/  (reachable from your phone on the same wifi)
```

`scripts/smoke.sh` does the same build + a smoked 8-route check + /healthz, in one command.

**Contract:** non-root, port **8080**, `/healthz` → `200 ok`, SPA fallback to `index.html` for unmatched routes, `Content-Security-Policy` / `X-Frame-Options` / `no-referrer` / `camera=(self)` headers, immutable caching on fingerprinted `/assets/*`, no-cache on the shell. Barcode scanning needs a secure context — HTTPS via the k8s ingress in production (localhost in dev is exempt).

## CI / GitHub Actions

Two workflows run on every push/PR/dispatch:

- **`security.yml`** — repo gates: gitleaks secret scan + `bun pm scan` deps + **code smells** (opengrep — a pinned, cosign-verified binary scanning `security/opengrep.yml`; repo-owned rules, report-only SARIF + a gate that fails on findings).
- **`build.yml`** — builds the container image (with the public-by-design
  Firebase client config from repo variables), Trivy-scans it, uploads the
  SARIF to the Security tab, fails on fixable CRITICAL/HIGH, generates an
  SBOM to the GitHub Dependency Graph + kept as a 30-day artifact.

Every action is pinned to a full commit SHA; the Docker base images are pinned
to SHA256 digests in the Dockerfile. Trivy also runs both a report scan (all
severities, report-only) and a gate scan (fixable CRITICAL/HIGH → exit 1).

CI needs repo variables (**Settings → Secrets and variables → Actions →
Variables**) — public-by-design client config, not secrets: `VITE_FIREBASE_API_KEY`,
`VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_AUTH_DOMAIN`,
`VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`,
`VITE_FIREBASE_RECAPTCHA_KEY`. Without them the build stays local-only.

Publishing IS in CI (after the scan + gate pass — a failed gate blocks the
push). Auth is `PACKAGES_TOKEN`, a repo secret (fine-grained PAT with
`write:packages`). GITHUB_TOKEN does not reach the private ghcr.io package,
so the login step uses the secret — not the default token. The image is pushed
under two tags, `sha` and the `package.json` version; the deploy itself is a
GitOps step in the labops repo (edit `values.yaml`), never from CI.

## Status

| Milestone | Status |
|---|---|
| M1 — scaffold | ✅ |
| M2 — Library tracking (library + barcode) | ✅ |
| M3 — Physical library (shelves + loans) | ✅ |
| M4 — Romance discovery (discovery + spice) | ✅ |
| M5 — Stats | ✅ |
| M6 — PWA + container + smoke | ✅ |
| M7 — QA + final pass | ✅ |
| M8 — Firebase sync (post-MVP) | ⏳ deferred (spec §11) |

## Security

No secrets in the repo, no server-side code, non-root container, App Check + Firestore rules live. See `SECURITY.md` for the 2-minute revocation runbook.

- **Pre-commit gate** (enabled per checkout): `git config core.hooksPath scripts/hooks` — fails commits that stage env files, private keys, or secret-pattern content.
- **Dependency scanning**: `bun pm scan` (OSV) — installs blocked on fatal advisories; dated whitelist for known dev-only advisories in `.bun-scan.config.json`.
- **Secrets are never baked in**: Firebase config (public-by-design) is injected at build time from env vars — see `.env.example`; `.env.local` is gitignored and blocked by the pre-commit hook.
- **Runtime**: CSP / nosniff / DENY / no-referrer / camera=(self) headers; immutable caching on fingerprints; `/healthz`; PWA precache excludes network-dependent chunks. The CSP lives in `build/csp.conf` (one place, included by every location in `build/nginx.conf`) with the origins the runtime actually needs: archive.org, identitytoolkit/securetoken/firestore, recaptcha.google.com, www.google.com, www.gstatic.com (reCAPTCHA loader), content-firebaseappcheck.googleapis.com (App Check token exchange), readark.app (discovery covers + spice ratings).
- **Frontend — XSS**: no `dangerouslySetInnerHTML` / `eval` / `innerHTML` anywhere; every render escapes by default; every external link is `target="_blank" rel="noopener noreferrer"`; the two data-driven hrefs (discovery book pages, spice-rating book pages) only ever carry https://readark.app/ URLs — enforced at write (normalize), at read (re-validation) and at render time.
- **Bad-actor abuse**: the discovery deck is a shared 24h Firestore snapshot — the API is hit at most once per 24h across all signed-in users; a warm session never touches the network. The spice cache is permanent and shared — likewise one call per title ever. The readark rate-limit is enforced by a single client-side queue (~1 req/sec). Discovery is read-only for everyone (no delete, refresh-in-place only); spice is append-only. Firestore writes are capped (size + count + shape) by the rules, so a malicious account can't fill the database with abuse. The internal `/api/books` proxy is ClusterIP-only (never publicly routable) and has no unauthenticated rate control at the edge — Google Books is free and unlimited-by-tier, so the exposure is informational, not monetary.

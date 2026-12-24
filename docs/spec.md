# Bookbound — Product & Technical Spec

> Status: **draft for review** · Last updated: 2026-12-22 · Owner: Dan Manners

---

## 1. Product summary

**Bookbound** is a mobile-first, installable PWA for book management that mashups
three tools into one app:

| Feature | Analogy | What it gives you |
|---|---|---|
| **Library tracking** | Goodreads | Shelves (want to read / reading / read / re-read), 5-star ratings, reviews & notes, reading progress, reading goals, stats, **barcode scanning** for quick cataloging |
| **Romance discovery** | romance.io | Spice-flame rated (1–5), trope-tagged romance novels, a swipe-style deck (right = want-to-read, left = pass), and pairing suggestions — "what else pairs with what you've read" |
| **Physical library** | Shelf manager | Where physical copies live (rooms/shelves with capacity), conditions, checkout/return tracking for borrowers, overdue alerts |

One app, three lenses on the same collection. Everything is client-side in v1:
data lives in the browser (localStorage), survives restarts, and syncs nowhere.

**Non-goals (v1):** accounts, multi-user, cloud sync, a social feed, importing
a full library catalog from a public API, public sharing, payments. A future
backend can attach to the same data model (it is fully serializable) — out of
scope now.

**Personas:** one primary persona — "the reader": a busy reader who owns physical
books, tracks what they read, and leans into romance novels. Personal scale
(hundreds of books), single device to start.

## 2. Feature spec

### Library tracking

- **Book**: title, author, genre, year, page count, tropes (romance), generated
  cover, rating (0–5), status (`want` / `reading` / `read` / `reread`), review,
  notes, progress (`currentPage`), `startedAt` / `finishedAt`, `timesRead`
- **Library screen**: live search, status filter chips, genre filter, sort
  (recent / title / rating / author), per-book status dot, rating stars, trope tags,
  **flame badge** (romance titles), optional max-spice filter
- **Book detail sheet**: edit every field, interactive star rating, spice
  picker (flames), review editor, content-warnings editor (kept distinct from
  spice), physical copies for that book, loan history, notes
- **Home**: greeting, currently-reading card with progress bar, **flame badge**
  (romance titles) and a " +10 pages " quick action, this-month reading goal
  ring, streak summary, recent additions, loan alerts (overdue/due soon)
- **Goals**: books-read-per-month and pages-per-month targets, persisted
- **Barcode scanning** (cataloging): tapping "Scan barcode" on the Add Book flow
  opens a full-screen camera sheet (rear camera, rear flash optional). On a
  successful decode, the sheet detects the barcode, **looks up the book**
  against Archive.org's keyless, CORS-open search
  (`/advancedsearch.php?q=isbn:<isbn>&fl[]=title,creator,year&output=json`),
  and pre-fills title/author/year + the ISBN into the form — the user confirms
  or edits before saving. ISBN-13 checksum is validated client-side before
  save. Offline / lookup-failure is fine: the scan still records the ISBN and
  the form opens with manual fields pre-filled only with the ISBN. Scanning
  touches the camera only on an explicit user action; video frames never
  leave the device; nothing is recorded. Note the camera needs a secure
  context — `localhost` in dev, HTTPS via the k8s ingress in production.

### Romance discovery

- **Spice Counter** (romance.io's flame scale, 1–5): every romance-eligible
  title carries a spice rating — the single most useful signal in romance
  discovery. Each level is named and described so the number never hides what
  it means:
  1. **Glimpses & kisses** — meaningful glances, maybe a kiss; no sex on or
     off page
  2. **Behind closed doors** — intimate scene occurs, reader is not present
  3. **Open door** — reader-present intimate scene, euphemistic language for
     acts and body parts
  4. **Explicit open door** — ≥2 intimate scenes, explicit language, variety
     of sexual acts
  5. **Explicit & plentiful** — several explicit scenes, variety of acts,
     throughout the book
  **Real ratings (readark)**: the spice picker in the add/edit form can
  fetch a real rating for the title from the free Readark Book Data API
  (https://readark.app/developers/). On a cache miss it searches the API
  (rate-limited to ~1 request/second via a client-side queue — the API is
  free and unauthenticated), caches the result in a shared, permanent
  Firestore collection (`spiceCache/{slug}` — append-only, validated by the
  rules, readable by any signed-in user), and offers to apply the rating.
  Cache hits serve instantly with zero network calls. The API text requires
  crediting Readark with a visible link to readark.app wherever the ratings
  are shown — the form shows "via readark.app" next to the picker and the
  result banner carries the book's own page link. The permanent cache is
  public data (ratings, not user content), so it is shared across users and
  never copied into any user document.
  **UI treatment**: a `SpiceBadge` / `FlameScale` component renders the 1–5
  flames (filled vs. hollow) with the level label on hover/focus; flames — not
  hearts — are the romance motif. Spice is **filterable and sortable** across
  Discover (max-spice slider/chips) and Library/Stats, so a reader who only
  wants 1–2 falls out of the deck cleanly. Spice is shown **separately from
  content warnings** — it tells you about explicitness/frequency, never about
  what else happens in the book (dubcon, captivity, violence, grief); the
  detail sheet lists both, deliberately distinct.
- **Trope taxonomy** (romance-first, inclusive): Enemies to Lovers, Forced
  Proximity, Billionaire / Wealthy, Slow Burn, Fake Dating, Forbidden, Second
  Chance, Grumpy / Sunshine, Academic, Family / Mafia, Business, Redemption
- **Swipe deck**: a card deck of discovery-only titles (not yet in the library).
  Swipe right / press → adds to library with status `want`; swipe left / press →
  dismisses (persisted). Keyboard: ← pass, → want. Framer-motion drag with
  spring-back on release
  **The deck has two sources**:
  - **Guests (demo)**: the seeded `discoverPool` — guest-only by design, never
    synced, never shows seed cards in a signed-in account (the sync bridge
    clears it on sign-in). The demo is a mock-up: fictional titles, ratings,
    tropes.
  - **Signed-in**: the live Readark bestseller list (`GET /books?orderby=bestseller&per_page=24`)
    — real titles, real spice ratings, real covers, real bestseller ranks and
    subgenres — via the shared client in `src/lib/readark.ts` (one queue,
    ~1 request/second, cache-checked BEFORE any call) and a shared 24-hour
    Firestore snapshot (`discoverCache/bestseller:24` — append-once/refresh,
    validated by the rules, readable by any signed-in user). The snapshot is
    the API's permanent memory: a warm session never touches the network, and
    the API is hit at most once per query per 24h across ALL users. The deck
    renders real cards with the real cover, spice flames (or "Not rated"),
    bestseller rank + category, subgenre chips and a "Book page ↗" link.
    The guest demo pairing panel is seed-only — real cards carry no tropes
    (the API doesn't publish them) so there is no honest pairing story for
    real cards yet.
- **Pairing**: given the top card, surface books in *your library* sharing ≥2
  tropes, ranked by overlap; each row shows "why it pairs" + your rating
- **Pool state**: seen/passed titles persisted; user adds real titles from any
  screen (Add Book), which removes them from the pool

### Physical library

- **Locations**: named rooms/shelves with capacity (`Living Room Shelf`,
  `Reading Nook`, `Storage Box`…) — creating/editing/deleting
- **Copies**: each copy has a location, condition (mint / good / fair / poor),
  status (`owned` / `checked-out` / `lost`), borrower, due date, and history of
  loan events (checkout / return / lost / note)
- **Loans**: quick checkout (borrower + optional due date), return (stamps now),
  mark lost, condition edit; overdue and due-soon surfaced on Home and Shelves
  with red/amber badges
- **Shelves screen**: per-location capacity bar, copy rows with state chips,
  a “currently out” section with overdue highlighting

### Cross-cutting

- **Stats screen**: reads-per-month bar chart (last 6 months), reading streak,
  genre mix (donut), rating histogram, trope counts, **spice distribution**
  (count of books per flame level, romance titles only), goal progress — all
  from recorded data, no imports needed
- **Search** across title/author/genre (global, from Home)
- **Export / import** full JSON backup (settings): data never leaves the device
- **Settings**: reset to demo data, export, import; app version
- **Home loan alerts** + **empty states** everywhere (with CTAs)

## 3. Data model (sketch)

See `src/lib/model.ts` for the executable version; the shape:

```ts
type BookStatus = 'want' | 'reading' | 'read' | 'reread';
type CopyStatus = 'owned' | 'checked-out' | 'lost';
type CopyCondition = 'mint' | 'good' | 'fair' | 'poor';

interface Book {
  id: string; title: string; author: string; genre: string;
  year: number; pages: number; tropes: string[]; cover: CoverSpec;
  status: BookStatus; rating: number | null; review: string; notes: string;
  progress: number; startedAt: string | null; finishedAt: string | null;
  timesRead: number; createdAt: string;
  spice: 1 | 2 | 3 | 4 | 5 | null;   // romance.io flame scale; null for non-romance
  contentWarnings: string[];        // e.g. "violence", "captivity" — shown apart from spice
  isbn: string | null;              // ISBN-13, checksum-validated, from barcode scan or manual entry
}

interface Copy {
  id: string; bookId: string; locationId: string; condition: CopyCondition;
  status: CopyStatus; borrower: string | null; dueDate: string | null;
  createdAt: string;
}

interface LoanEvent {
  id: string; copyId: string; kind: 'out' | 'return' | 'lost' | 'note';
  by: string; at: string; note?: string;
}

interface ShelfLocation { id: string; name: string; room: string; capacity: number }

interface Settings { goalBooksPerMonth: number; goalPagesPerMonth: number }
```

All amounts/locations are plain JSON-serializable values. `cover` is a small
spec `{ palette, ornament, initials }` rendered by a `<Cover />` component — no
images to fetch, works offline, looks designed.

## 4. Routes

| Route | Screen |
|---|---|
| `/` | Home (goal ring, current reading, alerts, recent) |
| `/library` | Library list (search/filters/sort) |
| `/library/:id` | Book detail sheet / page |
| `/discover` | Swipe deck + spice filter + pairing panel |
| `/shelves` | Physical library manager |
| `/stats` | Charts & numbers |
| `/settings` | Settings / export / reset |

Router: `react-router-dom@7` (history-less hash fallback not needed — nginx
serves the SPA). Screens are `React.lazy()`-loaded for fast initial bundle.

## 5. Stack & architecture

**Package/runtime: bun 1.4.5** for install, scripts, and the dev server.
Everything is a client-side SPA; no backend in v1.

| Concern | Choice | Version |
|---|---|---|
| Framework | React + React DOM | 19.3.1 |
| Language | TypeScript | **6.0.3** (see risk R1 — 7.1.2 is deliberately deferred) |
| Build | Vite | 8.4.x |
| Styling | Tailwind CSS (+ @tailwindcss/vite) | 4.3.5 |
| Routing | react-router-dom | 7.18.x |
| State | zustand + persist (localStorage) | 5.1.1 |
| Animation | framer-motion (swipe deck, sheets) | 15.0.x |
| Barcode | @zxing/browser `BrowserMultiFormatOneDReader` (ISBN-13/EAN/UPC) | 0.2.1 |
| Icons | lucide-react | 1.95.0 |
| Fonts | @fontsource-variable/fraunces + inter | 5.3.2 |
| PWA | vite-plugin-pwa (generateSW + autoUpdate) + @vite-pwa/assets-generator | 2.0.0 / 2.0.0 |
| Tests | vitest + @vitest/coverage-v8 | 5.1.x |
| Lint | eslint + typescript-eslint + react-hooks + react-refresh | 10.x / 8.77 / 7.1.1 / 0.5.x |
| TS types | @types/react, @types/node | 19.3.4 / 26.6.x |

**Architecture:** `src/` split into `lib/` (model, seed, stats, dates, loans —
pure functions), `store/` (zustand store, persisted), `components/` (shared
UI: shell, Cover, RatingStars, Sheet, Stat, Charts), `screens/` (one file per
route), `test/` (vitest). Pure logic in `lib/` is unit-tested; the store is
tested via actions. Charts are hand-rolled SVG (no chart library).

**Infrastructure:** `infra/` (OpenTofu/Terraform) — the Firebase backend (GCP
project, Firestore, App Check enforcement) — applied via **Terrakube**, never
locally. Terraform config lives in the repo; state stays in Terrakube. See
§11 and `docs/terrakube.md`.

**PWA:** standalone display, theme colors (`#3b2718` espresso, background
`#f3e8d7`), generated icons (SVG → PNGs incl. maskable), `generateSW`,
precache the shell, offline from first load. Updates: `prompt`-mode — the
plugin registers the SW, and when a new version is waiting — a real
waiting worker, detected by the plugin — a small modal offers to reload
(it never fires on a first-ever load). Clicking Refresh sends SKIP_WAITING;
the SW takes control and the page reloads into the new version.

**Testing:** unit tests for stats/streaks/loans/goals/store actions, ISBN-13
checksum validation, and scan-result → form-prefill mapping (pure functions,
no camera/network in tests — metadata lookup is mocked behind a provider
interface); a `bun run build` gate; `bun run test` and `bun run lint` in CI.
The security gate — `.github/workflows/security.yml` (gitleaks + `bun pm
scan` + opengrep code-smell scan) plus the pre-commit hook — exists from M1,
before the app does.

## 6. Containerization (spec now, implement at M7)

All tooling stays inside a container; the app is a static SPA.

- **Build stage**: `oven/bun:1.4.5` — `bun install --frozen-lockfile` →
  `bun run build` (tsc + vite; emits `dist/`)
- **Serve stage**: `nginxinc/nginx-unprivileged:alpine3.24` (non-root, port
  **8080**, no root processes, runs as uid 101)
- **nginx.conf**: SPA fallback (`try_files $uri /index.html`), immutable
  caching for `/assets/*`, `Cache-Control` for `/index.html` (no-cache),
  `/healthz` → `200 OK`, brotli/gzip, security headers (CSP that allows
  self + inline styles, `X-Content-Type-Options`, `Referrer-Policy`)
- **Exposed port**: 8080. `EXPOSE 8080`, `HEALTHCHECK` via `/healthz`
- **Files**: `Dockerfile`, `.dockerignore` (exclude `node_modules`, `.git`,
  `dist`, `*.md`), `nginx.conf`
- **Kubernetes (later)**: Deployment (replicas, resources, `/healthz` probes),
  Service (ClusterIP, port 8080), Ingress/Gateway as needed. Image built by CI,
  pushed to a registry. These are **future work** — this spec only fixes the
  contract (non-root, port 8080, `/healthz`, SPA fallback) that the manifests
  will rely on. Barcode scanning requires a **secure context** — the ingress
  must terminate TLS (HTTPS) for the camera to open; plain HTTP cannot be
  used for scanning in production (localhost in dev is exempt).

Why nginx: battle-tested static serving, non-root, one-file config, simple
health endpoint — cheaper to operate than shipping a custom Node server in a
static-content container.

## 7. Design system

Mobile-first shell: max-width ~430px content on small screens, real layout on
≥lg (sidebar + content). Bottom tab bar (Home / Library / Discover / Shelves /
Stats) with safe-area padding; FAB for Add Book.

**Mood: a cozy bookshop coffee shop** — warm, crafted, parchment-and-espresso.
Soft shadows, rounded corners, no grey-on-white SaaS. Surfaces look like
paper under warm lamp light; nothing feels cold or sterile.

- Palette:
  - background `#f3e8d7` (latte cream) · surface `#fbf5ea` (card cream) ·
    raised `#fff9ef` (popped card)
  - ink `#3b2718` (espresso) — body text, high contrast on all cream
  - accent (primary) `#7c4a2d` (roasted mocha) — buttons with cream text
  - secondary `#9c5e2d` (caramel, honey) — highlights, ring fills, active tab;
  cream text on it = 4.8:1, use it only for fills/large text
  - sage `#6d7f5e` (eucalyptus) — read status, "in good shape", plant touches
  - plum `#7d4b62` — reread / deeper-read accent
- Spice motif: 1–5 flames (`#cf5f2e` filled / `#e4cfae` hollow), level label on
  hover/focus — romance reads as heat, not hearts
- Status palette: want = soft slate blue `#5b7d8a` (resting, 4.1:1 on card) ·
  reading = honey `#9c5e2d` (warm, in progress, cream-on-4.8:1) · read =
  eucalyptus sage `#5f7355` (4.8:1) · reread = plum `#7d4b62` (6.3:1)
- Type: Fraunces (display, cozy serif) + Inter (body), system-fallback stacks
- Cards: rounded-2xl, 1px `#3b2718`/10 borders, warm soft shadow
  `0 1px 2px rgba(59,39,24,.08), 0 10px 28px -14px rgba(59,39,24,.28)`
- Reduced-motion respected; animations are transform/opacity only
- Touch targets ≥ 44px; focus-visible rings in espresso; all icon buttons labeled
- Empty states everywhere, with CTAs; skeleton loading, never spinners

## 8. Data & persistence

**v1 is client-only.** All state — books, copies, loans, shelving, settings —
lives in the browser (localStorage, key `bookbound-v1`), persists across
restarts, and never leaves the device. The web container is stateless:
Kubernetes adds no StatefulSet, no database, no PVC.

What that buys: zero infrastructure, offline-first, instant to deploy.

What it costs: data is browser-local (per profile, per device), and iOS
storage pressure can evict it. Mitigations, all in v1:

- versioned data envelope (`{ version: 1, ... }`) with a `migrate()` path for
  any future schema change
- full JSON **export/import** in Settings — one click backs the whole
  collection up to a file
- **reset to demo data** action for a clean start or demo

**The real persistence arrives with M8 (see §11):** a managed
Firebase backend — Firestore (per-user document collections) for the
collection data, Firebase Auth for accounts — reachable from the SPA with the
Firebase JavaScript SDK. LocalStorage remains as the offline cache /
write-behind buffer; Firestore is the source of truth. That's the "things
are actually persistent" slice, and it is **not in v1**.

Why not heavier options now (recorded as deliberate calls, not oversights):

- **IndexedDB** — nice-to-have; far overkill for single-user, kilobyte-scale
  metadata. Generated SVG covers mean no image blobs are stored by default
  (a book MAY carry one canvas-compressed cover image, ~150KB, stored with the
  book — so the classic case stays dependency-free).
- **SQLite (WASM) / Postgres in k8s** — real query power and no per-request
  pricing, but it puts infra (StatefulSet + PVC + service + migrations) in
  the k8s deploy for a personal-scale collection, and buys nothing Firebase
  doesn't do for $0. Escape hatch documented below.
- **DynamoDB + Cognito** — viable and similarly cheap for a personal app
  (cents/month), but the data model doesn't fit its document-by-partition
  shape well, better-auth has **no DynamoDB adapter** (SQL-only schema), so
  auth and persistence become two separate systems with no shared writer —
  and the whole sync story re-opens. Kept as a documented fallback, not the
  MVP path.

Explicit non-goal for v1: accounts, sync, multi-device, a running database —
the browser is the database. **None of that is needed to ship the three features;**
persistence is the one thing that needs a decision and it's in §11.

## 9. Architecture rules

- Pure logic in `lib/` — no React, no DOM — is imported by UI and unit tests
- Store actions are the only state writers; components never mutate state
  directly
- Every screen is lazy-loaded; `lib/` is shared (not per-screen)
- Network calls in v1: **only** the barcode-metadata lookup when the user
  scans a book — archive.org first (keyless, no IP quotas), with the internal
  `bookbound-worker` proxy (Google Books) as a fallback when archive.org has
  nothing. The lookup fills title/author/year and, when the source supplies
  it, genre (the first Google Books category — e.g. "Biography & Autobiography").
  No telemetry, no fonts/CDN; everything else stays local. Post-MVP (M8+), Firebase SDK calls are the one new
  network path, isolated behind a writer interface
- Secrets: none in v1. No `.env` in the repo (later: Firebase config is
  public-by-design, passed via build-time env on a separate config file —
  never committed). The full security posture is §10

## 10. Security

Security is designed as a constraint on every milestone, not a checklist pass —
the rule of thumb: **fail closed**, **nothing in the repo that can be abused**,
**every gate enforced by tooling** (not by discipline).

### Threat model (what we actually defend against)

The app is a static PWA: no server, no accounts, no backend. Threats ranked:
(1) something secret leaking into the repository, a bundle, or a network
response; (2) data bleeding across users via a misconfigured Firestore rule;
(3) supply-chain / dependency vulnerabilities; (4) container escape and
dependency abuse at the edge. 100% cannot be promised — the honest goal is
fail-closed at every layer plus a forced, fast, auditable path when any layer
breaks.

### Secrets — the real rule

- **v1 ships zero secrets.** No keys, no accounts, no endpoints. The only outbound
  call is Archive.org (keyless, CORS-open). Nothing exists to leak.
- **Firebase client config is *not* a secret** — it is an identifier, public
  by design in the client bundle (it ships in the web app, like a public
  Google Analytics property ID). The gate is **HTTP-referrer-restricted API key
  + Firebase App Check + per-user Firestore security rules**, never the key.
  App Check must be enforced before the SDK can reach Firestore/Auth from a
  browser — without it, the key is not the protection it's sometimes imagined to be.
- **There is no service-account / Admin SDK / signing key anywhere in the repo or
  the client bundle.** If a backend is ever added, those live in server-side
  k8s secrets, never in the image, never in env files, never in git.
- **Google SSO in the SPA uses the public-client (PKCE) flow** — no OAuth client
  secret in the browser. The one credential that could ever be a confidential
  secret stays server-side; minimum: the OAuth client **ID** (public config)
  only.
- **`.env`/`.env.*`/private keys are gitignored** and blocked by the
  pre-commit hook; no `.env` is ever committed (Firebase config is injected at
  build time from a local, ignored config path — public-by-design values, never
  committed or duplicated into the repo).
- **Two-minute revocation (the SLA):** if any credential ever lands in a commit,
  CI fails within seconds → the leaked credential is **revoked/rotated within
  2 minutes** (the runbook below), before it is exposed or reused. Pre-commit
  blocks it entirely so it can never land.

### How the two-minute revocation is enforced

- **gitleaks** runs pre-commit (`git config core.hooksPath scripts/hooks`) and
  in CI on every push (`.github/workflows/security.yml`) — a hit fails the
  commit/push, never silently lands
- **`bun pm scan`** fails the build on known-vulnerable dependencies
- the runbook in `SECURITY.md` is the operational source of truth (detect →
  revoke → rotate → verify → note + document); it is measured in minutes, not
  days, by rehearsing it at M6

### Platform & delivery hardening

- nginx serves the SPA with: `Content-Security-Policy` (self + inline styles
  only — no third-origin scripts, images, connections), `Strict-Transport-Security`
  once TLS terminates at the ingress, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY` (or `frame-ancestors`), `Referrer-Policy: no-referrer`,
  and a `Permissions-Policy` that permits camera for self only (barcode
  scanning) and explicitly forbids everything else
- the web container runs as non-root (`nginxinc/nginx-unprivileged`, uid 101),
  read-only filesystem, `no-new-privileges`, all capabilities dropped, no
  secrets baked into the image
- the SPA is `Cache-Control: no-cache` on `/index.html`; immutable caching
  only on fingerprinted `/assets/*`

### Auth & data (post-MVP)

- **Firestore security rules**: default deny; per-user collections partitioned
  by `request.auth.uid`; read/write only to the owner's data; writes never
  trusted blindly — rules validate shape (required fields, types, size caps)
  in the rule, not the client
- **Sessions**: Firebase Auth tokens are never logged, never persisted beyond
  IndexedDB by the SDK, and are cleared on sign-out; sign-in/sign-out never
  exports data to a third party
- **PII** — only email + uid + optional first/last name + handle, all stored
  in the user's own settings doc (never shared beyond the user's explicit
  invitation — a frozen "Shared by" label — the email / first name / full
  name / handle the owner picks in Settings — is copied into the share doc at
  invite time, display-only, never used for access control). No telemetry, no
  analytics, no crash reporting, no read-side callbacks beyond what the app calls.
  The shared spice-rating cache (`spiceCache/{slug}`) is public data — title /
  author / spice / darkness / permalink, all of it free metadata from readark.app
  — readable by any signed-in user, never containing user content or PII.
- **The shared discovery cache (`discoverCache/{key}`) is the same posture,
  with two extra rules**: (1) it is refreshable (overwritable), because
  bestseller rankings rotate — the cache is a 24h snapshot, not a ledger;
  (2) it is re-normalized at read time, so a poisoned snapshot can't shape
  the UI (bad spice/rank/URLs collapse to null, not to a crash). Only
  https://readark.app/ URLs may render as links or covers
  (`safeReadarkUrl` in `src/lib/readark.ts`), and the 24h TTL rejects both
  stale and future-dated snapshots. The rules validate the envelope — the
  books elements are deep-validated by the client only (the rules engine
  can't iterate arrays).

### Verification gates (enforced by tooling, not discipline)

| Gate | Enforced by |
|---|---|
| No secrets in repo | pre-commit hook + gitleaks (CI) — fail fast, non-negotiable |
| No vulnerable deps | `bun pm scan` in CI |
| No code smells / risky constructs | opengrep (pinned, cosign-verified) in CI — rules repo-owned in `security/opengrep.yml` |
| Permissions scoped | Firestore rules + `App Check` + HTTP-restricted API key (tested) |
| Container posture | non-root image + nginx headers (smoke-tested at M6) |

## 11. Authentication & persistence (post-MVP)

**Status: TODO — the "things are actually persistent" slice, M8/M9 (after M7).**
Not built now; designed here so the MVP leaves a clean crack to widen. The
decision it forces: **which managed persistence + auth to use.** Recommendation
and alternatives recorded below — all require confirming before M8 begins.

### Recommended: Firebase (Firestore + Firebase Auth)

The cheapest honest way to make data real, with zero k8s-side data plane:

- **Firestore** per-user document collections — the whole collection model
  (books / copies / loans / settings) fits it; no image blobs (covers are
  generated SVG), hundreds of docs, tiny reads/writes, all well inside the
  Spark no-cost limits: **1 GiB storage, 20K writes/day, 50K reads/day,
  10 GiB egress** — a personal app runs at $0/month, **far under $7**
- **Firebase Auth** — email + password, passwordless **email link**, and
  **Google SSO** natively, one project config, no backend service, no sync
  server, no Postgres/PVC/StatefulSet. Identity Platform free tier: 50K MAUs;
  no credit card needed on Spark
- Client-side SDK (`firebase` 13.5.x) — the SPA talks to both directly;
  **Firestore security rules** enforce per-user read/write (uid-partitioned
  collections), no trust in the client
- Sync: `onSnapshot` listeners keep the in-memory zustand store warm —
  localStorage stays as offline cache/write-behind; multi-device comes free

### Alternatives (recorded, not chosen)

- **AWS DynamoDB + Cognito** — the user's other instinct, and similarly cheap
  (fractions of $1/month at personal scale; DynamoDB standard ~$0.625/MCU /
  $0.125/RRU + $0.25/GB, Cognito Essentials: free tier 10K MAUs/account).
  Not chosen: the data model doesn't fit a document-by-partition shape;
  **better-auth has no DynamoDB adapter**, so auth and data would be two
  separate systems with no shared writer; and the whole sync design
  re-opens. Fine as a documented fallback if we'd rather stay in AWS.
- **Supabase** — Postgres + Auth, free tier (2 active projects, 50K MAU,
  500 MB) — an excellent SQL-shaped alternative; chosen against on account of
  the 7-day inactivity pause (data stops syncing when the project idles) and
  the 2-project limit, which are awkward for a live-once/sync-forever app.
- **Self-hosted Postgres in k8s** — max control, most ops: StatefulSet + PVC +
  service + migrations + TLS for ingress; unnecessary for personal scale.

### Infrastructure as code (Firebase)

The M8 Firebase backend is written in OpenTofu/Terraform — not applied by
hand from the console. `infra/` (in this repo) is the source of truth:
GCP project, Firestore services, the Firestore default database
(**delete-protected**, `ABORT` deletion policy), and App Check enforcement for
Firestore and Auth. Applied by **Terrakube** (VCS-connected, see
`docs/terrakube.md`), with state stored by Terrakube, not in the repo.

What Terraform does NOT deploy (kept as console/CLI steps, documented in
`infra/README.md`): Firebase Auth sign-in providers, App Check reCAPTCHA site
keys, and the Firestore security rules file — deployed separately
(`firebase deploy --only firestore:rules`). Credentials for the executor live
in Terrakube's own credential store, never in the repo.

### Shape of the work (post-MVP, not built)

- **M8**: Firebase project via Terraform (`infra/`, applied via Terrakube) +
  Auth (email/password or magic link), Firestore per-user collections +
  security rules, sync from localStorage (one-time upload of the existing
  collection on first sign-in, then live sync), Settings sign-in/out,
  sync-status indicator in the shell
- **M9**: Google SSO — one provider checkbox + Google Cloud OAuth client
  **ID** via the SPA's public-client/PKCE flow (consent screen + authorized
  redirect URI; **no client secret in the browser**), no new architecture
- **Privacy**: auth data (email, sessions) is managed by Firebase — emails
  visible to Google only; no other PII; SSO is opt-in
- **v1 keeps exactly its current shape** — no sign-in screen, no accounts, no
  network, no Postgres. Everything in §8 stays true; the JS SDK stays out of
  the v1 bundle

## 11bis. Library sharing (cohabitation)

Sharing invites another person to read or manage a library — designed for
co-living partners. Built with the sharing rules (emulator-verified) — not a
separate app or backend.

- **Data model** — an invitation lives at top-level `shares/{shareId}`
  (ownerId + ownerEmail + exactly one of `targetEmail` (email invite) or
  `targetHandle` (handle invite) + role `librarian|patron` + status
  `pending|accepted` + createdAt + frozen display label `ownerLabel` copied
  at invite time). The owner creates it; the target — by email or by handle —
  accepts it in-app (or leaves by deleting the share, pending or accepted —
  access is cut at the next read); the owner revokes by deleting; the target
  declines a pending share by deleting it. No email is sent: invitation and
  acceptance are entirely in-app. The deterministic share id is
  `${ownerId}__${slug(targetKey)}` where the target key is the target email or
  handle.
- **Membership** — acceptance creates a doc at
  `users/{targetUid}/memberships/{ownerId}` with `{ ownerId, role, shareId,
  acceptedAt }`. It is the only access grant and is created only after a live
  accepted share is verified in the rules (email match, accept state, role
  match, same owner).
- **Roles** — Patron = read-only access to the owner's books/copies/loans/
  locations. Librarian = read + write: checkout/return, and add/edit/delete
  books (and copies in the shelves tab via the shared book form). Access is
  cut at the next read when the owner revokes (or the target leaves) — the
  rules check the live share, not just the membership doc.
- **What the owner presents** — Settings → Name & handle has a "Shared by"
  picker: **Email, first name, full name, or handle** (no "none" — a share
  always shows who shared it). The choice is frozen into the share as
  `ownerLabel` at invite time (display-only, not used for access control).
  Handle invites always present as the handle (the point of a handle invite
  is to be addressed by it). Every shared view — the pending banner, the
  Library's inline shared books, the shared library header, the add-book picker
  — shows "Shared by <label>".
- **UI** — Settings → "Share your library" — the owner sees who they've
  shared with inline ("With access" — target, role, Revoke; "Pending" —
  target, Cancel), and invites via a small "Invite" button (the sheet is
  invite-only: **By email** or **By handle**). Home → pending-invitation
  banner only. The Library shows owned + shared books inline, tagged "Shared
  by" and routed to `/shared/:ownerId` — the shared screen is where librarians
  add/edit/delete books and checkout/return. The add-book sheet (the + FAB)
  lets a librarian-as-target pick WHICH shared library to add a book to
  ("My library" + each Librarian-shared library), and the shelf picker on
  the shared add-book form places a copy on an existing shelf. The shared
  library screen has a Leave button for the target (any status).
- **Rules under test** — `bun run test:rules` (emulator): invitation
  lifecycle, membership verification (no membership without a proven
  invitation), cross-user read access, revoke cutting access, role
  separation (librarian writes vs patron read-only), the owner's
  pre-check read of a nonexistent share in its own id space (the
  invite flow — the deterministic share id `${ownerId}__${slug}` scopes it).
- **Pre-check scoping** — the client reads the share doc before writing
  (to warn about an already-pending invite). A nonexistent share is
  denied by default; the rules allow the read only when the share id's
  owner segment equals `request.auth.uid` — another owner's id space
  stays sealed.
- **Case-insensitive email matching** — the client stores `targetEmail`
  lowercased, but email/password sign-in keeps the typed casing in the
  auth token. The rules compare with `.lower()` on both sides, so a
  mixed-case email still accepts invitations.

## 12. Performance budget

- Initial JS (gz) ≤ 250 KB — lazy screens + fonts-on-interaction discipline
- `LCP` < 2.5 s on a mid-tier phone on a decent connection (measured in M7)
- Images: none (inline SVG covers), fonts preloaded, `preconnect` not needed

## 13. Milestones

- **M0** this spec — ✓ done
- **M1** scaffold: bun, Vite 8, Tailwind 4, TS 6, ESLint 10, Vitest, PWA shell, README
- **M2** Library tracking: model, seed, Home, Library, Detail, Settings
  (export/import), **barcode scanning** (scanner sheet, ISBN-13 validation,
  Archive.org metadata prefill)
- **M3** Physical library: copies/locations, Shelves, loans (+overdue alerts on Home)
- **M4** Romance discovery: discovery pool, swipe deck, pairing, **Spice Counter**
  (flame scale + filter + badges + spice distribution in stats)
- **M5** Stats + streak/goals + polish
- **M6** PWA polish + container build + smoke test (port 8080, `/healthz`)
- **M7** QA pass, README, final commit — Kubernetes manifests afterwards

**TODO (post-MVP, after M7) — see §11 for the persistence decision:**

- **M8** Actually-persistent data (TODO): Firebase project via Terraform
  (`infra/`, applied via Terrakube), Firestore + Firebase Auth, per-user
  collections + security rules, email/password or email-link sign-in,
  localStorage → Firestore sync (one-time upload on first sign-in, then
  `onSnapshot` live sync), Settings sign-in/out, sync-status indicator in
  the shell
- **M9** Google SSO (TODO): enable the Google provider in Firebase Auth, pick
  a Google Cloud OAuth client **ID** (public client — PKCE flow, authorized
  redirect URI + consent screen; no OAuth secret in the browser), link/unlink
  account UI — one provider, one credential, no new architecture

## 14. Risks & decisions

| # | Risk / decision | Call |
|---|---|---|
| R1 | TS 7.1.2 exists but typescript-eslint 8.77.0 only supports TS <6.1.0 → lint breaks | Pin **TypeScript 6.0.3**. Re-evaluate on TS 6.1+ having official typescript-eslint support |
| R2 | Single-user client-only data in localStorage | Accept for v1. Export/import in settings; document that iOS/Safari evicts nothing but Back-button bugs must be tested; real persistence arrives in M8 (Firestore, §11) |
| R3 | Swipe deck on touch | framer-motion drag + spring-back; verify on real iOS/Android in M4 (or at least the browser drag + keyboard paths) |
| R4 | Fictional seed data | All titles/authors are original — no real book metadata copied (covers are generated SVG) |
| R5 | App name & scope sign-off | "Bookbound" is a working name — confirm before M1 |
| R6 | Camera + metadata lookup are browser-dependent | Scope to rear-camera ISBN scan on desktop/Android/iOS Chrome/Safari/Firefox via @zxing/browser; metadata lookup is best-effort (offline ⇒ ISBN-only form); failure never blocks cataloging |
| R7 | Auth + persistence add a managed-backend dependency + account data migration — the biggest architecture change | Deferred to post-MVP on purpose; spec only fixes the shape (Firestore + Firebase Auth, §11), no code yet. If it triggers before M7, stop and re-scope |

## 15. Open questions for Dan

1. **Name & scope** — approve "Bookbound" and the three-feature mashup, or adjust?
2. **Priority** — is Library tracking → Physical library → Romance discovery the right build order?
3. **Seed data** — fictional titles + ~25 demo copies, or do you want to start
   with an empty library?
4. **Export/import JSON** in the MVP — yes/no? (My call: yes, cheap, backs up the app.)
5. **Container** — are we committed to `nginx-unprivileged` + port 8080 (the
   spec's contract for the later k8s manifests)?
6. **Persistence** — Firebase (recommended, §11) vs. DynamoDB + Cognito vs.
   Supabase — and email/password vs. email-link sign-in?

# Bookbound — Product & Technical Spec

> Status: **draft for review** · Last updated: 2026-12-22 · Owner: Dan Manners

---

## 1. Product summary

**Bookbound** is a mobile-first, installable PWA for book management that mashups
three tools into one app:

| Pillar | Analogy | What it gives you |
|---|---|---|
| **A. Library tracking** | Goodreads | Shelves (want to read / reading / read / re-read), 5-star ratings, reviews & notes, reading progress, reading goals, stats, **barcode scanning** for quick cataloging |
| **B. Romance discovery** | romance.io | Spice-flame rated (1–5), trope-tagged romance novels, a swipe-style deck (right = want-to-read, left = pass), and pairing suggestions — "what else pairs with what you've read" |
| **C. Physical library** | Shelf manager | Where physical copies live (rooms/shelves with capacity), conditions, checkout/return tracking for borrowers, overdue alerts |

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

### Pillar A — Library tracking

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

### Pillar B — Romance discovery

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
- **Pairing**: given the top card, surface books in *your library* sharing ≥2
  tropes, ranked by overlap; each row shows "why it pairs" + your rating
- **Pool state**: seen/passed titles persisted; user adds real titles from any
  screen (Add Book), which removes them from the pool

### Pillar C — Physical library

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

**PWA:** standalone display, theme colors (`#3b2718` espresso, background
`#f3e8d7`), generated icons (SVG → PNGs incl. maskable), `generateSW`,
`autoUpdate`, precache the shell. Offline works from first load.

**Testing:** unit tests for stats/streaks/loans/goals/store actions, ISBN-13
checksum validation, and scan-result → form-prefill mapping (pure functions,
no camera/network in tests — metadata lookup is mocked behind a provider
interface); a `bun run build` gate; `bun run test` and `bun run lint` in CI
(CI is a later milestone, but the scripts exist from M1).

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

**Short answer: there is no database server in v1.** The app is a static SPA;
all state — books, copies, loans, shelving, settings — lives in the browser
(localStorage, key `bookbound-v1`), persists across restarts, and never leaves
the device. Kubernetes / the container have **no data plane**: no StatefulSet,
no database, no PVC. The web container is stateless.

What that buys: zero infrastructure, offline-first, instant to deploy, and
microseconds of reads on a single device.

What that costs: data is browser-local (per profile, per device). iOS/Safari
can evict data under storage pressure; a user clearing site data loses their
collection. Mitigations, all in v1:

- versioned data envelope (`{ version: 1, ... }`) with a `migrate()` path for
  any future schema change
- full JSON **export/import** in Settings — one click backs the whole
  collection up to a file
- **reset to demo data** action (DevTools/seed) for a clean start or demo

Why not the heavier options now (recorded as deliberate calls, not oversights):

- **IndexedDB** — nice-to-have; far overkill for single-user, kilobyte-scale
  metadata. Generated SVG covers mean no image blobs are stored at all, so
  there is no payload to justify it yet.
- **SQLite (WASM)** — real query power, but it puts SQL/WASM in the bundle and
  adds infra that saves the user from nothing at this scale.
- **Backend (Postgres + API, in k8s)** — the natural future step, with the
  first slice already on the roadmap (see §11 **M8**, TODO: email auth). The
  entire data model is plain serializable JSON, so a service can attach later
  without rework: same shapes, new writer. Accounts, sync, multi-device and
  sharing all live behind that wall. **Explicitly future work, not in v1.**

Explicit non-goal for v1: a running Postgres or any k8s-managed database. The
container ships no data, the app never asks for one, and persistence is the
browser's job.

## 9. Architecture rules

- Pure logic in `lib/` — no React, no DOM — is imported by UI and unit tests
- Store actions are the only state writers; components never mutate state
  directly
- Every screen is lazy-loaded; `lib/` is shared (not per-screen)
- No external network calls in v1 — no REST, no telemetry, no fonts/CDN
- Secrets: none. No `.env` in the repo

## 10. Future: authentication & sync

**Status: TODO, post-MVP (after M7)** — tracked as **M8** in the milestones.
Not built now; designed here so the MVP leaves a clean crack to widen.

**Auth approach.** Basic **email-based authentication**, self-hosted:
`better-auth` 1.7.x (MIT, TypeScript, framework-agnostic) on a small backend
service. It ships exactly what's needed with no rework of the model:

- email + password (bcrypt) with email verification, sign-in rate limiting,
  and password reset
- **magic-link** (passwordless) as an alternative sign-in path, via the
  `magic-link` plugin — the "just email me a link" flow is likely the better
  MVP for a personal app
- **Google SSO** on the same config — `socialProviders.google` + the Google
  OAuth client — the "later" slice of this TODO (**M9**), not a new
  architecture
- session management, account linking/unlinking, rate limiting, TypeScript
  session inference out of the box

**Shape of the backend (post-MVP, not built):**

- New `api/` service in the repo (bun container, `oven/bun` base) beside the
  web container. Postgres in k8s (StatefulSet + PVC + Service), with
  **Drizzle ORM** + the better-auth schema (`user`, `session`, `account`,
  `verification`).
- Sync: on first sign-in the browser's local collection uploads as the
  account's seed of truth; subsequent reads/writes come from the API and
  re-hydrate the existing zustand/persist store — no client-side rework,
  just a writer swap
- Email delivery via SMTP (self-hosted) or a managed transactional email
  provider behind a single `email` adapter — never vendor-locked to it
- The nginx SPA is unchanged: same container, same port, same `/healthz` —
  the backend is an additional Deployment behind the same ingress

**Privacy:** auth data (email, sessions) lives entirely on our side; the app
stores no other PII; SSO is opt-in, not required

**What v1 does NOT do:** no sign-in screen, no accounts, no sync, no
backend. The MVP keeps the current client-only, single-user, localStorage
model and everything in §8 stays true.

## 11. Performance budget

- Initial JS (gz) ≤ 250 KB — lazy screens + fonts-on-interaction discipline
- `LCP` < 2.5 s on a mid-tier phone on a decent connection (measured in M7)
- Images: none (inline SVG covers), fonts preloaded, `preconnect` not needed

## 12. Milestones

- **M0** this spec — ✓ done
- **M1** scaffold: bun, Vite 8, Tailwind 4, TS 6, ESLint 10, Vitest, PWA shell, README
- **M2** Pillar A library: model, seed, Home, Library, Detail, Settings
  (export/import), **barcode scanning** (scanner sheet, ISBN-13 validation,
  Archive.org metadata prefill)
- **M3** Pillar C: copies/locations, Shelves, loans (+overdue alerts on Home)
- **M4** Pillar B: discovery pool, swipe deck, pairing, **Spice Counter**
  (flame scale + filter + badges + spice distribution in stats)
- **M5** Stats + streak/goals + polish
- **M6** PWA polish + container build + smoke test (port 8080, `/healthz`)
- **M7** QA pass, README, final commit — Kubernetes manifests afterwards

**TODO (post-MVP, after M7):**

- **M8** Email authentication (TODO): backend service (bun + better-auth +
  Drizzle + Postgres), email verification, magic-link or password sign-in,
  data migration from localStorage to the per-account store, sign-in/out in
  Settings, sync-status indicator in the shell
- **M9** Google SSO (TODO): add Google as an OAuth provider on the same
  better-auth config, pick a Google Cloud OAuth client (client ID/secret,
  consent screen + redirect URI), link/unlink account UI — no architecture
  change, just one provider and one credential

## 13. Risks & decisions

| # | Risk / decision | Call |
|---|---|---|
| R1 | TS 7.1.2 exists but typescript-eslint 8.77.0 only supports TS <6.1.0 → lint breaks | Pin **TypeScript 6.0.3**. Re-evaluate on TS 6.1+ having official typescript-eslint support |
| R2 | Single-user client-only data in localStorage | Accept. Export/import in settings; document that iOS/Safari evicts nothing but Back-button bugs must be tested; future backend attach point is the model |
| R3 | Swipe deck on touch | framer-motion drag + spring-back; verify on real iOS/Android in M4 (or at least the browser drag + keyboard paths) |
| R4 | Fictional seed data | All titles/authors are original — no real book metadata copied (covers are generated SVG) |
| R5 | App name & scope sign-off | "Bookbound" is a working name — confirm before M1 |
| R6 | Camera + metadata lookup are browser-dependent | Scope to rear-camera ISBN scan on desktop/Android/iOS Chrome/Safari/Firefox via @zxing/browser; metadata lookup is best-effort (offline ⇒ ISBN-only form); failure never blocks cataloging |
| R7 | Auth adds a backend + accounts + data migration — the biggest architecture change | Deferred to post-MVP on purpose; spec only fixes the shape (bun api service + Postgres + better-auth), no code yet. If it triggers before M7, stop and re-scope |

## 14. Open questions for Dan

1. **Name & scope** — approve "Bookbound" and the 3-pillar mashup, or adjust?
2. **Pillar priority** — is Library → Physical → Discovery the right build order?
3. **Seed data** — fictional titles + ~25 demo copies, or do you want to start
   with an empty library?
4. **Export/import JSON** in the MVP — yes/no? (My call: yes, cheap, backs up the app.)
5. **Container** — are we committed to `nginx-unprivileged` + port 8080 (the
   spec's contract for the later k8s manifests)?
6. **Auth (post-MVP)** — password vs. magic-link (or both? better-auth
   supports either) — and self-hosted Postgres (vs. a managed database) for
   the future backend?

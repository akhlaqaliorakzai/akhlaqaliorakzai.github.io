# Creator League V1 — Netlify Free Deployment Feasibility Audit

**Task type:** Read-only investigation. No code, test, configuration, dependency, or environment
file was modified. No database was created, migrated, reset, or written to. No branch was
created, switched, or pushed. Nothing was committed or deployed.

**Audit date:** 2026-12-29. **Branch:** `backup/pre-sync-full-state-2026-12-25`, HEAD
`d93589caf9a086adcb83afd4523c50ae99776a4f` (unchanged throughout). **Companion document:**
`docs/NETLIFY_FREE_DEPLOYMENT_ARCHITECTURE_RECOMMENDATION.md` (the decision-oriented summary —
read that one first if short on time; this document is the full evidence trail behind it).

**Method:** direct source-code inspection (Read/Grep/Bash, read-only) for everything about the
current application, plus live research against official provider documentation for everything
about external services. Every external fact below is cited with its source URL and the date
this audit treated it as current (2026-12-29) — provider pricing/limits can and do change;
nothing here should be treated as permanently fixed. Where official documentation was ambiguous,
contradictory, or could not be pinned to one exact quote, that is stated explicitly rather than
guessed.

---

## 0. Headline verdict (expanded in §9)

**FEASIBLE WITH MODIFICATIONS.** The frontend can move to Netlify Free essentially as-is. The
backend cannot move as-is — it needs either a moderate set of code changes (the officially
"stable" path) or adoption of a currently Early-Access Netlify feature (the architecturally
better-fitting, but less proven, path). The database and file storage both need to move off
"local disk, same machine as the app" to a managed, persistent service regardless of which
backend path is chosen — neither Netlify Free option changes that requirement. None of this is
free of real risk, and several items in the existing `docs/CREATOR_LEAGUE_V1_FINAL_READINESS_REVIEW.md`
(no Privacy Policy, no backup plan, no monitoring) remain **launch blockers independent of
hosting choice** — Netlify does not solve any of them by itself.

---

## 1. Frontend inspection

### 1.1 Build command, publish directory, environment variables
- **Build command:** `tsc -b && vite build`, confirmed from `package.json:8`. This both
  typechecks and builds — if typechecking fails, the build fails, which is the correct behavior
  for a CI/CD build step (Netlify would treat a non-zero exit as a failed deploy, never publishing
  a broken build).
- **Publish directory:** `dist/` — Vite's own default output directory, unchanged
  (`vite.config.ts` sets no custom `build.outDir`). Netlify's framework auto-detection recognizes
  Vite projects and defaults to this exact command/directory; this is one of the officially
  documented, zero-configuration frameworks Netlify lists.
- **Required environment variables at build time** (confirmed via `.env.example` and
  `src/services/api-client.ts:1`):
  - `VITE_API_URL` — the backend's base URL. **Baked into the built JS bundle at build time**, not
    read at runtime — this is a Vite characteristic, not a Netlify one. A wrong value here means
    rebuilding, not just restarting.
  - `VITE_GOOGLE_CLIENT_ID` — optional, a public OAuth client identifier (not a secret).
  - Confirmed in `CREATOR_LEAGUE_V1_FINAL_READINESS_REVIEW.md`'s own environment-variable table:
    "`VITE_API_URL` | Frontend | Effectively required, **no runtime validation**... The frontend
    has no equivalent build-time check for `VITE_API_URL`" — this is a pre-existing gap, not
    something Netlify introduces; a bad value simply produces a frontend that silently calls the
    wrong API host, with no startup error anywhere.

### 1.2 Routing, base path, asset paths
- `vite.config.ts:9`: `base: "/"`, with an explicit comment that this is deliberate for serving
  "at the account root, not a project subpath." This is **compatible with Netlify's default root
  serving** (a Netlify site's primary domain also serves from the root) with no change needed.
- **Router:** `src/app/router/index.tsx:1,66` uses React Router's `createBrowserRouter` — real
  client-side routing via the History API, not hash-based routing. This means **a server/CDN-side
  SPA fallback rule is required**: any direct navigation or hard refresh on a route like
  `/app/creator/campaigns` must be served `index.html` (status 200, not a redirect), letting React
  Router take over client-side. GitHub Pages currently handles this via its own separate
  mechanism; Netlify requires an explicit rule. **This is a required new configuration file**
  (`netlify.toml` or `public/_redirects`), not a code change — e.g. a `/* /index.html 200` rewrite
  rule. No existing file of this kind exists in the repository today (confirmed: no `netlify.toml`
  anywhere in the repo).
- **Hardcoded production-origin references** that assume `https://akhlaqaliorakzai.github.io`
  specifically, confirmed via direct grep:
  - `src/constants/seo.ts:19`: `export const PRODUCTION_ORIGIN = "https://akhlaqaliorakzai.github.io"` — used to build every page's canonical `<link>` tag (`src/hooks/use-document-meta.ts:90`).
  - `public/robots.txt`: `Sitemap: https://akhlaqaliorakzai.github.io/sitemap.xml`.
  - `public/sitemap.xml`: all three listed URLs (`/`, `/start-campaign`, `/tracking`) hardcoded to
    the same origin.
  - **These three locations need a decision, not an automatic fix:** if Netlify becomes the real
    production domain, these need updating to the new domain (a small, mechanical change — one
    constant plus two static files). If Netlify is only a staging/preview environment and GitHub
    Pages remains production, these should stay exactly as they are. This is one of the "decisions
    requiring approval" in the companion document, not something this audit resolved unilaterally.

### 1.3 API URL handling and cross-origin cookie implications
- `src/services/api-client.ts:49,77,93`: every fetch call uses `credentials: "include"` — the
  frontend has always been built assuming the backend lives on a **different origin** than the
  frontend (confirmed independently by `docs/BACKEND_ARCHITECTURE_DECISION.md:26-29`: "The
  frontend is deployed as a static site on `akhlaqaliorakzai.github.io`; the API will live on a
  different host. That makes this a **cross-origin** setup"). This is a pre-existing, deliberate
  design decision, not a new complication Netlify introduces — whatever backend-hosting decision
  is made, the frontend/backend cross-origin cookie handling (`SameSite=None; Secure` — already
  implemented, see §2.4) continues to apply unchanged.

### 1.4 Custom domains and HTTPS on Netlify Free
**Confirmed via live research against official Netlify documentation (netlify.com/pricing,
docs.netlify.com, accessed 2026-12-29):** custom domains are supported on the Free plan with
automatically-provisioned free TLS (Let's Encrypt), no separate certificate cost, and no
documented hard cap on the number of custom domains per site. Branch deploys and Deploy Previews
are included free and unlimited, and — notably — Netlify's own documentation states every deploy,
**including deploy previews, gets its own isolated server instance** when using the newer "Netlify
Server" primitive (see §2.2) — a genuinely isolated staging environment per branch, at no
additional cost on Free.

### 1.5 Changes required — frontend summary
| Change | Type | Why |
|---|---|---|
| Add `netlify.toml` or `public/_redirects` with a SPA fallback rule | New config file | `createBrowserRouter` needs server-side rewrite support Netlify doesn't provide by default |
| Set `VITE_API_URL` to the real backend URL as a Netlify environment variable | Config, no code change | Build-time-baked value; must point at wherever the backend ends up |
| Decide and, if needed, update `PRODUCTION_ORIGIN` + `robots.txt` + `sitemap.xml` | Small code + static-file change, contingent on a decision | Only needed if Netlify becomes the real production domain |

No other frontend code change was identified as required.

---

## 2. Backend compatibility inspection

### 2.1 Current entry point and structure
- `backend/src/app.ts` exports a single `createApp()` factory returning a configured Express
  `app` instance with **no `app.listen()` call inside it** — that only happens in
  `backend/src/server.ts:6`, a 9-line file that imports `createApp()` and calls `.listen()`. This
  separation is exactly the shape a serverless adapter needs: `createApp()` can be reused
  unmodified by a function handler, while `server.ts` stays as the normal long-running-process
  entry point for any non-serverless hosting choice.
- **Middleware order** (`app.ts:28-40`): `trust proxy` → CORS → `express.json()` → cookie-parser
  → session → CSRF bootstrap → CSRF enforcement → routes → 404 handler → error handler. This order
  is correct and unaffected by hosting choice.
- **16 route modules** mounted under `/api/*` (confirmed by listing `backend/src/modules/*/*.routes.ts`):
  auth, creators, creator-campaigns, brands, brand-campaigns, admin, admin-campaigns,
  admin-social-metrics, admin-referrals, admin-wallets, admin-payments, admin-billing,
  brand-billing, notifications, campaign-inquiries, admin-campaign-inquiries. **Every one of these
  is affected equally** by whichever backend-hosting path is chosen — there is no route-specific
  compatibility concern; the compatibility question is architectural (how the whole Express app is
  invoked), not per-route.
- **No scheduled/background jobs, no cron, no WebSocket or Server-Sent-Events usage anywhere** —
  confirmed by a targeted search for `setInterval`/`setTimeout`/cron libraries/`res.write`/`ws`/
  `socket.io`/`EventSource` across `backend/src`: zero genuine matches. The in-app notification
  feature is poll-based (the frontend's `NotificationBell` polls every 45 seconds — confirmed in
  prior QA work on this codebase), not pushed from the server. **This means there is no
  long-running-connection or scheduled-task incompatibility to resolve at all** — a genuine
  strength for serverless compatibility.
- `process.exit(1)` is called on invalid environment configuration at startup
  (`backend/src/config/env.ts:32`). This is a deliberate fail-loud safety property, but in a
  serverless function context a startup-time `process.exit` would manifest as a confusing
  cold-start crash rather than a clean pre-deploy error — worth a manual verification step after
  any real deployment, not a code defect.

### 2.2 Two viable backend-hosting paths on Netlify, with materially different trade-offs

**Path A — Netlify Functions (classic) + `serverless-http`.** This is Netlify's long-established,
officially documented, generally-available pattern for Express apps
(docs.netlify.com/frameworks/express, confirmed via live fetch, 2026-12-29). It requires:
- Adding the `serverless-http` package (a new dependency — not currently installed; confirmed
  absent from `backend/package.json`) to wrap `createApp()`'s exported app in a Lambda-compatible
  handler.
- Living with AWS Lambda's request/response model: confirmed via official Netlify docs that
  synchronous Functions have a documented execution model with a buffered request/response and a
  binary-payload base64 encoding overhead; the exact numeric ceiling (commonly cited as 6MB raw /
  roughly 4.5MB of usable binary payload after base64 inflation) was corroborated across multiple
  sources during this audit's research but **could not be pinned to a single verbatim official
  quote** despite three direct documentation fetches — treat the exact number as "well-corroborated,
  not individually quote-sourced," and verify empirically before relying on it. **This directly
  threatens the existing 10MB payment-evidence upload limit** (`MAX_EVIDENCE_FILE_BYTES` in
  `backend/src/utils/file-storage.ts:26`) — a 10MB file, proxied through a classic Function in one
  request, may not fit. See §4.4 for the resulting required architecture change.
- A persistent-connection problem for both Prisma and the session store: `backend/src/middleware/session.ts:13`
  creates `new pg.Pool({ connectionString: env.DATABASE_URL })` at module scope, and
  `backend/src/db/prisma.ts` creates a single `PrismaClient` the same way — both patterns assume a
  long-lived process. In a Lambda-style function, **every cold-start container risks opening its
  own new set of connections**, and concurrent invocations can exhaust a small Postgres
  connection limit. Prisma's own official documentation
  (prisma.io/docs/orm/v6/prisma-client/deployment/serverless/deploy-to-netlify, confirmed via
  direct fetch) states this plainly: *"every function invocation may result in a new connection to
  your database which can quickly run out of open connections"* and recommends either Prisma
  Accelerate (a paid add-on) or a pooled/PgBouncer-style connection string from the database
  provider itself (available free from some providers — see §3).
- A required `schema.prisma` change: Prisma's own Netlify deployment guide states, in its own
  words, that without setting `binaryTargets` for the deploy target, *"your deployed code will have
  an incorrect query engine deployed with it and will not function."* For Node 20 (the version this
  project's CI already uses — `.github/workflows/deploy.yml`), the documented required value is
  `binaryTargets = ["native", "rhel-openssl-3.0.x"]`.
- A degraded (not broken, but weakened) rate-limiter: `backend/src/middleware/rate-limit.ts` uses
  `express-rate-limit` with no custom `store` option, meaning it defaults to an in-memory counter.
  Confirmed by direct source reading — this counter lives inside one process's memory. Across
  multiple concurrent serverless function instances, **each instance has its own independent
  counter**, so the documented login/registration limit (10 attempts/15 min in production per
  `authRateLimit`) and the public campaign-inquiry limit (5/15 min per `campaignInquiryRateLimit`)
  both become *per-instance* rather than *global* — a real, if modest, security/abuse-prevention
  weakening that a shared store (e.g. a Redis-backed rate-limit store) would fix, at the cost of
  another paid or free-tier-limited external dependency.

**Path B — "Netlify Server" (Early Access as of November 2026).** Confirmed via Netlify's own
changelog (netlify.com/changelog/2026-11-10-netlify-server-early-access) and
docs.netlify.com/build/server/get-started: this is a materially different, newer primitive that
**runs an Express app exactly as it already is today, with no adapter and no `serverless-http`**.
Netlify's own documentation states persistent in-memory state and connection pools "created once at
module top-level" are expected and supported — this is precisely the `pg.Pool`/`PrismaClient`
singleton pattern already in this codebase, unmodified. Confirmed Free/Personal-tier limits: 1
instance, 32 concurrent requests, scale-to-zero after 5 minutes of inactivity, a 30-minute maximum
single-request duration, an 8-hour maximum instance lifetime, and a `429` response when over
capacity. Crucially, because this runs as a real (if ephemeral-after-idle) server process rather
than a per-invocation Lambda, **it does not have classic Functions' base64/6MB synchronous payload
ceiling**, and the connection-pool-per-invocation problem described above does not apply the same
way — a pool is created once when the instance wakes, not once per request. **The explicit,
unavoidable caveat:** Netlify's own documentation labels this "Early Access" — its APIs, limits,
and behavior are stated to be subject to change, and it has not been running in general
availability long enough for this audit to find independent production track-record evidence.
Adopting it means accepting that risk knowingly, not a reason to rule it out outright.

| | Path A: Functions + `serverless-http` | Path B: Netlify Server (Early Access) |
|---|---|---|
| Official support status | Generally available, long-documented | Early Access — may change |
| Code changes needed | `serverless-http` wrapper, `binaryTargets`, evidence-upload architecture change (see §4.4), rate-limit store change recommended | None of the above — app runs as-is |
| Connection pooling risk | Real — needs a pooled Postgres connection string or Accelerate | Low — pool created once per warm instance, not per request |
| 10MB file upload risk | Real — classic Functions' payload ceiling likely too tight | Not applicable — behaves like a normal server, no Lambda payload ceiling |
| Rate-limiter reliability | Degraded (per-instance, not global) across concurrent invocations | Likely fine with 1 instance on Free, but scale-to-zero cold start resets in-memory state identically |
| Cold start / idle behavior | Classic Lambda cold start per invocation after idle | Scale-to-zero after 5 min idle, then a cold start to re-create the single instance |

**This audit does not pick one of these for you** — it is a "decision requiring approval" in the
companion recommendation document, precisely because Path A is the stable/documented choice with
more required code changes, and Path B is the architecturally closer fit with a real "Early
Access" risk the team must accept knowingly.

### 2.3 CORS and CSRF
- **CORS** (`backend/src/app.ts:30-35`): `origin: env.FRONTEND_ORIGIN` (a single required string,
  `z.string().url()`, no default, no wildcard fallback — confirmed in
  `docs/CREATOR_LEAGUE_V1_PRE_DEPLOYMENT_VERIFICATION.md:158`) with `credentials: true`. This
  means the backend trusts **exactly one** frontend origin at a time. If Netlify hosts the
  frontend at a `*.netlify.app` preview/staging subdomain while a separate production frontend
  stays on GitHub Pages, the backend's `FRONTEND_ORIGIN` env var can only point at one of them —
  running both simultaneously against the same backend instance is not currently possible without
  either multiple backend deployments (one per environment, each with its own `FRONTEND_ORIGIN`)
  or a code change to accept multiple allowed origins. This is unaffected by Netlify specifically;
  it is a pre-existing single-origin assumption worth knowing before planning a staging setup.
- **CSRF** (`backend/src/middleware/csrf.ts`): a fully **stateless**, HMAC-signed
  double-submit-cookie scheme — confirmed via direct source reading, no server-side token storage
  of any kind. This is unambiguously compatible with either backend path; nothing about
  serverless/ephemeral instances affects it at all.

### 2.4 Cookies and session persistence
- `backend/src/middleware/session.ts:46-59`: `httpOnly: true`, `secure: isProduction`,
  `sameSite: isProduction ? "none" : "lax"`. In production this is already `SameSite=None; Secure`
  — exactly what a genuinely cross-origin frontend/backend split requires, and confirmed to have
  been a deliberate original design decision (`docs/BACKEND_ARCHITECTURE_DECISION.md:27-28`), not
  something that needs to change for Netlify specifically.
- The session store is `connect-pg-simple`, backed by Postgres — **shared and durable across
  however many backend instances exist**, which is the right property for either hosting path
  (unlike an in-memory session store, which would break immediately under more than one
  instance). The existing readiness review already verified this: *"sessions... are shareable
  across multiple backend instances (same `DATABASE_URL`)... VERIFIED WORKING for production use,
  with one sharp operational risk"* — that risk being `NODE_ENV` silently defaulting to
  `"development"` if unset, which would silently disable the `secure`/`sameSite=none` cookie flags.
  **This is the single most important environment variable to explicitly verify set correctly on
  whatever Netlify environment is used.**
- **Reliability of Postgres-backed sessions under either serverless backend path:** the session
  store itself does not become less reliable — it's the same `connect-pg-simple` table regardless
  of invocation model. What changes is the **connection** to reach it: Path A (classic Functions)
  inherits the same pooling concern described in §2.2 for the session pool specifically (it is its
  own separate `pg.Pool`, not shared with Prisma's client); Path B (Netlify Server) does not, for
  the same reason given above.

---

## 3. Prisma and PostgreSQL

### 3.1 Exact installed version and current configuration
- `@prisma/client` and `prisma` are both pinned to **6.12.0** (confirmed in
  `backend/package.json:22,48`).
- `backend/prisma/schema.prisma`'s `generator client` block has **no `binaryTargets`, no
  `previewFeatures`, no `engineType` override** — the plain default Rust-binary query engine.
  `datasource db` uses a single `url = env("DATABASE_URL")` with **no `directUrl`** — meaning
  today, one connection string serves both runtime queries and `prisma migrate deploy`.
- **If a pooled (PgBouncer-style) connection string is adopted for runtime** (likely necessary
  for either serverless backend path — see §2.2), **Prisma migrations typically need a separate,
  *direct* (non-pooled) connection string**, via adding a `directUrl` field to the datasource
  block. This is a required, small, well-documented `schema.prisma` change, not something this
  audit performed (no schema file was modified).

### 3.2 Supported PostgreSQL connection options for Netlify's serverless paths
Confirmed via Prisma's own official Netlify deployment guide (see §2.2 citation): pooling is
explicitly called out as necessary, with two routes — Prisma's own paid Accelerate/"Prisma
Postgres" product, or a connection string from a database provider that itself offers pooling.
Netlify's own pricing/plan documentation additionally confirms Netlify now sells its own
**"Netlify Database" product** directly ("3 databases, 20 active branches, 1-day backup
retention" on Free, confirmed from the official credit-based-pricing-plans page) — this audit
could not independently confirm what underlying technology powers it or its exact connection-pooling
behavior without a deeper, separate investigation; flagged here as a genuine option the team should
ask Netlify about directly rather than this audit asserting anything further about it.

### 3.3 External PostgreSQL provider comparison (free tiers, as researched 2026-12-29)

| | **Neon** | **Supabase** | **Railway** | **Render** |
|---|---|---|---|---|
| Free storage | 1 GB/project (up to 20 GB across 100 projects) | 500 MB/project | Not a viable persistent free option (see below) | 1 GB, time-limited |
| Pooled/PgBouncer connection string | **Yes** — dedicated pooler endpoint, PgBouncer transaction mode, explicitly recommended by Neon for Lambda/serverless "connection-per-request" frameworks | Yes — pooler included (200 pooler connections vs. 60 direct on Free) | N/A | Not documented as a free-tier feature |
| Inactivity policy | Scale-to-zero after 5 min idle; auto-resumes on next connection with a ~300–500ms cold-start delay; **no data loss** | Project pauses after 7 days of inactivity; restorable up to 1 year; whether reconnecting auto-resumes without manual dashboard action is **unconfirmed** | N/A | **Expires and is permanently deleted 30 days after creation** (14-day grace period to upgrade first) |
| Backups on free tier | 6-hour instant-restore history (capped at 1GB of changes), 1 manual snapshot; no long-term PITR | **None** | N/A | **None** ("Free Render Postgres databases don't support any form of backups") |
| Credit card required | No — confirmed genuinely indefinite free plan | No (Supabase may validate a payment method for fraud prevention without charging) | No for the plan itself, but — | Not stated |
| Time-boxed? | No — indefinite | No — indefinite (subject to the 7-day pause above) | **Effectively yes**: a one-time ~30-day trial credit, then only $1/month credit against Postgres billed by memory (~$10/GB-month) — burns out in days. Not viable as a persistent free database. | **Yes — hard 30-day expiry**, then permanent deletion |
| AWS-region proximity to serverless functions | Pooled endpoints available across Neon's AWS regions, colocatable with a Lambda-based function's region | Hosted on AWS among others, region-selectable | N/A | N/A |

**Sources:** [Neon free plan limits/FAQ](https://neon.com/faqs/free-plan-limits-and-quotas),
[Neon serverless connection pooling guide](https://neon.com/docs/guides/serverless-connection-pooling),
[Neon pricing](https://neon.com/pricing), [Supabase pricing](https://supabase.com/pricing),
[Render free tier docs](https://render.com/docs/free).
Railway's exact figures came partly from a third-party aggregator rather than Railway's own
pricing page directly — flagged as the one provider in this table not independently re-confirmed
against its own official page during this audit.

**No database was created, modified, or connected to as part of this audit** — this is a
documentation-only comparison, not a provisioning action, per the task's explicit constraints.
**None of these free tiers should be assumed production-safe without the client/team explicitly
accepting their specific limitations** (especially the backup gaps — see §7).

---

## 4. Payment evidence storage

### 4.1 Current implementation
- `backend/src/utils/file-storage.ts`: local filesystem, `STORAGE_ROOT = path.resolve(process.cwd(), "storage", "payment-evidence")`.
  Files are named `${randomUUID()}${extension}` — **never** derived from user input, confirmed
  closing off path traversal both at write time and defensively re-validated at read time
  (`resolveStoragePath`'s regex + `path.dirname` containment check).
- Upload path: `multer.memoryStorage()` (confirmed in `backend/src/modules/billing/brand-billing.routes.ts:14`)
  — the upload-parsing step itself already holds the file in memory as a `Buffer`, not on disk;
  only the subsequent, separate `saveEvidenceFile()` call writes to local disk. This is good news
  for migration: **the only filesystem-dependent code is the two functions in `file-storage.ts`**
  (`saveEvidenceFile`, `readEvidenceFile`) — the module's own header comment confirms this was a
  deliberate design choice: *"Deliberately a small, swappable module... so a future move to private
  object storage... only touches this one file."*
- `MAX_EVIDENCE_FILE_BYTES = 10MB`, matched exactly by Multer's own `fileSize` limit — internally
  consistent.
- Retrieval: `backend/src/modules/billing/evidence.service.ts` — loads the whole file into memory
  (`readFile`) and streams it back with `Content-Disposition: attachment` (never `inline`),
  `X-Content-Type-Options: nosniff`, after an explicit ownership check (`streamEvidenceForBrand`
  verifies the requesting brand owns the invoice the submission belongs to; `streamEvidenceForAdmin`
  is reachable only by the Admin role). **No public static route ever serves this directory** —
  confirmed `app.ts` never calls `express.static` on it, or at all.

### 4.2 Object storage options compared (researched 2026-12-29)

| | **Netlify Blobs** | **Cloudflare R2** | **Supabase Storage** |
|---|---|---|---|
| Free allowance | Per-object limit 5GB; **no separate published storage quota** — usage draws from the same opaque 300-credit pool as everything else | 10GB-month storage free, 1M Class A ops/month free, 10M Class B ops/month free | 1GB free, 50MB max file size (well above the 10MB requirement) |
| Egress/bandwidth | Counted against the 300-credit pool (bandwidth line item, 20 credits/GB) | **Egress to the internet always free**, confirmed on Cloudflare's own pricing page, on both Standard and Infrequent-Access storage classes | Standard Supabase bandwidth terms apply |
| Private/authenticated access | Confirmed: *"blobs can only be accessed through your own site"* — no public URL by default | Private by default; access via either a backend-generated presigned URL or proxying bytes through your own server with the S3 SDK — the latter matches this app's current security model exactly (no URL ever issued, `Content-Disposition` forced server-side) | Private buckets supported; similar proxy pattern possible |
| Known reliability caveat | None found specific to Blobs beyond the general credit-pool opacity | Credit-card requirement to activate R2 was **ambiguous/unconfirmed** in official docs during this research — verify directly in a Cloudflare dashboard before relying on it | **Confirmed officially:** free Supabase projects pause after 7 days of inactivity, affecting Storage too, not just the database — a real reliability risk for a low-traffic initial launch |
| Integration effort from a Netlify Function/Server | Simplest — same platform, one SDK, no second account | Requires the AWS S3 SDK (`@aws-sdk/client-s3`, R2 is S3-API-compatible); modular imports keep bundle size reasonable; works from Lambda-style functions | Requires the Supabase client SDK |

**Sources:** [Netlify Blobs docs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/),
[Netlify Pricing](https://www.netlify.com/pricing/), [R2 Pricing](https://developers.cloudflare.com/r2/pricing/),
[R2 Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/),
[R2 Get Started](https://developers.cloudflare.com/r2/get-started/), [Supabase Pricing](https://supabase.com/pricing).

### 4.3 Preserving the existing security model
All three options can structurally preserve everything the task asked to preserve: **authenticated
access** (the ownership/role check stays entirely in application code, unaffected by which store
holds the bytes), **UUID filenames** (unchanged — still generated by the app, not the storage
provider), **file-signature validation** (still happens in application code before the bytes are
handed to whichever store is used — the storage choice doesn't change *when* or *how* validation
happens), and **tenant/role authorization** (unchanged — enforced by the same two service
functions, just swapping their internal read/write implementation).

### 4.4 A required architectural change, independent of which store is chosen — IF Path A (classic Functions) is used
As flagged in §2.2, classic Netlify Functions' synchronous payload ceiling is a real risk against
the existing 10MB upload limit when the file is proxied through the function in one request/response
cycle (the app's exact current pattern: browser → Express `multer` → `saveEvidenceFile`). **If Path
A is chosen, the safe fix is a different upload shape, not a smaller file-size limit**: the backend
issues a short-lived, scoped presigned upload URL (for R2) or an equivalent Blobs write token, the
browser uploads the file bytes *directly* to the object store (bypassing the function's payload
ceiling entirely), and then a separate, small follow-up API call tells the backend "this object now
exists" so it can fetch the bytes back once (or stream-check them) to run the existing magic-byte
validation before marking the submission valid. **This is a genuine, non-trivial change to the
upload flow**, not a drop-in swap of `fs.writeFile` for an SDK call — it needs its own careful
design and testing before being treated as equivalent to the current flow. **If Path B (Netlify
Server) is chosen instead, this change is very likely unnecessary** — a real server process
proxying a 10MB upload through Express/Multer exactly as today should continue to work, since
Netlify Server does not carry classic Functions' Lambda payload-encoding constraint. This
distinction is one more reason the Path A/B choice in §2.2 matters so much.

### 4.5 Migration approach without losing existing records
Regardless of which object store is chosen, the shape of the migration is the same, and is
low-risk because the database and the files are already cleanly separated:
1. The `UploadedFile` Prisma model (`backend/prisma/schema.prisma:1055`) already stores
   `storageKey`, `originalName`, `mimeType`, `sizeBytes` — **none of this needs to change.**
2. One-time, read-only-from-the-app's-perspective: copy every existing local file to the new
   store, keyed by its existing `storageKey` value unchanged (so the database rows need zero
   updates).
3. Switch `saveEvidenceFile`/`readEvidenceFile` in `file-storage.ts` to call the new store's
   SDK instead of `node:fs/promises` — this is the one swappable module the code was already
   designed around.
4. Only after the copy is verified complete and spot-checked should the old local files be
   considered for deletion — never delete the originals as part of the same step that writes them
   elsewhere. (This audit did not perform any of these steps — it is a described approach only.)

---

## 5. Netlify Free cost estimate

**All figures below are illustrative, clearly-labeled assumptions, not measured production usage
— this application has no production traffic yet.** The credit conversion rates themselves are
measured facts (confirmed via docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/,
accessed 2026-12-29): a production deploy = **15 credits**; bandwidth = **20 credits/GB**;
requests = **2 credits per 10,000**; Functions/Database/Preview-Server compute = **10
credits/GB-hour**; the newer "Server" compute specifically = **3 credits/GB-hour** (cheaper).

### 5.1 Illustrative monthly scenarios

Assumptions stated explicitly (change any of these and the numbers change accordingly):
10 production deploys/month; ~20 requests per visitor (initial page load + a handful of API
calls); ~2MB of bandwidth per visitor on average (mixing cached-repeat and first-time visitors);
backend compute averaging 300ms per request at an assumed 0.5GB memory allocation.

| | 100 visitors/month | 500 visitors/month | 1,000 visitors/month |
|---|---:|---:|---:|
| Deploys (10 × 15 credits) | 150 | 150 | 150 |
| Requests (visitors × 20 ÷ 10,000 × 2) | 0.4 | 2 | 4 |
| Bandwidth (visitors × 2MB ÷ 1024 × 20) | ~4 | ~20 | ~40 |
| Compute (visitors × 20 × 0.3s × 0.5GB ÷ 3600 × 10) | ~0.8 | ~4.2 | ~8.3 |
| **Illustrative total** | **~155** | **~176** | **~202** |
| **% of 300-credit allowance** | ~52% | ~59% | ~67% |

Under these specific assumptions, even 1,000 monthly visitors stays under the 300-credit ceiling
with roughly a third of the allowance left. **This is highly sensitive to the deploy count and
bandwidth-per-visitor assumptions, not the visitor count itself** — deploys are a fixed cost
regardless of traffic, and are the single largest line item in every scenario above. A team
deploying 30 times/month instead of 10 (30 × 15 = 450 credits) would **exceed the free allowance
from deploys alone**, before counting a single visitor. Likewise, if real bandwidth-per-visitor
is closer to 5–8MB (uncached assets, larger pages) rather than the assumed 2MB, the 1,000-visitor
bandwidth line alone grows to 100–160 credits.

### 5.2 What happens at 300 credits
**Confirmed via Netlify's own documentation** (docs.netlify.com/manage/billing/resume-paused-projects/,
accessed 2026-12-29), quoted exactly: when a team's credit allowance is exhausted, *"all projects
owned by that team enter a paused state"* — this is **team-wide, not per-site**. Visitors see "Site
not available." No deploys, no Deploy Previews, no form submissions, and no function/server
invocations work until the next billing cycle resets the allowance or the team upgrades. **There is
no overage billing on Free** — Netlify does not let a Free team buy extra credits mid-cycle; the
only ways to restore service before the next cycle are to wait, or to upgrade to a paid plan.

---

## 6. Deployment and GitHub safety

- **Current branches** (confirmed via `git branch -a`): `main` (tracked by `origin/main`) and
  `backup/pre-sync-full-state-2026-12-25` (tracked by its own matching remote branch). This audit
  ran entirely on the latter, unchanged.
- **Existing GitHub Actions workflow** (`.github/workflows/deploy.yml`, read in full): triggers
  **only** on `push` to `main`, or manual `workflow_dispatch`. It builds the frontend
  (`npm ci && npm run build`) and deploys `dist/` to GitHub Pages via the official
  `actions/deploy-pages` action. **It does not reference Netlify in any way, and nothing in this
  audit touched this file.**
- **Why a Netlify connection cannot break this workflow by construction:** Netlify's site-creation
  process (connecting a GitHub repo) is a separate, independent integration (a GitHub App/webhook
  Netlify manages on its own side) — it does not edit, read, or depend on `.github/workflows/deploy.yml`
  in any way, and does not require disabling or modifying GitHub Pages. The two can coexist
  publishing to entirely different URLs. The practical risk is not "Netlify breaks GitHub Pages" —
  it's **accidentally pointing Netlify at `main` with auto-deploy enabled and merging something
  unreviewed into `main`**, which is a Git-workflow discipline question, not a Netlify-specific
  one.
- **Recommended isolation strategy** (a recommendation, not an action taken by this audit): connect
  Netlify to a **dedicated branch that is never `main`** — e.g. a new `netlify-staging` branch,
  created and pushed only once explicitly authorized in a future task — with Netlify's own
  "Production branch" setting pointed at that branch, not `main`. This means:
  - Every push to `main` continues to trigger only the existing GitHub Pages workflow, unaffected.
  - Netlify only ever deploys what's explicitly pushed to `netlify-staging`, which should itself
    only ever receive already-reviewed commits (e.g. merged from a PR, never force-pushed).
  - Netlify's free, unlimited Deploy Previews (confirmed §1.4) give every *other* feature branch
    its own temporary preview URL automatically, without needing to touch the staging branch at
    all — a safe way to look at a change before it reaches even the staging branch.
- **Avoiding accidental deployment of unreviewed changes:** disable Netlify's "auto-publish" for
  anything other than the designated staging branch, require the staging branch to only be
  updated via a reviewed merge (branch protection on `netlify-staging`, mirroring whatever rules
  already protect `main`, if any — this audit did not inspect branch-protection *settings* on
  GitHub, since that requires API access beyond local Git inspection and was not requested), and
  keep the backend's `FRONTEND_ORIGIN`/database/storage credentials for the staging environment
  **fully separate** from anything resembling production credentials, exactly as the existing E2E
  test environment is already kept separate from development (the precedent already exists in
  this codebase: `backend/.env.e2e` vs. `backend/.env`).

**This audit did not create, push, or modify any branch, and did not touch GitHub Pages' workflow
file in any way.**

---

## 7. Production readiness cross-reference

Cross-referenced directly against `docs/CREATOR_LEAGUE_V1_FINAL_READINESS_REVIEW.md` (the most
recent, most comprehensive existing readiness audit) and
`docs/CREATOR_LEAGUE_V1_PRE_DEPLOYMENT_VERIFICATION.md`. **None of the following blockers are
resolved by choosing Netlify** — they are independent of hosting platform and remain exactly as
documented:

| Area | Status per existing audit | Netlify-specific effect |
|---|---|---|
| Privacy Policy / Terms of Service | **Confirmed absent anywhere in the codebase** (LEGAL-1, a launch blocker in the existing review) | None — this is a content/legal gap, not infrastructure |
| Data retention and deletion policy | **Confirmed absent** for both user data and payment evidence (LEGAL-2, a launch blocker) | None |
| Database backups/restore | **Confirmed absent in-repo**; this audit's own research (§3.3) additionally found most *free-tier* external Postgres options have weak or no backup guarantees — Neon's free tier offers only a 6-hour/1GB instant-restore window, no long-term PITR | Choosing a free-tier database does not fix this gap — if anything it narrows the backup options further than a paid managed Postgres would |
| File-evidence backups | **Confirmed absent** — "invisible to any database-only backup strategy" per the existing review (INFRA-2) | Migrating to R2/Blobs changes *where* files live but does not by itself create a backup policy — still a required, separate decision |
| Production secrets / environment variables | Fully documented and enforced at startup (existing review: "fully documented and enforced"); the one sharp risk is `NODE_ENV` silently defaulting to `development` | Applies identically on Netlify — `NODE_ENV=production` must be explicitly set in whichever Netlify environment variables UI is used, and verified post-deploy |
| Monitoring and error reporting | **Confirmed minimal**: one static `/api/health` endpoint with no DB-connectivity check, `console.error` only, no APM/Sentry-equivalent (INFRA-7) | Netlify's own dashboard provides deploy/function-invocation logs, which is better than nothing, but is not a substitute for application-level error tracking — this gap is unresolved either way |
| Authentication and session security | **Verified sound** by the existing review (CSRF, CORS, Argon2id, server-side sessions all confirmed correct) | Unaffected by hosting choice; the cross-origin cookie configuration was already built for this exact scenario (§2.4) |
| Payment evidence access controls | **Verified sound** (ownership checks, no public route, `attachment` disposition, `nosniff`) | Preserved under any of the object-storage options compared in §4, **provided** the migration in §4.5 is done carefully and the Path-A upload-flow change in §4.4 (if applicable) doesn't regress validation |
| Staging E2E verification | The project already has a dedicated, isolated E2E Playwright suite and database (`creator_league_e2e_test`) | Not yet run against any Netlify-hosted deployment — **this audit did not run the E2E suite against anything**, consistent with its read-only, no-deployment scope; running it against a real Netlify staging deployment is a necessary step before any production launch, not something this audit could do |

**This audit's own, additional findings that compound the existing blockers:**
- The existing review's INFRA-2/INFRA-5 (no persistent-storage, no backup plan for evidence) are
  made *more* urgent, not less, by this audit's finding that every free-tier Postgres option
  researched has a materially weaker backup story than a typical paid managed database — "free"
  and "backed up" are in tension across every provider compared in §3.3.
- The existing review's "NODE_ENV defaulting silently" risk (§2.4 above) applies with extra force
  in a serverless context, where a misconfigured environment variable in one function/server
  deployment could be harder to notice immediately than on a single long-running process someone
  is actively watching logs for.

**No item in this section was resolved, fixed, or newly verified by this audit** — it is a
read-only cross-reference confirming which pre-existing gaps remain exactly as documented, plus
new considerations this audit's own research surfaced.

---

## 8. Consolidated findings register

| # | Finding | Severity | Blocks launch on Netlify Free? |
|---|---|---|---|
| F1 | No SPA fallback config exists for Netlify; required before any route beyond `/` works on direct navigation | Must-fix | Yes, until added (trivial fix) |
| F2 | Backend has no serverless adapter; two paths exist (§2.2), neither is a zero-change drop-in | Must-fix | Yes, until one path is implemented |
| F3 | `schema.prisma` needs `binaryTargets` (Path A) and likely a `directUrl` (either path, if pooling is adopted) | Must-fix (Path A) | Yes if Path A chosen |
| F4 | Payment evidence storage must move off local disk to a persistent, authenticated object store | Must-fix | Yes — local disk has no persistence guarantee on any serverless/ephemeral host |
| F5 | 10MB evidence upload likely exceeds classic Functions' synchronous payload ceiling | Must-fix if Path A | Yes if Path A chosen; not applicable if Path B chosen |
| F6 | In-memory rate limiting becomes per-instance, not global, under concurrent serverless instances | Should-fix | No — degrades security posture, does not block launch outright |
| F7 | External free-tier Postgres options all have weak/no backup guarantees | Pre-existing blocker, compounded | Yes (pre-existing, per §7) |
| F8 | No Privacy Policy/Terms/retention policy | Pre-existing blocker, unaffected by hosting | Yes (pre-existing, per §7) |
| F9 | No monitoring/APM beyond a static health check | Pre-existing gap, unaffected by hosting | No — does not block, but should be added |
| F10 | `FRONTEND_ORIGIN`/CORS is single-origin; running staging + production frontends simultaneously needs separate backend deployments or a code change | Operational planning item | No — a design constraint to plan around, not a blocker |
| F11 | 300-credit exhaustion pauses the **entire team**, not just one site, with no overage purchase option | Operational risk | No — but must be monitored, especially deploy frequency |
| F12 | "Netlify Server" (the better architectural fit) is Early Access; behavior/limits may change without the stability guarantees of a GA feature | Risk to accept knowingly | No — but is a real, named risk, not a hypothetical one |

---

## 9. Final verdict

**FEASIBLE WITH MODIFICATIONS.**

The frontend is close to a zero-change Netlify deployment (one new config file, one environment
variable, and an optional domain-reference update). The backend is not deployable to Netlify as-is
under either available serverless path — it needs real, identified changes regardless of which
path is chosen, and a materially larger change if the officially-stable path (classic Functions)
is chosen over the architecturally-better-fitting but Early-Access path (Netlify Server). The
database and payment-evidence storage must both move off "local disk on the same machine as the
app" — this was already true before Netlify was ever considered (per the existing readiness
review), and remains true under every option this audit compared; free-tier external options
exist for both, but every one of them has real, documented limitations (weak backups above all)
that must be accepted explicitly, not assumed away.

**Can Creator League launch on Netlify Free without compromising the existing architecture's
security and reliability?** Security-wise: yes, if the specific changes in §2.2/§4.4 are done
carefully — nothing about Netlify forces a weaker security posture than today, with the one
genuine exception of the rate-limiter becoming per-instance under Path A (F6), which is a real but
modest degradation, not a serious vulnerability. Reliability-wise: **only within Netlify Free's
own explicit limits** — the 300-credit team-wide pause (F11), the free database tiers' weak backup
stories (F7), and (if Path B is chosen) an Early-Access feature's stability risk (F12) are all
real constraints on how much reliability "free" actually buys, not just a cost question. None of
this is specific to Netlify being a bad choice — it is the normal, honest cost of using any free
tier for anything beyond an initial, small, controlled pilot, which is consistent with what the
existing final readiness review already recommended regardless of hosting platform ("controlled
launch to a small, invited initial user set — not a public open registration").

See `docs/NETLIFY_FREE_DEPLOYMENT_ARCHITECTURE_RECOMMENDATION.md` for the specific recommended
architecture, deployment sequence, and the exact decisions that require your approval before any
of this is implemented.

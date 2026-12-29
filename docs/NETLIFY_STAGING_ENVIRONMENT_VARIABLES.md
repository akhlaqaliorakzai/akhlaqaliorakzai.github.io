# Creator League V1 — Netlify Staging Environment Variables

**Companion to `docs/NETLIFY_STAGING_IMPLEMENTATION_PLAN.md`.** This document lists every
environment variable needed for the approved staging architecture, where it's set, and whether
it's required or optional. **No actual secret value appears anywhere in this document** — every
value shown is a placeholder or format example only.

**Revision note (this pass):** corrected to match the implementation plan's resolution of the
Netlify site topology (**one Netlify site**, not two — see the plan's §3) and its other
corrections: `VITE_API_URL` is now an empty string rather than a separate backend domain,
`FRONTEND_ORIGIN` is now the site's own URL rather than a distinct frontend domain,
`DIRECT_DATABASE_URL` is clarified as needed by the Prisma CLI but not by the running app, and a
`NODE_VERSION` variable is added to satisfy Netlify Server's Node 24+ requirement. All variables
below now live on **one site's** configuration, not split across two.

**Hard rule, unchanged: none of these values may be copied from any existing `.env`, `.env.test`,
`.env.e2e`, or production credential.** Every staging value must be newly generated or newly
obtained from the relevant provider dashboard, specifically for this staging environment.

---

## 1. The one Netlify site — all variables below live here

There is **one** Netlify site for this staging environment (confirmed against Netlify's own
documentation — see the implementation plan §3.1): its single build produces the static frontend
(`dist/`) **and** deploys the `netlify/server/index.ts` backend together, routed by path
(`/api/*` → backend, everything else → the SPA). All environment variables — frontend build-time
variables and backend runtime variables alike — are configured in **this one site's**
environment-variable settings; there is no second site or second variable set to keep in sync.

### 1.1 Frontend build-time variables

| Variable | Purpose | Required? | Example / format (not a real value) |
|---|---|---|---|
| `VITE_API_URL` | Base URL prefix the frontend prepends to every API path before calling `fetch()` (`src/services/api-client.ts:1,46`). **Corrected this revision:** set to an **empty string**, not a separate backend domain — since the backend now lives on the same origin at `/api/*`, an empty prefix makes every call resolve as a same-origin relative URL. Baked into the built JS bundle at build time. | **Required** (explicitly set to empty, not simply omitted — see note below) | `""` |
| `VITE_GOOGLE_CLIENT_ID` | Public Google OAuth client ID, enables "Sign in with Google." Not a secret. | Optional — omit to leave Google sign-in disabled in staging | `1234567890-abc...apps.googleusercontent.com` (format example only) |

**Note on `VITE_API_URL=""`:** `api-client.ts` reads it as
`import.meta.env.VITE_API_URL ?? "http://localhost:4000"`. The `??` operator only substitutes its
fallback when the left side is `null` or `undefined` — an explicitly empty string is neither, so
it is used exactly as set, not silently replaced by the `localhost:4000` fallback. Leaving the
variable **unset** instead of explicitly empty would risk Vite not defining it at all in some
configurations, which is why this plan recommends setting it to `""` explicitly rather than
omitting it.

### 1.2 Build configuration

| Variable | Purpose | Required? | Example / format |
|---|---|---|---|
| `NODE_VERSION` | Pins the Node.js major version Netlify uses for the build **and** for Netlify Server. **New in this revision:** Netlify's own documentation states Netlify Server requires Node.js 24 or later, and the deploy fails on an earlier version. This repository has no `.nvmrc` or `engines.node` field, so this Netlify-dashboard variable is the recommended, zero-repo-footprint way to satisfy the requirement. | **Required** | `24` |

### 1.3 Backend runtime variables (read by the Netlify Server instance via `process.env`)

| Variable | Purpose | Required? | Example / format (not a real value) |
|---|---|---|---|
| `NODE_ENV` | Must be set to `production`. Activates `secure: true` on the session cookie (`backend/src/middleware/session.ts:48`) — still necessary even under the same-origin topology, since the staging site is served over HTTPS and the cookie should still be marked `Secure`. Defaults to `"development"` if unset — confirmed by direct code inspection of `backend/src/config/env.ts`. | **Required**, explicit value `production` | `production` |
| `PORT` | The port Netlify Server injects for the app to listen on. The existing `app.listen(env.PORT, ...)` (`backend/src/server.ts:6`) already reads this correctly. | Required, but Netlify-managed — confirm in the dashboard whether this needs to be set explicitly or is injected automatically (unconfirmed in official docs, per the implementation plan §2.4) | `4000` (format example — actual value is likely Netlify-managed) |
| `DATABASE_URL` | Pooled (PgBouncer-style) Neon connection string. Used by the running app at runtime (Prisma Client in `db/prisma.ts`, and the separate `pg.Pool` in `session.ts`). **Also required by the Prisma CLI for every migration command**, even though those commands actually connect via `DIRECT_DATABASE_URL` — see §3 below for why. | **Required** | `postgresql://<user>:<password>@<endpoint>-pooler.us-east-2.aws.neon.tech/<dbname>?sslmode=require` |
| `DIRECT_DATABASE_URL` | Direct (non-pooled) Neon connection string. This is the connection `prisma migrate deploy`/`migrate status`/`migrate dev`/`db push` actually use for schema-changing operations. **The running application never uses this value** — it exists only for the CLI, run manually from a local machine per the implementation plan's Phase 6, not stored as a value the live backend needs at request-serving time. Can be kept as a value you hold locally rather than a permanent Netlify site variable, if preferred. | Required for running migrations; optional as a stored Netlify variable | `postgresql://<user>:<password>@<endpoint>.us-east-2.aws.neon.tech/<dbname>?sslmode=require` |
| `SESSION_SECRET` | HMAC/session-signing secret for `express-session`. Newly generated, minimum 32 characters (enforced by the Zod schema in `config/env.ts`) — never reused from development, test, E2E, or any future production environment. | **Required** | (32+ random characters — generate fresh) |
| `CSRF_SECRET` | HMAC signing key for the stateless double-submit CSRF scheme. Same length/never-reused rule as `SESSION_SECRET`, generated independently of it. | **Required** | (32+ random characters — generate fresh, independently) |
| `FRONTEND_ORIGIN` | The origin the backend's CORS middleware trusts (`backend/src/app.ts:30-35`) — a single required URL, no array, no wildcard. **Corrected this revision:** since this is a one-site, same-origin deployment, set it to **the site's own URL** (the same URL the frontend is served from), not a separate domain. Browsers don't send CORS preflight for same-origin requests at all, so this value is no longer load-bearing for the browser's own security model — but the schema still requires a valid URL here, and setting it correctly avoids confusion for any non-browser caller (e.g. `curl`-based verification, or the Phase 8 E2E suite) that sends an `Origin` header. | **Required** | `https://creator-league-staging.netlify.app` |
| `GOOGLE_CLIENT_ID` | Server-side Google ID-token verification. Must match `VITE_GOOGLE_CLIENT_ID` if Google sign-in is enabled for staging. | Optional — omit to leave Google sign-in cleanly disabled | Same format as `VITE_GOOGLE_CLIENT_ID` above |
| `YOUTUBE_API_KEY` | Enables the "Sync from YouTube" creator feature. A free YouTube Data API v3 key, no billing account required. | Optional — omit to leave YouTube sync cleanly disabled | (a Google Cloud API key string) |
| `R2_ACCOUNT_ID` | Cloudflare account ID, used to build the R2 S3-compatible endpoint (`https://<account_id>.r2.cloudflarestorage.com`). | **Required** (once the R2 migration is implemented) | (Cloudflare account ID string) |
| `R2_ACCESS_KEY_ID` | R2 scoped Account API token's access key ID ("Object Read & Write," limited to the one staging bucket). | **Required** | (R2 access key ID string) |
| `R2_SECRET_ACCESS_KEY` | The matching secret for `R2_ACCESS_KEY_ID`. | **Required** | (R2 secret access key string) |
| `R2_BUCKET_NAME` | The dedicated staging bucket's name (never the same bucket as any future production bucket). | **Required** | `creator-league-staging-evidence` |

Set via: the one Netlify site's environment-variable configuration (confirmed scoped as the same
"Functions" scope used by classic Functions, per the implementation plan §3.5 — not a separate
"Server" scope). **Changing a value requires a new deploy to take effect, not just a restart** —
confirmed from Netlify's own documentation.

---

## 2. Local-only values (never stored in Netlify at all)

| Variable | Purpose | Where it's used |
|---|---|---|
| `DIRECT_DATABASE_URL` (optionally, if you choose not to store it in Netlify) | The direct Neon connection string used only by `npx prisma migrate deploy`/`migrate status`, run manually from a local machine per the implementation plan's §4.6 and Phase 6. | Set temporarily in a local PowerShell session via `$env:DIRECT_DATABASE_URL = "..."`, then cleared immediately after (`Remove-Item Env:\DIRECT_DATABASE_URL`) — never committed to any file. |

---

## 3. Why Prisma's CLI needs both `DATABASE_URL` and `DIRECT_DATABASE_URL` together

Clarified this revision, per the implementation plan §4.5: with `directUrl` configured in
`schema.prisma`'s `datasource db {}` block (this app's Prisma version, 6.12.0, uses that
schema-level field, not the newer Prisma 7 `prisma.config.ts` pattern), migration commands
(`migrate deploy`, `migrate status`, `migrate dev`, `db push`) **connect using `DIRECT_DATABASE_URL`**
— but **`DATABASE_URL` must still be set and resolvable in the environment regardless**, because
Prisma's schema loader resolves both `env()` references while parsing `schema.prisma`, before it
ever gets to actually opening a connection. An unset `DATABASE_URL` causes a schema-loading error,
even for a command that will end up using only `DIRECT_DATABASE_URL`'s value for its real
connection. **The deployed, running application never uses `DIRECT_DATABASE_URL` for anything** —
only the CLI's migration tooling does.

---

## 4. Variables that intentionally do NOT exist for staging

| Variable some might expect | Why it's absent here |
|---|---|
| A second site's worth of variables (e.g. a separate `VITE_API_URL` pointing at a distinct backend domain) | There is only **one** Netlify site (corrected this revision — see §1 above and the implementation plan §3) — frontend and backend share one site, one build, one variable set. |
| Any `*_PROD_*` or production-labeled secret | No production domain purchase or cutover is in scope for this stage — staging has its own fully independent credential set. |
| A payment-processor API key | No real payment evidence is handled in staging (synthetic test data only) — nothing in this architecture requires a payment-processor integration. |
| A shared/global `JWT_SECRET` | This application does not use JWTs anywhere — sessions are server-side via `express-session` + `connect-pg-simple`, specifically to support instant session revocation. Do not introduce one. |

---

## 5. Cross-reference: existing non-staging environment files (names only, no values read)

Confirmed present in the repository, each independent and untouched by this staging work:

- `backend/.env` — local development.
- `backend/.env.test` — the Vitest-based backend test suite.
- `backend/.env.e2e` — the dedicated Playwright E2E stack (port 4100, its own `.e2e-runtime`
  working directory, its own Postgres database).
- `.env.local` (root) — local frontend dev overrides.
- `.env.example` / `backend/.env.example` / `backend/.env.test.example` — committed templates,
  variable names only, no real values.

**None of these were read beyond variable names, and none of their values factor into any value
in this document.**

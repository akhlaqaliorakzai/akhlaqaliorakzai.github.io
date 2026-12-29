# Creator League V1 — Netlify Free Deployment Architecture Recommendation

**Companion to:** `docs/NETLIFY_FREE_DEPLOYMENT_FEASIBILITY_AUDIT.md` (the full evidence trail —
read that document for citations, exact quotes, and detailed reasoning behind every claim made
here). This document is the condensed, decision-oriented summary: what to build, in what order,
and what you specifically need to decide before any of it is implemented.

**This is a recommendation, not an implementation record.** Nothing described below has been
built, deployed, installed, or configured. No code was changed, no dependency was added, no
database or storage bucket was created, and no branch was pushed, per the read-only scope of this
investigation.

---

## 1. Headline recommendation

**Feasible with modifications — proceed, but only after the decisions in §5 are made, and only
as a staged, staging-first rollout (§6), never a direct cutover to a production domain.**

The frontend is nearly a zero-change Netlify deployment. The backend requires real, identified
changes before it can run on Netlify at all — the specific set of changes depends entirely on
which of two backend-hosting paths is chosen (§3). The database and payment-evidence file storage
must both move off local disk regardless of which path is chosen — this was already a
pre-existing gap before Netlify was ever considered, not something Netlify introduces.

Separately, and just as important: **several launch blockers identified in the existing
`docs/CREATOR_LEAGUE_V1_FINAL_READINESS_REVIEW.md` (no Privacy Policy/Terms, no data retention
policy, no backup/restore plan, minimal monitoring) are completely orthogonal to the hosting
platform.** Making Netlify work technically does not make the product ready to accept real users
or real payment data — those are two separate questions, and this document only answers the
first one.

---

## 2. Recommended target architecture

```
                    ┌─────────────────────────────┐
  Visitor  ────────▶│  Netlify (frontend)          │
                    │  Vite build → dist/           │
                    │  SPA fallback rewrite rule    │
                    └──────────────┬───────────────┘
                                   │ credentials: "include"
                                   │ (cross-origin, cookie-based)
                    ┌──────────────▼───────────────┐
                    │  Netlify backend               │
                    │  (Path A: Functions+adapter,   │
                    │   or Path B: Netlify Server)   │
                    └───┬───────────────────┬───────┘
                        │                   │
            ┌───────────▼─────┐   ┌─────────▼──────────┐
            │  Managed Postgres │   │  Object storage      │
            │  (pooled conn.    │   │  (payment-evidence   │
            │   string)         │   │   files, private)    │
            │  recommended:     │   │  recommended:        │
            │  Neon             │   │  Cloudflare R2        │
            └───────────────────┘   └───────────────────────┘
```

- **Frontend:** Netlify site, auto-built from a dedicated staging branch (§6), publishing `dist/`.
- **Backend:** one of the two paths compared below — this is a decision for you, not something
  this document picks on your behalf.
- **Database:** a managed Postgres provider with a pooled connection string, external to Netlify.
- **File storage:** an S3-compatible object store for payment-evidence files, external to Netlify,
  replacing local disk.

---

## 3. Backend path decision — the single most consequential choice

| | **Path A — Netlify Functions + `serverless-http`** | **Path B — Netlify Server (Early Access)** |
|---|---|---|
| Maturity | Generally available, officially documented | Early Access — Netlify's own docs state limits/behavior may change |
| Code changes | Add `serverless-http`; add `binaryTargets` to `schema.prisma`; switch to a pooled DB connection string + `directUrl`; redesign the payment-evidence upload flow to bypass the function payload ceiling (presigned direct-to-storage upload, §4); recommended: move rate limiting to a shared store | None of the above — `createApp()` runs unmodified, connection pools behave as already written |
| Biggest risk | More moving parts to get right before first real deploy; a real risk the 10MB upload flow silently breaks if not redesigned | Accepting an Early-Access feature for a system that will eventually handle real payment evidence |
| Best for | A team that wants to stay strictly on Netlify's most battle-tested, longest-documented path, and is willing to do the upfront engineering work | A team that wants to preserve the existing codebase almost exactly as-is and is comfortable re-evaluating if Netlify changes Early-Access terms |

**Recommendation if you want this document to pick one:** start with **Path B (Netlify Server)**
for the staging environment specifically, precisely because it requires the least code change and
lets you validate the rest of the architecture (database, storage, cross-origin cookies) fastest.
Treat the Path A migration as a fallback you can switch to later if Netlify Server's Early-Access
terms become a blocker before a real production launch — the `createApp()`/`server.ts` separation
already in the codebase means neither path requires rewriting route logic, only the
invocation/adapter layer around it. **This is a recommendation, not a decision already made on
your behalf — confirm it explicitly (§5).**

---

## 4. Required changes by component

### Frontend (required regardless of backend path)
1. Add a Netlify SPA-fallback config — either `netlify.toml` with a `[[redirects]]` rewrite
   (`from = "/*"`, `to = "/index.html"`, `status = 200`) or an equivalent `public/_redirects` file.
2. Set `VITE_API_URL` as a Netlify environment variable pointing at wherever the backend ends up.
3. **Decision needed (§5):** if Netlify becomes the real production origin, update
   `src/constants/seo.ts`'s `PRODUCTION_ORIGIN`, `public/robots.txt`, and `public/sitemap.xml` to
   the new domain. If Netlify is staging-only, leave these untouched.

### Backend — if Path A is chosen
1. Add the `serverless-http` dependency; wrap `createApp()`'s export in a handler Netlify's
   Functions runtime can invoke.
2. Add `binaryTargets = ["native", "rhel-openssl-3.0.x"]` to the `generator client` block in
   `backend/prisma/schema.prisma`.
3. Switch `DATABASE_URL` to a pooled (PgBouncer-style) connection string from the chosen provider;
   add a `directUrl` field to the `datasource db` block pointing at a direct (non-pooled)
   connection string, for `prisma migrate deploy` to use.
4. Redesign the payment-evidence upload flow: backend issues a scoped, short-lived presigned
   upload URL (or equivalent); the browser uploads the file bytes directly to the object store,
   bypassing the function's payload ceiling; a small follow-up API call confirms the upload so the
   backend can fetch/validate it once (magic-byte check) before marking the submission valid. This
   is a genuine design/engineering task, not a one-line swap.
5. Recommended, not strictly required: move `express-rate-limit`'s store off the in-memory default
   to a shared store (e.g. Redis-backed), so rate limits stay global across concurrent function
   instances rather than resetting per-instance.

### Backend — if Path B is chosen
1. No changes to `createApp()`, `session.ts`, `prisma.ts`, or the existing upload flow are expected
   to be necessary. Still switch `DATABASE_URL` to a pooled connection string as good practice
   (§4 item 3 above) even though Netlify Server's single-warm-instance model makes the
   connection-exhaustion risk much lower than Path A's.
2. Verify empirically, once a staging deployment exists, that a 10MB upload through Netlify Server
   actually behaves like a normal server request (this audit's research strongly suggests it
   should, but this specific combination had no independently documented production track record
   at the time of this audit — verify before trusting it with real payment evidence).

### Database (required regardless of backend path)
1. Provision Neon (recommended) or another provider from the comparison in the audit's §3.3 —
   **not performed by this document**, requires your explicit go-ahead.
2. Obtain both a pooled runtime connection string and a direct migration connection string.
3. Run `prisma migrate deploy` against the new database using the direct connection string (the
   existing 12 migrations in `backend/prisma/migrations/` apply as-is — nothing about them is
   Netlify-specific).
4. Explicitly decide and document a backup strategy before any real user data lands here — every
   free-tier option researched has a materially weaker backup story than the team may assume by
   default (see audit §3.3/§7).

### File storage (required regardless of backend path)
1. Provision Cloudflare R2 (recommended) or another option from the comparison in the audit's §4.2
   — not performed by this document.
2. Migrate `backend/src/utils/file-storage.ts`'s two functions (`saveEvidenceFile`,
   `readEvidenceFile`) to call the new store's SDK instead of `node:fs/promises`, keeping
   `storageKey` values and the `UploadedFile` Prisma model completely unchanged.
3. Copy existing local files to the new store under their existing `storageKey`s before cutting
   over reads; verify the copy before considering deletion of the originals.
4. If Path A is chosen, this ties directly into the upload-flow redesign in item 4 above — they
   should be designed together, not sequentially.

---

## 5. Decisions that require your explicit approval before implementation

1. **Path A vs. Path B for the backend** (§3). This document recommends starting with Path B for
   staging, but it is your call, particularly given the Early-Access risk.
2. **Neon vs. another Postgres provider** (audit §3.3). Neon is recommended for its pooled
   connections and indefinite free tier, but Supabase is a reasonable alternative if you have
   other reasons to prefer it (e.g. wanting its other services) and can accept its 7-day
   inactivity pause risk.
3. **Cloudflare R2 vs. Netlify Blobs vs. Supabase Storage** (audit §4.2). R2 is recommended for
   free egress and no inactivity pause; Netlify Blobs is the simplest if you want to stay entirely
   within one platform and accept its usage being folded into the opaque 300-credit pool.
4. **Does Netlify replace GitHub Pages as production, or stay staging-only?** This determines
   whether the hardcoded domain references (`PRODUCTION_ORIGIN`, `robots.txt`, `sitemap.xml`) need
   updating, and whether the existing `.github/workflows/deploy.yml` GitHub Pages pipeline is
   eventually retired or kept running permanently alongside Netlify.
5. **Accepting Netlify Server's Early Access status for a system that will eventually handle real
   payment evidence** — even for staging only at first, this is worth a deliberate yes/no rather
   than a default.
6. **Backup/retention policy for whichever database and storage providers are chosen** — this
   document flags that every free tier researched has backup gaps; deciding how much of that risk
   is acceptable for a staging environment vs. a real production launch is a product decision, not
   an engineering one.
7. **Whether to create the recommended `netlify-staging` branch now** — this document recommends
   it (§6) but creating and pushing a new branch was explicitly out of scope for this read-only
   investigation and needs your go-ahead as a separate, later action.

---

## 6. Staging → production deployment sequence

This sequence is designed so that at every step, GitHub Pages and the `main` branch remain
completely unaffected, and nothing reaches a production domain without already having been
verified in isolation.

1. **Create a dedicated branch** (e.g. `netlify-staging`), branched from the current state of
   `main` or wherever you want staging to track — not performed by this document, requires your
   approval (§5 item 7).
2. **Connect Netlify to the repository**, setting its "Production branch" to `netlify-staging`
   explicitly — never `main`. Confirm Netlify's auto-publish is scoped to that branch only.
3. **Implement the chosen backend path's required changes** (§4) against this staging branch only.
4. **Provision the staging database and object store** using the free tiers compared in the audit,
   with credentials kept entirely separate from any future production credentials — mirroring the
   existing precedent in this codebase of a dedicated `.env.e2e` separate from `.env`.
5. **Deploy to the Netlify staging site.** Verify manually: login/logout, session persistence
   across a page reload, a cross-origin cookie actually being set and sent (`SameSite=None;
   Secure`), CSRF-protected mutations, Google sign-in if used, and — critically — a real payment
   -evidence upload and authenticated retrieval end-to-end.
6. **Run the existing E2E Playwright suite against the staging deployment** (pointing its base URL
   at the Netlify staging site and its API base at the staging backend) — this was not done by
   this audit and must happen before trusting the staging environment at all.
7. **Only after staging is fully verified,** decide (per §5 item 4) whether to point a real
   custom/production domain at this same Netlify site, or keep it as a permanent staging
   environment alongside GitHub Pages. Either way, `main` and its GitHub Pages workflow continue
   to deploy exactly as they do today, completely independently.
8. **Before accepting real users or real payment data on whatever the final production setup is,**
   resolve the orthogonal blockers from the existing readiness review (Privacy Policy/Terms, data
   retention policy, a real backup/restore plan, monitoring beyond a static health check) — none
   of which this Netlify investigation resolves or was asked to resolve.

---

## 7. Security and operational risk summary

| Risk | Severity | Mitigated by |
|---|---|---|
| SPA routes 404 on direct navigation without a fallback rule | Must-fix, trivial | §4 frontend item 1 |
| Backend has no serverless entry point today | Must-fix | §3/§4 backend changes |
| 10MB evidence upload may exceed classic Functions' payload ceiling (Path A only) | Must-fix if Path A | §4 presigned-upload redesign |
| Local-disk file storage has no persistence guarantee on ephemeral/serverless hosting | Must-fix | §4 file storage migration |
| Rate limiting becomes per-instance under concurrent serverless invocations (Path A) | Should-fix | Shared rate-limit store (§4 item 5) |
| `NODE_ENV` silently defaulting to development would disable secure cookie flags | Pre-existing, must verify explicitly | Explicitly set `NODE_ENV=production` in Netlify's environment variables UI and verify post-deploy |
| 300-credit exhaustion pauses the entire Netlify team, not just one site | Operational, monitor | Track deploy frequency (the largest fixed cost) and bandwidth; this is the first thing to watch after going live |
| Free-tier database/storage backup gaps | Pre-existing, compounded by free-tier choice | Explicit backup-policy decision (§5 item 6) before real data lands |
| Netlify Server Early Access stability | Accepted risk if Path B chosen | Monitor Netlify's own changelog; have the Path A fallback ready |
| Single-origin CORS limits running staging + production simultaneously against one backend | Planning constraint | Separate backend deployments per environment, each with its own `FRONTEND_ORIGIN` |

---

## 8. Final answer to "Can we realistically launch on Netlify Free without compromising security or reliability?"

**Yes, for a staged, staging-first rollout aimed at validating the architecture — not yet for a
real production launch with real users and real payment data.**

Nothing in Netlify's free tier forces a weaker security posture than the application already has
today, provided the specific changes in §4 are implemented carefully (particularly the
payment-evidence upload redesign if Path A is chosen, and the explicit `NODE_ENV`/cookie-flag
verification either way). Reliability is bounded by real, named limits — the 300-credit
team-wide pause, free-tier database/storage backup gaps, and (if chosen) Netlify Server's
Early-Access status — that are honest costs of "free," not hidden defects in the plan.

Separately and unconditionally: the production-readiness blockers already identified in
`docs/CREATOR_LEAGUE_V1_FINAL_READINESS_REVIEW.md` — no Privacy Policy or Terms of Service, no
data retention/deletion policy, no backup/restore plan, minimal monitoring — remain exactly as
blocking as before, on Netlify or anywhere else. **Netlify Free is a reasonable, low-cost way to
stand up and validate a real staging environment for this application. It is not, by itself, a
decision to launch to real users** — that decision still depends on resolving the orthogonal
items above, exactly as the existing readiness review already recommended regardless of hosting
platform.

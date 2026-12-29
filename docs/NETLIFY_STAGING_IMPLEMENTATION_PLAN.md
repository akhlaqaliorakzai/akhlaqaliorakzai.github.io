# Creator League V1 — Netlify Staging Implementation Plan

**Status: PLANNING AND VERIFICATION ONLY. Nothing in this document has been implemented,
provisioned, installed, committed, pushed, or deployed.** No branch was created or switched, no
dependency was installed, no file was modified, no database or bucket was created, and no secret
was read or printed. Every claim below is tagged so you can tell at a glance what kind of claim
it is:

- **[VERIFIED-CODE]** — directly confirmed by reading this repository's actual current source.
- **[VERIFIED-GIT]** — directly confirmed by inspecting this repository's actual current Git
  state.
- **[DOC]** — confirmed against current official provider documentation, with a citation. Where a
  fact could not be pinned to an exact official quote, that is stated explicitly rather than
  guessed.
- **[PROPOSED]** — this plan's own recommended design — not yet built.
- **[APPROVED]** — one of the architecture decisions you already approved.
- **[NEEDS APPROVAL]** — a decision this plan identifies but does not make for you.

**Revision note (this pass):** this is a documentation-only correction of the prior version of
this same file. Six specific corrections were made, driven by your review: (1) Prisma migration
commands now correctly use `DIRECT_DATABASE_URL` for schema-changing operations, with
Windows-PowerShell-compatible syntax; (2) the Netlify Server entry-point section now states the
exact Node.js version requirement and a local verification procedure, and is honest about what
still needs a real deployment to confirm; (3) **the one-site-vs-two-site question is now
definitively resolved** — it is **one Netlify site**, not two, which changes the CORS/cookie
story materially from the prior version of this document; (4) the Git branch-safety section now
lists every currently-untracked path explicitly and requires reviewed, explicit staging rather
than directory-wide `git add`; (5) application deployment, database migration, and synthetic
test-data creation are now three distinct, separately-verifiable steps instead of one blended
phase; (6) the companion environment-variables document was updated to match. Nothing else in
the surrounding architecture decisions changed — the approved stack (Netlify Free frontend,
Netlify Server backend, Neon, Cloudflare R2, GitHub Pages preserved, no production cutover,
synthetic data only) is unchanged.

**Companion document:** `docs/NETLIFY_STAGING_ENVIRONMENT_VARIABLES.md`. **Builds on, and in
several places corrects**, the earlier, broader `docs/NETLIFY_FREE_DEPLOYMENT_FEASIBILITY_AUDIT.md`
and `docs/NETLIFY_FREE_DEPLOYMENT_ARCHITECTURE_RECOMMENDATION.md` — those two documents still
reflect a general, two-sites-shaped mental model of "a Netlify frontend plus a separately-hosted
backend" that was reasonable before Netlify Server's actual routing model was looked up directly;
treat *this* document's §2/§5 as superseding them on that specific point.

**Approved architecture (your decisions, restated for traceability) — [APPROVED]:**
Frontend on Netlify Free · Backend on Netlify Server (Early Access), staging only · Database on
Neon PostgreSQL · Payment-evidence storage on Cloudflare R2 · GitHub Pages preserved unchanged ·
No production domain purchase/cutover at this stage · Staging uses synthetic test data only, no
real users or real payment evidence.

---

## 1. Git preflight and branch strategy

### 1.1 Current actual state, re-verified again for this revision — [VERIFIED-GIT]

| Fact | Value |
|---|---|
| Current branch | `backup/pre-sync-full-state-2026-12-25` |
| Current HEAD | `d93589caf9a086adcb83afd4523c50ae99776a4f` — unchanged since the original plan |
| `main` HEAD | `f0bc2d4be3292dc48994e26e262c21c59269b94f` — unchanged |
| `origin/backup/pre-sync-full-state-2026-12-25` | `d93589c` — identical to local |
| `origin/main` | `0f7f0e1` — local `main` still 5 commits ahead, unpushed, unchanged |

Nothing about the branch/commit state has moved since the prior version of this plan — confirmed
again, not assumed.

### 1.2 Backup branch completeness — [VERIFIED-GIT], unchanged from the prior version
`main` and the backup branch diverge at a common ancestor `7961a48`. `main`'s only additional
commit is the small `f0bc2d4` gitignore-reconciliation commit; the backup branch's only additional
commit, `d93589c`, carries 429 files / 49,702 insertions, including the entire `e2e/` suite (32
files, vs. zero on `main`) and all 16 backend route modules. The backup branch is confirmed the
correct base for staging, not `main` — re-confirmed, not re-derived differently this pass.

### 1.3 Gitignore rules — [VERIFIED-GIT], unchanged
`.gitignore` and `backend/.gitignore` are byte-identical between `main` and the backup branch. The
one difference is a documentation file (`docs/GITHUB_TASK_2_2_GITIGNORE_RECONCILIATION.md`) that
exists only on `main`, not on the backup branch — a documentation gap, not a functional one; the
actual ignore rules are identical either way.

### 1.4 Explicit pre-branch check: every currently-untracked path — [VERIFIED-GIT], re-run for this revision

**This count has grown since the original plan was written** — from 17 to **20** untracked
paths, because the two Netlify-feasibility documents created in the session that produced the
original version of this plan were themselves untracked at the time they were written, and the
two staging documents being revised right now add no new count (they already existed untracked).
Re-running `git status --porcelain` just now, with the two directory entries expanded to their
individual files, gives this exact, complete list:

**Documents (10):**
```
docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_E2E_QA_EXECUTION_REPORT.md
docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_MANUAL_E2E_TEST_PLAN.docx
docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_MANUAL_E2E_TEST_PLAN.md
docs/CREATOR_LEAGUE_V1_QA_DEFECT_REGISTER.md
docs/CREATOR_LEAGUE_V1_QA_EXECUTION_MATRIX.md
docs/GITHUB_TASK_2_3_LOCAL_COMMIT_REPORT.md
docs/NETLIFY_FREE_DEPLOYMENT_ARCHITECTURE_RECOMMENDATION.md
docs/NETLIFY_FREE_DEPLOYMENT_FEASIBILITY_AUDIT.md
docs/NETLIFY_STAGING_ENVIRONMENT_VARIABLES.md
docs/NETLIFY_STAGING_IMPLEMENTATION_PLAN.md
```

**E2E spec files (10, including the two paths Git reports as whole directories — expanded here to
the individual file each one actually contains):**
```
e2e/tests/admin/campaign-review-and-participants.spec.ts
e2e/tests/admin/directory-and-settings.spec.ts
e2e/tests/admin/invoice-void-and-direct-payment.spec.ts
e2e/tests/brand/campaign-draft-ui.spec.ts
e2e/tests/creator/discovery-and-detail.spec.ts
e2e/tests/public/inquiry-form-additional-cases.spec.ts
e2e/tests/public/legacy-redirects-and-homepage-order.spec.ts
e2e/tests/reliability/admin-error-recovery.spec.ts
e2e/tests/security/session-and-disclosure.spec.ts
e2e/tests/ui/theme-and-accessibility.spec.ts
```

**Why this matters for branch safety, specifically:** `git status` reporting a directory (e.g.
`e2e/tests/reliability/`) rather than a file means Git has no tracked file anywhere inside that
directory yet — there is no partial-tracking state to worry about, but it also means a careless
`git add e2e/tests/` would silently include anything else that happens to land in that directory
between now and the commit, not just the one file confirmed above. This is the basis for §1.5's
explicit-file-staging requirement below.

### 1.5 Checkout-conflict check before creating the branch — [VERIFIED-GIT]

`git checkout -b netlify-staging` only ever fails or warns if checking out the target state would
overwrite an existing file differently than the working tree already has it. Since the new branch
is proposed to be created **from the current `HEAD`** (not from a different, older commit), there
is, by construction, no tree difference to reconcile — the new branch starts at exactly the commit
currently checked out. Confirmed directly: `git diff HEAD netlify-staging` (if the branch existed)
would be empty immediately after creation, and none of the 20 untracked paths in §1.4 are tracked
differently (or at all) on any other ref, so none of them can conflict with a checkout. **The only
scenario that could create a real conflict** is creating the branch from a *different* commit than
the current `HEAD` while one of these 20 untracked files happens to collide with a tracked file at
that other commit — not applicable here, since this plan creates the branch from the exact
current position, not from a historical point.

### 1.6 Recommended branch creation strategy — [PROPOSED], requires your approval to execute

**Not executed by this task.** Corrected from the prior version: explicit, reviewed file staging
instead of directory-wide `git add`.

```bash
# Still on backup/pre-sync-full-state-2026-12-25 (confirmed in §1.1) — branching from here,
# without switching away first, means the new branch starts at d93589c and all 20 untracked
# files remain on disk exactly as they are, per §1.5's conflict analysis.
git checkout -b netlify-staging

# Explicit, reviewed staging — each path named individually, never a bare
# `git add docs/` or `git add e2e/tests/`, so nothing unreviewed or
# unexpected can be swept in if something else lands in either directory
# before this commit is made:
git add docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_E2E_QA_EXECUTION_REPORT.md
git add docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_MANUAL_E2E_TEST_PLAN.docx
git add docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_MANUAL_E2E_TEST_PLAN.md
git add docs/CREATOR_LEAGUE_V1_QA_DEFECT_REGISTER.md
git add docs/CREATOR_LEAGUE_V1_QA_EXECUTION_MATRIX.md
git add docs/GITHUB_TASK_2_3_LOCAL_COMMIT_REPORT.md
git add docs/NETLIFY_FREE_DEPLOYMENT_ARCHITECTURE_RECOMMENDATION.md
git add docs/NETLIFY_FREE_DEPLOYMENT_FEASIBILITY_AUDIT.md
git add docs/NETLIFY_STAGING_ENVIRONMENT_VARIABLES.md
git add docs/NETLIFY_STAGING_IMPLEMENTATION_PLAN.md
git add e2e/tests/admin/campaign-review-and-participants.spec.ts
git add e2e/tests/admin/directory-and-settings.spec.ts
git add e2e/tests/admin/invoice-void-and-direct-payment.spec.ts
git add e2e/tests/brand/campaign-draft-ui.spec.ts
git add e2e/tests/creator/discovery-and-detail.spec.ts
git add e2e/tests/public/inquiry-form-additional-cases.spec.ts
git add e2e/tests/public/legacy-redirects-and-homepage-order.spec.ts
git add e2e/tests/reliability/admin-error-recovery.spec.ts
git add e2e/tests/security/session-and-disclosure.spec.ts
git add e2e/tests/ui/theme-and-accessibility.spec.ts

# Verify the staged set matches this exact list before committing —
# catches anything unexpectedly staged or left out:
git status --porcelain

git commit -m "..."   # message to be drafted at execution time, not now
git push -u origin netlify-staging
```

**Why explicit per-file staging, not `git add docs/ e2e/tests/`:** a directory-wide add commits
*whatever happens to be in that directory at commit time*, which is a weaker guarantee than
committing a reviewed, named list — especially relevant here since two of the twenty paths are
directories Git currently reports as wholesale-untracked (§1.4), where a wildcard add would
silently include any future addition, reviewed or not.

### 1.7 Confirming `main` and the backup branch stay untouched — [VERIFIED-GIT] reasoning, not yet executed
Every command in §1.6 either creates a new ref (`checkout -b`) or operates on the index/working
tree of that new branch. None of them is `checkout main`, `merge`, `rebase`, or anything that
writes to `refs/heads/main` or `refs/heads/backup/pre-sync-full-state-2026-12-25`. After this
sequence runs, `git rev-parse main` and `git rev-parse backup/pre-sync-full-state-2026-12-25`
would both still report the exact hashes in §1.1, verifiable with a simple re-check immediately
after execution — this plan recommends that re-check as an explicit verification step at
execution time, not just an assumption.

---

## 2. Netlify Server compatibility — re-verified, with the site-topology question now resolved

### 2.1 Current code — [VERIFIED-CODE], unchanged since the prior version of this plan
`backend/src/app.ts`, `server.ts`, `config/env.ts`, `middleware/session.ts`, `middleware/csrf.ts`,
`middleware/rate-limit.ts`, `db/prisma.ts`, `utils/file-storage.ts`/`file-signature.ts`,
`backend/package.json`, and `backend/prisma/schema.prisma` were all re-confirmed unchanged from
the previous version's findings — no drift. What follows is new, more precise verification of
Netlify Server's exact requirements, obtained directly from Netlify's own documentation during
this revision.

### 2.2 Node.js runtime version — [DOC], newly confirmed this revision
**Netlify Server requires Node.js 24 or later — confirmed with an exact quote:** *"Netlify Server
requires Node.js 24 or later, and the deploy fails if your build uses an earlier version."*
(`docs.netlify.com/build/server/configuration/`). This is pinned through the **same mechanism as
any ordinary Netlify build** — `.nvmrc`, a `NODE_VERSION` environment variable, or `engines.node`
in `package.json` — not a Server-specific setting. **This repository currently has none of
those** — [VERIFIED-CODE], confirmed again this revision: no `.nvmrc` anywhere, no `engines` field
in either `package.json`. The GitHub Actions workflow's own `node-version: 20` pin
(`.github/workflows/deploy.yml`) is a completely separate CI configuration for the GitHub Pages
build and is **not read by Netlify at all** — leaving it untouched, as required, has no bearing on
this requirement.

**Recommended approach — [PROPOSED]:** set `NODE_VERSION=24` (or higher) as a **Netlify
environment variable** on the site, rather than adding a `.nvmrc` file or an `engines` field to
either `package.json`. This satisfies the requirement with **zero repository file changes** —
nothing for local development or the GitHub Actions workflow to even notice. If you'd prefer a
committed `.nvmrc` instead (visible in the repo, not just the Netlify dashboard), that's an
equally valid, slightly more discoverable alternative — [NEEDS APPROVAL] which of the two you
want, since this plan does not create either without sign-off.

### 2.3 Entry-point structure, confirmed exactly — [DOC]
Netlify's own documentation states, with an exact quote: *"A server is a single file at
`netlify/server/index.ts`, and a project has at most one server, defined in a single entry
file."* `.ts`, `.mts`, `.js`, and `.mjs` are all listed as equally valid extensions. **No separate
compile step is required of you** — Netlify's own build process detects the `netlify/server/`
directory, bundles it, and deploys it as part of the same build that produces the static `dist/`
output; it is not something you run `tsc` against yourself beforehand for deployment purposes.
**What is explicitly not documented, and is flagged here rather than guessed at:** the exact
interaction between the site's own `[build] command` (which for this repo would still be
`npm run build`, i.e. `tsc -b && vite build`, producing `dist/`) and Netlify's separate,
undocumented server-bundling step — whether server bundling happens before, after, or independent
of that command. **This specific interaction can only be confirmed by watching a real Netlify
build log**, not from documentation alone — flagged explicitly as a "needs a real deployment to
verify" item, not asserted either way.

### 2.4 `app.listen()` and `PORT` — [VERIFIED-CODE] cross-checked against [DOC]
`backend/src/server.ts:6` already does `app.listen(env.PORT, () => ...)`, and
`backend/src/config/env.ts:5` already resolves `env.PORT` from `process.env.PORT` (with a
`4000` default only used when the variable is entirely absent). Netlify Server injects its own
`PORT` value and expects the app to bind to it — **this is already compatible as written**,
provided the new entry file (§2.6 below) reuses this same `env` module rather than hardcoding a
port. No code change needed for this specific point.

### 2.5 Dependencies and the generated Prisma Client — [DOC], a genuine, now-explicit gap
Research this revision could **not** find any Netlify documentation stating whether Netlify
Server performs a full `npm ci`-style install preserving a real `node_modules` filesystem, or
bundles/tree-shakes code the way classic Functions sometimes do via esbuild — a meaningfully
different question for a Prisma-based backend, since Prisma's generated client ships a
native query-engine binary that bundlers can break unless explicitly excluded. **The
`binaryTargets = ["native", "rhel-openssl-3.0.x"]` recommendation from the earlier audit was
written for classic, AWS-Lambda-based Functions — no official Netlify documentation confirms
Netlify Server runs on that same base image.** Treat that specific binary target as a **reasonable
starting hypothesis to test, not a confirmed requirement** — this must be verified empirically
(Phase 3's local build plus Phase 5's real deployment, §2.8 below), by watching for a Prisma
"query engine not found for this platform" style runtime error and adjusting `binaryTargets`
accordingly if it occurs. **This is a materially more honest framing than the prior version of
this document**, which stated the Lambda-oriented binary target as settled fact.

### 2.6 What a local compile/startup verification procedure actually looks like — [PROPOSED]

Since Netlify's own server-bundling step can't be replicated exactly on a local machine (§2.3),
the local verification this plan recommends is **necessarily partial** — it confirms the new
entry file is syntactically and type-correct and that `createApp()` still boots under Node
directly, not that Netlify's own bundler will handle it identically:

```powershell
# From the repository root, after the new entry file exists (Phase 3):

# 1. Confirm the backend itself still typechecks and builds unchanged —
#    this alone re-verifies nothing about Netlify Server, only that the
#    existing backend code wasn't broken by this change.
Set-Location backend
npm run typecheck
npm run build

# 2. Confirm the NEW entry file specifically compiles under the same
#    tsconfig rules as the rest of the backend (NodeNext resolution,
#    explicit .js extensions on relative imports) — run tsc directly
#    against it once it exists, rather than assuming it matches:
npx tsc --noEmit -p tsconfig.json

# 3. Confirm the entry file actually starts a working server locally,
#    using Node directly (not Netlify's own runtime) as the closest
#    available local approximation — set a throwaway PORT and the
#    required env vars for this one process only, then request /api/health:
$env:PORT = "4500"
# ...plus every variable config/env.ts requires (NODE_ENV, DATABASE_URL,
# SESSION_SECRET, CSRF_SECRET, FRONTEND_ORIGIN) — using throwaway/local
# values for this smoke check, never real staging secrets at this step.
node --experimental-strip-types netlify/server/index.ts
# in a second terminal:
Invoke-WebRequest http://localhost:4500/api/health
Remove-Item Env:\PORT
```

**What this local procedure can and cannot confirm:**

| Confirms locally | Does NOT confirm — needs a real Netlify staging deployment |
|---|---|
| The new entry file imports `createApp()`/`env` correctly and is type-correct under the existing `tsconfig.json` rules | Whether Netlify's own build/bundling step for `netlify/server/` handles the file identically to plain Node |
| `app.listen(env.PORT, ...)` actually starts and serves `/api/health` under ordinary Node | Node 24 runtime behavior specifically — a local check run under a different installed Node version does not confirm Netlify's actual Node 24 runtime behaves identically |
| No obvious syntax/type/import error exists before ever touching Netlify | Whether the generated Prisma Client's native query-engine binary actually loads correctly inside Netlify Server's real container (the `binaryTargets` uncertainty in §2.5) |
| — | The undocumented interaction between the site's `[build] command` and server bundling (§2.3) |
| — | The exact env-var configuration surface for a Server site (same UI as Functions, or different — still unconfirmed) |
| — | The real request-body-size behavior for the 10MB payment-evidence upload (still no documented limit found) |
| — | The 20-second response-header timeout actually being survivable on a cold start (§2.7) |

### 2.7 Free/Personal tier limits — [DOC], unchanged from the prior version, restated for completeness
1 instance, `small` size (1GB memory, 1 shared vCPU, 3 credits/GB-hour), 32 concurrent requests,
5-minute idle timeout before scale-to-zero, 8-hour maximum instance lifetime, 30-minute maximum
single-request duration, a 20-second response-header timeout that includes cold-start time, a
90-second shutdown grace period, and reserved ports 53 and 15000–15099.

### 2.8 Current status — [DOC]
Still Early Access; GA explicitly announced for January 7, 2027. Exact wording: *"Netlify Server
is in Early Access. Some of its functionality is limited and subject to change."*

---

## 3. Netlify site topology — resolved, not left ambiguous

### 3.1 The answer: **one Netlify site**, confirmed with direct quotes — [DOC]
Netlify's own documentation states plainly: *"A server is a single file at
`netlify/server/index.ts`, and a project has at most one server, defined in a single entry
file,"* and *"it's built and deployed alongside the rest of your project, so every deploy,
including branch deploys and Deploy Previews, runs its own version of your backend."* **This is
one site with one build, producing both the static frontend (`dist/`) and the backend server
together** — not two independently-deployed sites communicating cross-origin. This corrects the
prior version of this document, which assumed (without having looked this up directly) a
two-site, cross-origin architecture with separate `FRONTEND_ORIGIN`/`VITE_API_URL` domains.

### 3.2 How routing between the frontend and the backend actually works — [DOC]
Netlify's documented request-handling order for a single site, now including Server, is:
1. Edge Functions
2. Redirect/rewrite rules (e.g. anything in `netlify.toml`'s `[[redirects]]`)
3. Static files from the deploy, served from the CDN — **a matching static file always wins**,
   even on a path the server would otherwise claim
4. Functions (classic, if any are also configured — not used by this app)
5. Everything else reaches the server

The server's own claimed path defaults to everything (`/*`) but can be scoped explicitly inside
the entry file itself via an exported config object (e.g. `path: "/api/*"`).

**A real, non-obvious consequence this plan must account for, not gloss over:** because
redirect/rewrite rules (step 2) are evaluated *before* the server even gets a chance (step 5), the
SPA-fallback rewrite this plan already needed anyway (`/* → /index.html`, status 200, so
React Router's client-side routes survive a hard refresh) **would, if left as a bare catch-all,
also intercept every `/api/*` request before it ever reaches the server** — the rewrite rule
doesn't know or care that `/api/*` was meant for the backend. **The fix is ordering and scoping,
not a code change:**

```toml
[build]
  command = "npm run build"
  publish = "dist"

# More specific rule first: anything under /api/ is left alone — no
# rewrite target, so it simply isn't intercepted here and falls through
# to later steps, eventually reaching the server (step 5 above).
[[redirects]]
  from = "/api/*"
  to = "/api/:splat"
  status = 200

# Broad SPA fallback, declared after the /api/* rule above so it never
# gets a chance to match an API request first:
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

Combined with scoping the server's own entry-file `config.path` to `/api/*` (so the server itself
never tries to claim the SPA's own routes either), this gives a clean, non-overlapping split:
static assets and SPA routes resolve to `dist/`'s contents, and `/api/*` resolves to the backend —
all under **one domain**.

### 3.3 Deployment triggers — [DOC]
*"Every deploy, including branch deploys and Deploy Previews, runs its own version of your
backend."* This means each Deploy Preview and branch deploy gets a **complete, isolated
frontend+backend pair** automatically — not just a frontend preview with a shared or missing
backend, which the prior version of this document had flagged as an open question. **One
remaining real consideration, not resolved by this fact alone:** every deploy of the *same site*
shares that site's environment variables (§3.5) unless Netlify's deploy-context scoping
(`production`/`deploy-preview`/`branch-deploy` contexts) is explicitly used to differentiate them
— meaning, by default, every preview's backend would point at the **same** staging Neon database
and R2 bucket as the main staging deploy. For a staging environment with only synthetic test data,
concurrent previews writing to the same database is a low-stakes risk (no real data to corrupt),
but it is a real behavior worth knowing before relying on multiple previews running at once —
[NEEDS APPROVAL] only if you want deploy-context-scoped variables (a separate, smaller database
per preview) rather than one shared staging database for all previews, which is this plan's
simpler default recommendation.

### 3.4 Frontend/backend URLs and CORS implications — [DOC] + [PROPOSED], corrected from the prior version
Because this is one site, **there is exactly one URL** for the whole staging environment (e.g.
`https://creator-league-staging.netlify.app`), serving both the static frontend and, on `/api/*`,
the backend. This materially simplifies several things the prior version of this plan treated as
cross-origin concerns:

- **`VITE_API_URL`**: should be set to an **empty string**, not a separate backend domain.
  `src/services/api-client.ts:1,46` does `const API_URL = import.meta.env.VITE_API_URL ??
  "http://localhost:4000"; fetch(\`${API_URL}${path}\`, ...)` — [VERIFIED-CODE]. Since `path`
  already includes the leading `/api/...` segment, an empty string makes every request resolve
  as a same-origin relative URL, which is both simpler and avoids ever needing to know the site's
  exact generated `*.netlify.app` URL at build time. (Note: `??` only falls back on
  `null`/`undefined`, not on an empty string, so explicitly setting it to `""` behaves as
  intended and does not accidentally trigger the `localhost:4000` fallback — confirmed directly
  from the operator's semantics, not assumed.)
- **`FRONTEND_ORIGIN`** (backend env var, required by `backend/src/config/env.ts`'s Zod schema):
  set it to the site's own URL. Browsers never send CORS preflight for same-origin requests in the
  first place, so this value is no longer load-bearing for the browser's own security model the
  way it would be in a genuine cross-origin setup — but the backend still requires *some* valid
  URL here (the schema has no default), and setting it correctly (rather than, say, leaving a
  stale cross-origin value) avoids any confusion for non-browser callers (e.g. the Phase 8 E2E
  suite, or direct `curl` verification) that might still send an `Origin` header.
- **Session cookies**: `backend/src/middleware/session.ts:48-49` sets
  `secure: isProduction, sameSite: isProduction ? "none" : "lax"` — [VERIFIED-CODE], unchanged.
  With a same-origin deployment, `sameSite: "lax"` would have been sufficient, but `"none"` (with
  `secure: true`, which is what `isProduction` triggers) is a strict superset of what `"lax"`
  allows — it is not wrong for a same-origin deployment, just more permissive than strictly
  necessary. **No code change is required here**; the cross-origin risk the earlier audit
  carefully worked through turns out not to apply at all under this topology, which is a genuine
  simplification, not a problem to fix.
- **CSRF**: `backend/src/middleware/csrf.ts` is origin-agnostic by design (a stateless
  double-submit cookie scheme) — unaffected either way.

### 3.5 Environment-variable scope — [DOC]
Confirmed: environment variables reach a Netlify Server instance via `process.env`, under the same
**"Functions" scope** used for classic Functions — not a separate "Server" scope — plus a
Netlify-injected `PORT`. **Values are fixed at deploy time; changing a variable requires a new
deploy to take effect**, not just a restart — worth knowing before assuming a dashboard edit alone
is enough during Phase 5/6 verification.

### 3.6 Region and size — [DOC], a correction to the prior version's Neon-region recommendation
`netlify.toml` supports a `[server]` block with `region`, `size`, `scale.max`, and
`stickySessions` keys; **the documented default region is `cmh` (US East, Ohio)**, default size
`small`. The prior version of this plan recommended Neon's `us-east-1` (N. Virginia) region,
reasoning from a generic assumption about where Netlify Functions commonly run — **that
reasoning is superseded now that Netlify Server's own actual default region (Ohio) is known.**
**Corrected recommendation:** use Neon's **`us-east-2` (Ohio)** region — confirmed available on
Neon's free tier in the prior research pass — to co-locate the database with Netlify Server's
default region and minimize cross-region latency on every database round trip. If a different
`[server] region` is explicitly configured instead of accepting the default, the Neon region
recommendation should simply follow whatever that choice is — [NEEDS APPROVAL] only if you'd
prefer a different explicit region for either side.

---

## 4. Neon PostgreSQL staging database — exact setup procedure, with corrected migration commands

**Nothing in this section was executed. No Neon account, project, or database was created,
connected to, or modified.**

### 4.1 Account and project configuration — [DOC], unchanged
No credit card required; free tier does not expire. Exact current limits: 100 compute-hours/
project/month, 1GB storage/project, 20GB total across all projects, up to 100 projects, 10
branches/project, 5GB egress/project/month. (One unresolved ambiguity carried over from the prior
version, still unresolved: a separate Neon comparison page states different per-branch storage
figures than the FAQ page — treat the FAQ as authoritative and confirm directly in the dashboard.)

### 4.2 Recommended region — [DOC] + [PROPOSED], corrected (see §3.6)
**`us-east-2` (Ohio)**, not `us-east-1` — corrected this revision to match Netlify Server's actual
documented default region (`cmh`), not a generic assumption.

### 4.3 Pooled vs. direct connection strings — [DOC], unchanged
```
Pooled (runtime):    postgresql://[user]:[password]@[endpoint]-pooler.[region].aws.neon.tech/[dbname]?sslmode=require
Direct (migrations): postgresql://[user]:[password]@[endpoint].[region].aws.neon.tech/[dbname]?sslmode=require
```
Neon's own guide: *"Prisma Migrate requires a direct connection to perform schema changes. The
pooled connection is used by your application at runtime."* This application runs **Prisma
6.12.0** — [VERIFIED-CODE] — for which the correct pattern is the classic `directUrl` field
inside `schema.prisma`'s `datasource db {}` block, not the newer `prisma.config.ts`-based pattern
Neon's very latest docs show for Prisma 7.10+.

### 4.4 Required `schema.prisma` change — [PROPOSED], not yet made, unchanged from the prior version
```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")        // pooled connection string, used at runtime
  directUrl = env("DIRECT_DATABASE_URL")  // direct connection string, used only by migration commands
}

generator client {
  provider      = "prisma-client-js"
  binaryTargets = ["native", "rhel-openssl-3.0.x"]
  // See §2.5 — this specific target is a starting hypothesis for Netlify
  // Server's base image, not a confirmed requirement. Verify empirically
  // (Phase 3/5) and adjust if the deployed server logs a query-engine
  // platform mismatch at startup.
}
```

### 4.5 Which environment variables Prisma's CLI actually needs, with `directUrl` configured — [DOC], corrected this revision

This was stated imprecisely in the prior version of this document and is corrected here. Per
Prisma's own documented behavior for schema versions that still use a `datasource` block (this
app's 6.12.0 — not the Prisma 7 `prisma.config.ts` model):

- **`prisma migrate deploy`, `prisma migrate status`, `prisma migrate dev`, and `prisma db push`
  all use `directUrl` for the actual database connection** when both `url` and `directUrl` are
  configured — this is the whole point of the field: schema-changing operations bypass the
  pooler and talk to Postgres directly.
- **`DATABASE_URL` must still be set and resolvable in the environment even for these
  commands**, despite not being the connection they actually use — because `schema.prisma` itself
  declares `url = env("DATABASE_URL")`, and Prisma's schema loader resolves *both* `env()`
  references while parsing the file, regardless of which one a given command's connection logic
  ultimately uses. **An unset `DATABASE_URL` causes Prisma to error during schema loading, before
  it ever gets to actually connecting via `directUrl`** — so both variables must be present
  together, every time, even though only one of them is the connection actually used for a given
  migration command.
- **`prisma generate`** does not connect to any database at all — it only reads the schema file to
  produce the client — but it still needs both `env()` references to resolve syntactically for the
  same reason above (schema parsing, not a live connection).
- **The deployed application at runtime** (the Prisma Client instantiated in `backend/src/db/prisma.ts`)
  only ever actually uses `DATABASE_URL`/the pooled connection — `directUrl` has no effect on
  runtime query traffic at all, it exists purely for the CLI's migration tooling.

### 4.6 Safe migration procedure, with Windows PowerShell-compatible syntax — [PROPOSED], corrected this revision

The prior version of this document used bash's `VAR=value command` inline syntax
(`DATABASE_URL="..." npx prisma migrate deploy`), which **is not valid PowerShell syntax** — this
is corrected below. PowerShell has no single-command-scoped env-var prefix; `$env:NAME = "value"`
sets the variable for the **remainder of the current PowerShell session** (not permanently, and
not just for one command), so this plan explicitly recommends clearing it afterward or running
this sequence in a dedicated, short-lived terminal window you close immediately after, rather than
leaving staging database credentials sitting in a long-lived shell's environment.

```powershell
# 1. Offline, no database connection at all — validates schema.prisma
#    syntax only. Safe to run anytime, confirms the §4.4 edit is well-formed
#    before touching anything live.
npx prisma validate

# 2. Set BOTH required variables for this session (per §4.5 — DATABASE_URL
#    must be set even though this step's actual connection uses
#    DIRECT_DATABASE_URL). Use the real pooled/direct connection strings
#    obtained from the Neon dashboard — never pasted into this document,
#    never committed anywhere:
$env:DATABASE_URL = "<pooled connection string from Neon>"
$env:DIRECT_DATABASE_URL = "<direct connection string from Neon>"

# 3. Apply all 12 existing, already-committed migrations exactly as they
#    are — none of them are Netlify- or Neon-specific and need no edits:
npx prisma migrate deploy

# 4. Read-only verification against the NEW Neon database only — never
#    touches the development/test/E2E databases, since the connection
#    strings above point exclusively at the new staging project:
npx prisma migrate status

# 5. Clear both variables immediately afterward so the staging database
#    credentials don't linger in this shell session:
Remove-Item Env:\DATABASE_URL
Remove-Item Env:\DIRECT_DATABASE_URL
```

**Why this is run from a local machine, not from inside the Netlify build:** keeping migration
execution a manual, observable, interruptible step (rather than something that runs
automatically on every deploy) means a bad migration can never auto-apply against the staging
database without a human watching it happen — consistent with treating schema changes as a
distinct, separately-verified step from application deployment (§7 below).

### 4.7 Backup/restore limitations — [DOC], unchanged
Free tier: *"Instant Restore: 6 hours, capped at 1 GB of change history"* — no long-term
point-in-time recovery. Data is never deleted for being over a soft limit, only compute access
pauses. Acceptable for synthetic-data-only staging; would not be acceptable for real data.

### 4.8 Inactivity behavior — [DOC], unchanged
Compute scales to zero after 5 minutes of inactivity on free tier, cannot be disabled; data
persists; reconnect triggers automatic resume with an unconfirmed-but-reportedly-brief cold-start
latency (no exact official figure found).

### 4.9 Explicit constraint honored
Confirmed again this revision: `backend/.env`, `backend/.env.test`, `backend/.env.e2e` remain
separate, untouched files (names only confirmed, no values read). The new staging
`DATABASE_URL`/`DIRECT_DATABASE_URL` point at a brand-new Neon project with no relationship to any
of them.

---

## 5. Cloudflare R2 — staging storage setup and migration plan

Unchanged from the prior version of this plan in substance — re-stated briefly here for
completeness, since nothing about R2 was affected by the one-site/two-site correction.

### 5.1 Current implementation, re-verified — [VERIFIED-CODE]
Local disk (`storage/payment-evidence/`), UUID-only filenames, directory-containment re-check on
read, magic-byte sniffing confirmed to happen **before** `saveEvidenceFile()` is called
(`payment-submissions.service.ts:42-47`) — this call order must be preserved exactly.

### 5.2 R2 setup — [DOC]
Free tier: 10 GB-month Standard storage, 1M Class A + 10M Class B operations/month, free egress.
**Credit-card-at-signup requirement remains genuinely ambiguous** in Cloudflare's own wording —
treat as likely true, confirm directly in the dashboard. Create the bucket with the public
`r2.dev` domain left disabled; create a scoped **Account API token**, "Object Read & Write,"
limited to that one bucket only.

### 5.3 SDK configuration — [DOC]
Endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`; region string `"auto"`; standard SigV4,
no override needed; `@aws-sdk/client-s3` (modular package) — not yet installed, a [NEEDS APPROVAL]
new dependency for whenever implementation is approved.

### 5.4 Recommended access pattern — [PROPOSED], unchanged
Server-side proxying (not presigned URLs): `saveEvidenceFile()`/`readEvidenceFile()` call
`PutObjectCommand`/`GetObjectCommand` directly with buffers already validated by magic-byte
sniffing; `evidence.service.ts`'s ownership checks and `Content-Disposition: attachment` header
stay completely unchanged, since they never touch `file-storage.ts`'s internals. No public URL is
ever issued for any file.

### 5.5 Migration steps — [PROPOSED], unchanged
Provision bucket/token (user action) → add `R2_*` env vars (companion document) → modify only the
two exported functions in `file-storage.ts` → `storageKey` generation and the `UploadedFile`
Prisma model both stay exactly as they are. Since staging starts with synthetic data only, there
is no legacy-file-copy step needed for this specific rollout.

### 5.6 Preserved security properties — [VERIFIED-CODE] cross-checked against [PROPOSED], unchanged
UUID keys, magic-byte validation, authenticated retrieval, brand ownership verification, admin
access, and existing `UploadedFile` records are all preserved exactly as detailed in the prior
version — none of this was affected by the topology correction in §3.

---

## 6. Frontend and Netlify configuration — corrected for the one-site topology

### 6.1 Required new configuration — [PROPOSED], corrected this revision
A single `netlify.toml` at the repository root now needs to express **both** the frontend build
**and** the `/api/*`-vs-SPA routing split from §3.2:

```toml
[build]
  command = "npm run build"
  publish = "dist"

[[redirects]]
  from = "/api/*"
  to = "/api/:splat"
  status = 200

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

Plus the `[server]` block if a non-default region/size is wanted (§3.6) — otherwise Netlify's
documented defaults (`cmh`, `small`) apply without needing to be written out explicitly.

### 6.2 `VITE_API_URL` — corrected this revision (see §3.4)
Set to an **empty string**, not a separate backend domain — this is a one-site deployment, and an
empty prefix resolves every API call as same-origin relative.

### 6.3 `VITE_GOOGLE_CLIENT_ID` — unchanged
Optional; omit to leave Google sign-in disabled in staging. Not a secret.

### 6.4 Explicitly NOT changed, per your instruction — [APPROVED], unchanged
`src/constants/seo.ts`'s `PRODUCTION_ORIGIN`, `public/robots.txt`, `public/sitemap.xml` all stay
exactly as they are. GitHub Pages remains production.

### 6.5 CORS and cross-origin cookies — superseded by §3.4
The prior version of this section described a genuine cross-origin setup requiring
`SameSite=None`/matching-origin CORS configuration. **That framing no longer applies** under the
confirmed one-site topology — see §3.4 for the corrected explanation. The backend code needs no
change either way; the risk the old framing was managing simply doesn't exist under this topology.

### 6.6 Preview/Deploy-Preview behavior — corrected this revision (see §3.3)
Every Deploy Preview automatically gets its own complete, isolated frontend+backend pair at its
own preview URL — a materially better outcome than the prior version's open question about
previews lacking backend connectivity. The remaining consideration is shared staging credentials
across previews (§3.3), not missing connectivity.

---

## 7. Environment separation

Full variable-by-variable table lives in the companion document,
`docs/NETLIFY_STAGING_ENVIRONMENT_VARIABLES.md`, updated to match every correction in this
revision (empty-string `VITE_API_URL`, `DIRECT_DATABASE_URL`, `NODE_VERSION`, one site instead of
two). Summary of the separation principle, unchanged from the prior version: `NODE_ENV=production`
on the staging backend (still required, still activates the `secure`/`sameSite` cookie flags even
though same-origin makes `sameSite` itself less load-bearing — `secure: true` still matters since
the staging site is served over HTTPS); independent `SESSION_SECRET`/`CSRF_SECRET`; a correctly-set
`FRONTEND_ORIGIN` (now the site's own URL, not a separate domain); dedicated Neon and R2
credentials; nothing reused from development/test/E2E/production.

---

## 8. Deployment and verification sequence

Three distinct, separately-verifiable concerns were blended together in the prior version's
Phase 5 ("Initial staging deployment"). **This revision explicitly separates them**, per your
request: application deployment, database migration, and synthetic test-data creation are now
three different phases, each with its own verification and recovery procedure, run in this
specific order because each one depends on the previous one having succeeded.

### Phase 1 — Git branch isolation
Unchanged in substance from the prior version, now using §1.6's explicit per-file staging instead
of directory-wide `git add`. **Files/services affected:** Git only, the new `netlify-staging`
branch. **Verification:** `git log --oneline -3 netlify-staging`; `git status` clean; `main`'s and
the backup branch's hashes re-checked against §1.1/§1.7 before and after. **Rollback:** delete the
branch locally and remotely — no effect on `main` or the backup branch. **Approval needed:** yes —
branch name and the exact commit message (not drafted yet).

### Phase 2 — Provision staging services
Unchanged: Neon project (region `us-east-2` now, corrected per §4.2), R2 bucket + scoped token,
Netlify site shell. **These are your dashboard actions, not Claude's**, per your constraints.
**Verification:** each resource visible in its own dashboard. **Rollback:** delete the unused
resource from each dashboard — nothing is connected yet at this point. **Approval needed:** this
phase is action you take; no further plan approval needed.

### Phase 3 — Backend hosting implementation (code/config only — no deployment yet)
**Files affected:** new `netlify/server/index.ts` (§2.3/§2.6); `backend/prisma/schema.prisma`
(§4.4); `backend/src/utils/file-storage.ts` (§5.5); possibly `backend/package.json` for
`@aws-sdk/client-s3`. **User actions:** approve exact file contents (not yet drafted — this plan
describes their shape only). **Claude actions (after approval):** write/edit these files on
`netlify-staging` only; run the local verification procedure in §2.6 (typecheck, build, a
throwaway local `node` smoke-start of the new entry file against `/api/health`) — **this step is
local-only and does not touch Neon, R2, or Netlify at all**, confirming the code is sound before
anything is deployed anywhere. **Verification:** the exact commands and expected results in §2.6's
table — explicitly distinguishing what this phase *can* confirm locally from what still needs a
real deployment. **Rollback:** ordinary file edits on an isolated branch — revert via `git
checkout` of the specific files. **Approval needed:** yes — file contents, the R2 access pattern,
and the `binaryTargets` starting hypothesis (§4.4/§2.5), explicitly flagged as something to watch
for failure on in Phase 5, not assumed correct.

### Phase 4 — Frontend Netlify configuration
**Files affected:** new `netlify.toml` (§6.1), now including the `/api/*`-vs-SPA redirect
ordering from §3.2 — a correction from the prior version's bare single-catch-all example.
**Verification:** `npm run build` locally (re-confirms the build itself still works; Netlify's
own redirect/server-bundling behavior can only be confirmed in Phase 5). **Rollback:** delete the
file. **Approval needed:** yes — file contents.

### Phase 5 — Application deployment (frontend + backend, together, as one site build)
**Services affected:** the one Netlify site (§3.1) is connected to the GitHub repo, with its
production branch set explicitly to `netlify-staging`, never `main`; `NODE_VERSION=24` and every
variable from the companion document set on that one site (there is only one set of environment
variables to configure now, not two, per §3.1's correction). **User actions:** the dashboard
connection and variable entry — Claude cannot do this per your constraints. **Verification:** the
deploy log completes without error; `GET /api/health` on the site's own `/api/health` path returns
`{"status":"ok"}`; the homepage and a direct-navigated deep route both load (confirming the SPA
redirect ordering in §3.2 actually works in practice, not just on paper). **Explicitly NOT yet
verified in this phase:** anything involving the database (no migration has run yet) or file
storage (no R2 write has happened yet) — login/session/CSRF checks that depend on a working
database belong to Phase 6, not here. **Rollback:** Netlify's "lock deploy"/redeploy-previous-
version controls; worst case, delete the site — `main`/GitHub Pages untouched throughout.
**Approval needed:** primarily your dashboard actions.

### Phase 6 — Database migration (separate from, and strictly after, Phase 5)
**Services affected:** the Neon staging database only. **Actions:** run §4.6's corrected
PowerShell sequence from a local machine, against the direct connection string, to apply all 12
existing migrations. **Verification:** `prisma migrate status` reports all migrations applied
cleanly against the staging database specifically — never the development/test/E2E databases.
**Recovery if something goes wrong:** because this runs as a deliberate, manual, observable step
(§4.6) rather than automatically on every deploy, a failed migration can be investigated and
re-run without having silently half-applied against a database nobody was watching; worst case,
drop and recreate the Neon project itself (it contains only synthetic/empty data at this stage) and
re-run migrations from a clean state. **Approval needed:** none beyond the overall plan — this is
the execution of an already-approved procedure once Phase 5 has produced a reachable backend to
eventually point application traffic at.

### Phase 7 — Synthetic test-data creation (separate from, and strictly after, Phase 6)
**Services affected:** the Neon staging database (via the deployed application's own APIs, not
direct SQL) and the R2 staging bucket. **Actions:** using the now-migrated, now-deployed staging
backend, register synthetic Creator/Brand/Admin accounts through the real registration/invitation
flows (never a direct database insert bypassing the application's own validation), and upload one
or two small, clearly-synthetic test files through the real payment-evidence submission flow to
produce the first real R2 objects. **This is the first point at which any actual request payload
size gets tested against Netlify Server's undocumented body-size behavior (§2.5's flagged gap)** —
worth watching closely, not assumed safe. **Verification:** the created accounts are visible via
the admin portal; the uploaded evidence is visible in the Cloudflare R2 dashboard with a
UUID-shaped key; retrieval through the app's own authenticated route returns the correct bytes
with `Content-Disposition: attachment`; a *different* synthetic brand account gets a 404 on the
same URL, confirming the ownership check survived the storage-backend swap. **Recovery:** delete
the synthetic accounts/objects directly (admin UI for accounts, R2 dashboard for objects) — no
real data exists yet to be at risk. **Approval needed:** none beyond the overall plan, though
confirm synthetic account naming/emails follow an obviously-non-real convention (mirroring the
existing `creatorleague-e2e.test` pattern already used by the E2E suite) before creating anything.

### Phase 8 — Full Playwright E2E execution against hosted staging
**Files affected:** a new, separate `playwright.staging.config.ts` — [PROPOSED], not created yet.
The existing `playwright.config.ts` (re-confirmed this revision, unchanged) always launches its
own local backend/frontend processes via its `webServer` array and always resolves URLs from
`e2e/helpers/environment.ts`, which always reads `backend/.env.e2e` and always resolves to
`localhost` — there is no existing mechanism to point it at a remote deployment, so a new config
file is required, leaving the existing one completely untouched for its current local-development
purpose. **User actions:** approve creating this new file and approve running real E2E traffic
against the live staging deployment (using only the synthetic identities created in Phase 7, never
production-shaped credentials). **Verification:** pass/fail output compared against the known-good
local baseline (188/188 passing locally) — any staging-only failure points at a deployment/
environment difference, not a code regression, since the code itself is identical. **Rollback:**
delete the new staging config file; no effect on the existing suite. **Approval needed:** yes.

### Phase 9 — Final staging readiness report
Unchanged in shape from the prior version: a new report summarizing Phases 5–8's actual results,
written only once those phases have real outcomes to summarize, explicitly re-confirming whether
the §2.5/§2.7 documentation gaps resolved cleanly or needed adjustment once tested for real.

---

## 9. Cost and operational safeguards

Unchanged in substance from the prior version — the one-site correction does not change the
underlying Netlify/Neon/R2 pricing facts, only how many separate "sites" worth of deploy-credit
consumption to expect (one site's deploys, not two, which if anything makes the illustrative
staging cost estimate slightly *more* favorable than the prior version implied, since there is
only one deploy-credit line item per push instead of a frontend-site deploy and a backend-site
deploy separately).

### 9.1 Netlify — [DOC]
Deploy = 15 credits, bandwidth = 20 credits/GB, requests = 2 credits/10,000, Server compute = 3
credits/GB-hour (the `small` instance's rate). 300 credits/month total on Free, shared across the
whole team, not per site. Exhaustion pauses every project on the team until the next cycle or an
upgrade — no overage purchase option.

### 9.2 Neon — [DOC]
Free, no expiration, no card. Watch the 100 compute-hour/month figure — light, intermittent
staging/E2E traffic with 5-minute scale-to-zero should stay comfortably under it.

### 9.3 Cloudflare R2 — [DOC]
Free tier (10GB-month storage, 1M Class A + 10M Class B ops/month) comfortably covers synthetic
staging data. The one open question remains the ambiguous payment-method-at-signup requirement
(§5.2) — confirm directly before assuming zero friction.

### 9.4 What is actually free vs. what might require a card
| Service | Card required to sign up? | Expected monthly cost for this staging scope |
|---|---|---|
| Netlify Free | No | $0 within the 300-credit allowance under light staging/E2E traffic |
| Neon Free | No | $0 |
| Cloudflare R2 | Ambiguous — likely yes, even for free-tier-only usage | $0 in actual charges expected, provided usage stays within the free allowance |

This plan still does not claim the complete system is free with certainty — Netlify and Neon are
confidently free for this scope; R2's card-at-signup requirement is the one piece documentation
alone can't resolve.

### 9.5 Monitoring usage
Unchanged: check Netlify's team billing/usage dashboard, Neon's project usage dashboard, and
Cloudflare's R2 usage dashboard periodically, especially after the first deploy and the first
Phase 8 E2E run, rather than relying on the illustrative estimates alone.

---

## 10. Final action list

### Actions you must perform in provider dashboards (Claude cannot do these)
1. Create the Neon project (region `us-east-2`, corrected this revision), obtain pooled + direct
   connection strings.
2. Create the Cloudflare R2 bucket (public `r2.dev` domain left disabled) and a scoped Account API
   token — first confirming whether a payment method must be added to enable R2 at all.
3. Create the **one** Netlify site (not two), connect it to this GitHub repository, set its
   production branch explicitly to `netlify-staging`, and set `NODE_VERSION=24` plus every
   variable in the companion document.
4. Approve the exact branch name/commit message in §1.6.
5. Paste secrets into that one site's environment-variable UI, using the exact names in
   `docs/NETLIFY_STAGING_ENVIRONMENT_VARIABLES.md` — never sharing actual values in chat.
6. Review and approve the exact contents of each new file before Claude writes it (Phases 1/3/4/8).

### Actions Claude can safely execute once you approve the plan
1. Create and push `netlify-staging` from the current backup-branch state, using the explicit
   per-file staging in §1.6 — never touching `main` or the existing backup branch.
2. Write the new, additive files: `netlify/server/index.ts`, `netlify.toml` (with the corrected
   `/api/*`-vs-SPA redirect ordering from §3.2/§6.1), `playwright.staging.config.ts` — never
   modifying `backend/src/server.ts`, `playwright.config.ts`, or any existing test file.
3. Make the two scoped edits to existing files: `backend/prisma/schema.prisma` (§4.4) and
   `backend/src/utils/file-storage.ts` (R2 swap, §5.5).
4. Add any new dependency (e.g. `@aws-sdk/client-s3`) and run `npm install`, only within the
   approved implementation phase.
5. Run the local-only verification in §2.6, entirely before anything is deployed anywhere.
6. Run `prisma migrate deploy`/`migrate status` against the Neon direct connection string (Phase
   6, strictly after Phase 5's application deployment succeeds) — never against development,
   test, or E2E databases.
7. Create synthetic test accounts/evidence through the real application flows (Phase 7, strictly
   after Phase 6's migration succeeds).
8. Run verification (Phases 5–8) against the live staging deployment once it exists, and write the
   final staging readiness report (Phase 9).

**Nothing in this list has been done yet.** This document is the plan for doing it, pending your
review and the specific approvals called out throughout.

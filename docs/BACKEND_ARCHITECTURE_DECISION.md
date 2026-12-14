# Backend Architecture Decision

Status: **reversible technical decision**, made independently per the client's instruction
that engineering-level stack choices don't require sign-off (business decisions — hosting
budget, legal/compliance, API spend — still do, and are tracked in `OPEN_CLIENT_QUESTIONS.md`).
Nothing in this document is implemented yet; no backend code exists in this repository as of
this milestone. This records the recommendation so Phase 1 (`IMPLEMENTATION_ROADMAP.md`) starts
from a decided stack instead of re-litigating it.

## Recommendation

| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript, end-to-end | Same language as the frontend already in use; one team can own both sides; types can eventually be shared between API and client (e.g. request/response shapes). |
| Runtime | Node.js (LTS) | Default, boring, well-supported choice — appropriate for "practical and maintainable for a small team." |
| Framework | **Fastify** | TypeScript-first, built-in schema validation (useful given how much of this app is permission/shape-sensitive data), good performance, simpler and lighter than a full opinionated framework. **Express** is the documented alternative if the team prefers the most ubiquitous option instead — either is reasonable; Fastify is the primary recommendation. |
| Database | **PostgreSQL** | Relational, mature, available on every hosting provider, well-suited to the ownership-scoped, relationship-heavy schema in `DATA_MODEL.md`. |
| ORM & migrations | **Prisma** | TypeScript-first, generates fully-typed query clients, has first-class migration tooling. Directly reduces the single biggest risk called out in `SECURITY_AND_PRIVACY.md` (accidental cross-brand data leakage) by making it natural to write one centralized, typed "get campaigns scoped to this brand" function rather than hand-written SQL repeated per endpoint. |
| Sessions / auth | **Server-side sessions**, not stateless-only JWT | `SECURITY_AND_PRIVACY.md` requires being able to revoke a session immediately (e.g. suspending a creator/brand) — a pure stateless JWT can't do that without a revocation list, which is just a session store by another name. Recommended shape: short-lived signed access token + a server-side-tracked refresh/session record (DB or Redis-backed), delivered via an httpOnly, secure cookie. |
| OAuth integration | A lightweight, provider-agnostic OAuth2 client library (not a Next.js-specific solution, since this is a Vite SPA + separate API, not Next.js) | Each platform (X, Google/YouTube, Meta/Instagram) has its own OAuth2 variant; a thin, explicit implementation per provider — rather than a heavy all-in-one auth framework — keeps the surface area clear and auditable, which matters given how sensitive these tokens are (`SECURITY_AND_PRIVACY.md` §3). |
| Background jobs | Start with scheduled jobs (cron), not a full queue | For a small team's first version of analytics syncing, a simple scheduled job per platform is enough and is far less operational overhead than running a queue + worker system. Revisit a real queue (e.g. BullMQ + Redis) only if/when sync volume or retry complexity actually demands it — avoids overengineering a problem that doesn't exist yet. |
| Hosting | A small-team-friendly managed platform (e.g. Railway, Render, Fly.io — exact choice is a budget/preference decision, not an architectural one) for the API + Postgres; frontend stays on GitHub Pages as today | Keeps hosting operationally simple; no specific vendor is locked in here since pricing/preference is the deciding factor, not technical capability. |

## One practical consequence worth flagging now

The frontend is deployed as a static site on `akhlaqaliorakzai.github.io`; the API will live on
a different host. That makes this a **cross-origin** setup: the session cookie needs
`SameSite=None; Secure` (not the simpler `SameSite=Lax`) and the API needs CORS configured to
allow the GitHub Pages origin with credentials. This is a normal, solvable configuration detail
— not a blocker — but it's the kind of thing that's easy to lose an afternoon to if it's
discovered mid-implementation instead of planned for. An alternative that sidesteps it entirely
is routing the frontend and API under the same parent domain (e.g. API at `api.<domain>` once a
custom domain exists) — worth considering once a custom domain decision is made, but not a
reason to block starting backend work on the current GitHub Pages setup.

## What this unlocks next

With this decided, Phase 1 of `IMPLEMENTATION_ROADMAP.md` (real accounts & portal shells) can
proceed as: stand up a Fastify + Prisma + PostgreSQL service with the `User`/`CreatorProfile`/
`Brand` tables from `DATA_MODEL.md`, session-cookie auth, and endpoints matching the
`services/*.service.ts` call signatures already established on the frontend — meaning the mock
services built in this milestone are replaced function-by-function, not redesigned.

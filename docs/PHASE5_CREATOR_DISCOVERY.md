# Creator Discovery, Profiles & Social Platforms (Phase 5)

Status: **implemented and tested**, not a proposal. Extends the real Phase 1-4 foundation
(auth/campaigns/social/referrals/wallets) with: a searchable admin creator directory + detail
view, a genuinely working (not simulated) YouTube statistics sync, and a profile-completeness
signal on the Creator Portal. Everything else requested in this phase was either already real
(self-service profile edit, manual social-account + statistics submission — all built in Phase
3) or was investigated and found to have no legitimate, free, officially-supported
implementation path today (Instagram, Binance Square, CoinMarketCap) — see §4.

**The one rule that shaped every decision in this phase**: no fabricated analytics, scores, or
"verified" claims. Every new number either comes from a real database row the creator or admin
entered, or from a direct, officially-documented call to a platform's own public API — never a
guess, a scrape, or a defaulted placeholder dressed up as data.

## 1. What already existed (reused, not rebuilt)

A full audit (see git history around this phase) confirmed Phase 3 already shipped real,
working versions of most of what this phase's brief asked for:

- Creator profile view/edit (`GET`/`PATCH /api/creators/me`) — display name, country/region, bio.
- Social account links per platform (`PUT /api/creators/me/social-accounts/:platform`) with the
  full `PROFILE_SUBMITTED → OAUTH_CONNECTED → OWNERSHIP_VERIFIED → METRICS_API_VERIFIED` status
  enum already defined on `CreatorSocialAccount.status` (`SocialAccountStatus` in
  `schema.prisma`) — `METRICS_API_VERIFIED` existed as a schema value since Phase 3 but, before
  this phase, nothing ever set it.
- Manual statistics submission + admin review (`SocialMetricSubmission`, `source: SELF_REPORTED
  | API_VERIFIED`) — `API_VERIFIED` also existed unused since Phase 3.
- Public `/creators` and `/creators/:slug` pages — confirmed, by re-reading the code, to be
  100% Phase-0 illustrative mock data (`src/data/creators.ts`), same status as the public
  `/tracking` page already documented in `docs/OPEN_CLIENT_QUESTIONS.md` §10. Nothing here reads
  from the real `CreatorProfile` table at all. Deliberately left as-is — see §5.

None of this was rebuilt. Phase 5's actual new work was: (1) giving Admin a *searchable,
filterable, paginated* view over real creator data instead of only the full unpaginated list
Phase 1 already exposed, (2) a real external statistics source for the one platform where one
exists for free, and (3) a small UX signal (profile completeness) on top of fields that already
existed.

## 2. Admin creator directory

### Why a new endpoint instead of changing the old one

`GET /api/admin/creators` already existed (Phase 1, unpaginated, no filters, flat
`{ creators: [...] }`). Grepping the frontend found two existing call sites
(`admin-participants-panel.tsx`, `create-payment-dialog.tsx` — both creator-picker dropdowns)
that depend on exactly that shape. Changing it to add pagination/filtering would have silently
broken both pickers. Instead:

- `GET /api/admin/creators` — **left byte-for-byte unchanged.**
- `GET /api/admin/creators/search` — new, paginated (`page`/`pageSize`, max 50/page),
  filterable by free-text `search` (display name or email, case-insensitive contains),
  `countryRegion` (exact, case-insensitive), `platform`, and `verificationStatus`. Registered
  before `/creators/:id` in the router — same Express route-ordering requirement already
  documented for `admin-campaigns.routes.ts`.
- `GET /api/admin/creators/:id` — extended (nothing previously consumed its old `{ creator }`
  shape, confirmed via grep before changing it) to return `{ creator, referralInfo,
  participations }` in one call: the creator's profile + full social account list + each
  account's metric-submission history, their referral info (reusing
  `getOwnReferralInfo` unchanged), and their campaign participation history (reusing
  `listParticipationsForCreator` unchanged). No new query logic was written for either of those
  two pieces — both functions already existed as creator-self-service functions and don't care
  who calls them; the route layer (`requireRole("ADMIN")`) is what enforces that only an admin
  can pass an arbitrary id.

Nothing in the search/detail response is computed — every field is a stored column or an
association already in the schema. No engagement score, ranking, or synthetic "creator quality"
figure exists anywhere in this response.

### Frontend

`src/pages/admin/admin-creators-page.tsx` (previously a placeholder) is now a real search UI:
text search + platform filter + verification-status filter + pagination, each card linking to
`src/pages/admin/admin-creator-detail-page.tsx` (new) — a four-tab view (Profile / Social
accounts / Referrals / Campaign participation) built entirely from the new detail endpoint.

## 3. YouTube statistics sync — the one real automated integration

### Feasibility research (dated, factual, done before writing any code)

- **YouTube Data API v3**: confirmed via Google's current official documentation — an API key
  (no OAuth, no billing account, no payment method on file) is sufficient for `channels.list`.
  Default free quota is 10,000 units/day; `channels.list` costs 1 unit/call. Supports lookup by
  channel id (`id=`), modern handle (`forHandle=@name`), or legacy username (`forUsername=`).
  There is **no** direct lookup for the old `/c/CustomName` vanity URL shape — not implemented,
  not guessed at, to avoid ever silently syncing the wrong channel.
- **Instagram**: Basic Display API was deprecated in December 2024. The Graph API can read
  follower counts, but only for accounts explicitly connected through Meta's own OAuth flow, and
  reading *another* account's data at all requires **Advanced Access** — Meta App Review +
  business verification + a screencast demo. That's a business/compliance process with real lead
  time, not an engineering task that can be "built." Not implemented. Recorded as open question
  §25.
- **Binance Square**: its official API is publish-only (for posting), with no endpoint to read
  another account's follower count or post history. No automatable path exists. Not implemented.
  Recorded as open question §26.
- **CoinMarketCap**: has no creator/follower concept in its API at all (unchanged finding from
  the original open question §2).
- **X/Twitter**: unchanged from Phase 3 — the free API tier doesn't expose the metrics needed,
  and no paid tier or scraping workaround was used, per the standing no-paid-services rule.

### What was actually built

- `backend/src/config/env.ts` — optional `YOUTUBE_API_KEY` (server doesn't require it; when
  unset, the feature cleanly reports itself as unavailable rather than crashing or faking data).
- `backend/src/modules/social/youtube.service.ts` — `parseYoutubeChannelRef()` (recognizes
  `/channel/UC...`, `/@handle`, legacy `/user/Username`; rejects anything else with a 400, never
  guesses) and `fetchYoutubeChannelStats()` (calls `https://www.googleapis.com/youtube/v3/channels`
  via native `fetch`, no new HTTP library dependency). A `hiddenSubscriberCount: true` response
  is mapped to `subscriberCount: null` — never defaulted to `0`, so "the creator hid this" is
  never confused with "zero subscribers."
- `backend/src/modules/social/social.service.ts#syncSocialMetricsFromApi` — `POST
  /api/creators/me/social-accounts/:platform/sync`. Rejects any platform other than `YOUTUBE`
  with a 400 (no fake sync for any other platform). Enforces a 60-minute cooldown per account
  (keyed off the already-existing-but-previously-unused `CreatorSocialAccount.lastSyncedAt`
  column) to protect the shared daily quota from being exhausted by one creator's repeated
  clicks — returns 429 with the exact retry timestamp. On success: sets the account's `status` to
  `METRICS_API_VERIFIED` (first and only place this value is ever set), records the real channel
  id as `platformUserId`, and creates a `SocialMetricSubmission` with `source: API_VERIFIED`,
  **auto-approved** (`status: APPROVED` immediately — there's nothing for an admin to adjudicate
  in a direct reading from Google's own endpoint, unlike a self-reported number). Every call is
  audit-logged (`SOCIAL_METRIC_API_SYNCED`, actor + channel id — never the API key).
- `GET /api/auth/providers` gained a third `youtube: { enabled, reason? }` key (reusing the
  existing feature-flag-status endpoint already used for Google/X, rather than adding a new one)
  so the frontend can show/hide the sync button without guessing at server config.
- Frontend: `social-account-card.tsx` shows a "Sync from YouTube" button (replacing the manual
  submit dialog) only when `platform === "YOUTUBE"` and the server reports the feature enabled;
  every other platform keeps the unchanged manual self-report flow. The statistics section label
  distinguishes "(real, API-verified)" from "(self-reported)" so a creator or admin reading the
  same screen never mistakes one for the other.

### Honesty guarantees, concretely

- A submitted-but-unsynced profile URL is never labeled verified — `status` only changes from
  `PROFILE_SUBMITTED`/`SELF_REPORTED` to `METRICS_API_VERIFIED` after a real, successful API call.
  (`backend/tests/youtube-sync.test.ts` verifies the full success path across all three
  supported URL shapes, the unsupported-format rejection, the 404-channel-not-found case, the
  503-on-quota-exhaustion case, the 429 cooldown, the 400 wrong-platform rejection, and that
  `hiddenSubscriberCount` is preserved as `null` — never making a single real network call;
  `fetch` is mocked in every test.)
- The `YOUTUBE_API_KEY`-unset case (server has the feature fully wired but no key configured)
  returns a clean 503 — reasoned through by reading `fetchYoutubeChannelStats`'s own guard clause,
  the same way Phase 3's `GOOGLE_CLIENT_ID`-unset case was handled and documented without an
  automated test, since exercising it would require unsetting a real env var mid-suite.

## 4. Profile completeness

`computeProfileCompleteness()` (`backend/src/modules/creators/creators.routes.ts`) is a
transparent 0-100 score from five equally-weighted, genuinely-present-or-not checks: display
name, country/region, bio, an X link present, any *other* platform link present. Returned
alongside `profile` on both `GET` and `PATCH /api/creators/me`. **Not** a business rule or
eligibility gate — nothing anywhere reads this value to decide access to anything; it exists
purely so the Creator Portal's profile page can show a returning creator how filled-in their
profile is. The frontend's `ProfileCompletenessMeter` component says as much directly in its
copy ("not a score or ranking").

A companion `ProfileVisibilityCard` on the same page states plainly what Admin sees (everything),
what a Brand sees (nothing creator-identifying beyond what a campaign submission already
exposes — unchanged from Phase 2/3), and what the public sees (nothing real at all today — the
public `/creators` directory is still illustrative content, see §5).

## 5. Public creator profiles — deliberately unchanged

The public `/creators` and `/creators/:slug` pages were inspected and found to show only
Phase-0 mock data, never anything from the real `CreatorProfile` table. Converting them to show
real registered creators would be a product decision about early-platform creator privacy and
exposure timing that the client has not made — inventing that decision was explicitly against
this phase's rules. This is recorded, not silently left ambiguous: `docs/OPEN_CLIENT_QUESTIONS.md`
§24 asks the question directly and states the honest fallback if the client says yes later
(only `displayName`/`bio`/platform links would ever be public — never `countryRegion`, email,
wallet, referral, or admin-only fields). No code changed on the public site this phase.

## 6. Database changes

One migration: `20261217000000_add_social_api_sync_audit_action` — adds
`SOCIAL_METRIC_API_SYNCED` to the `AuditAction` enum. No other schema changes. No new tables, no
new columns — `lastSyncedAt` and `platformUserId` on `CreatorSocialAccount`, and the
`METRICS_API_VERIFIED`/`API_VERIFIED` enum values, all already existed since Phase 3 and were
simply used for the first time.

## 7. Security & privacy review

- Every admin-only route in this phase sits behind the existing `requireAuth, requireRole("ADMIN")`
  middleware on `adminRouter` — nothing new was added to that chain, and nothing bypasses it.
- The new `/creators/search` and extended `/creators/:id` admin routes return only fields that
  were already admin-visible before this phase (full profile, full social account list) — no new
  field exposure, just search/filter/pagination/aggregation over existing data.
- The YouTube sync route is creator-self-service only (`creatorsRouter`, scoped to
  `req.user!.id` → the caller's own `creatorProfileId`, via `getOwnProfileIdOrThrow`) — there is
  no way for one creator to trigger a sync against another creator's account, and no `:id`
  parameter exists anywhere on that router for one to even attempt it.
- The YouTube API key is read only from server-side env config, never sent to or accepted from
  the client, and never appears in any response body or audit-log entry (only the resulting
  channel id and platform are logged).
- No new dependency was added — `fetch` is native to the Node version already in use. `npm audit`
  status is unchanged from Phase 4 (the one pre-existing, already-tracked `zod` advisory).

## 8. Test results

- Backend: **199 tests passing** (169 carried over from Phases 1-4, unchanged + 30 new —
  `tests/admin-creators-directory.test.ts` and `tests/youtube-sync.test.ts`), via
  `npm run test` (Vitest + Supertest against a real local Postgres test database). Backend
  `eslint` and `tsc -b --noEmit` both clean. `prisma validate` passes.
- Frontend: **17 tests passing**, unchanged from Phase 4 — no new RTL component tests were added
  for the new admin creator-directory/detail pages or the profile-completeness/YouTube-sync UI,
  the same precedent already set (and documented in `CLAUDE.md`'s "Known limitations") for the
  Phase 2 campaign-management screens. Frontend `tsc -b`, `vite build`, and `eslint` all clean.

## 9. Skipped / deferred, with reasons

- **Instagram automated stats** — blocked on Meta App Review + business verification (§3, §25).
  Not an engineering gap; a business-process one.
- **Binance Square automated stats** — no read API exists at all today (§3, §26).
- **CoinMarketCap automated stats** — no creator/follower concept in its API (unchanged, §2).
- **X/Twitter automated stats** — unchanged from Phase 3; free tier insufficient, no paid tier
  used per the no-paid-services rule.
- **Public `/creators` directory conversion to real data** — an unconfirmed product/privacy
  decision, not made here; recorded as open question §24.
- **New frontend RTL tests for the Phase 5 screens** — deferred on the same basis Phase 2's
  campaign screens were (see `CLAUDE.md`); backend coverage for the same features is thorough.

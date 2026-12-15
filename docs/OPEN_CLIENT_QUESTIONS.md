# Open Questions for the Client

Only decisions that genuinely require client input are listed here — nothing the client has
already answered in the brief is repeated as a question.

### 1. Builder Score, Smart Followers, Soara Score — definitions and formulas

**What needs deciding:** What each score measures, what inputs it needs, and how it's
calculated.
**Why it matters:** These three scores are referenced by name across the Creator Portal
(profile), Admin Portal ("review creator scores and rankings"), and Impact Cards. Without a
real formula, none of that UI can show real numbers.
**Can we proceed without it?** Yes — the surrounding features (portal shells, campaigns,
referrals, wallets) are independent of this and can be built first. The score displays
themselves should show as "coming soon" rather than placeholder numbers until this is answered.

### 2. What does "connecting CoinMarketCap" mean for a creator?

**What needs deciding:** CoinMarketCap is a market-data aggregator, not a social content
platform — there's no obvious equivalent of "likes/comments/impressions" there. Is this meant
to be a profile-link/credibility badge, participation in CMC's community features, or something
else?
**Why it matters:** Building the wrong thing here wastes engineering effort; the answer changes
whether this is even an "integration" in the same sense as X/Instagram/YouTube.
**Can we proceed without it?** Yes — this platform can simply be excluded from the first
integration milestone without blocking anything else.

### 3. Are the proposed referral percentages (5% creator-referral, 10% project-referral) final?

**What needs deciding:** The brief itself flags both as provisional ("may be revised" /
"subject to further agreement").
**Why it matters:** These are stored as admin-configurable values either way (per the
confirmed "do not hardcode" requirement), so this doesn't block building the feature — it just
determines what the *initial* configured values should be.
**Can we proceed without it?** Yes — launch with the stated proposed values, clearly editable
by an admin, and update them whenever confirmed.

### 4. X API cost approval

**What needs deciding:** Once a live technical spike confirms X's current API tier pricing
(this changes frequently — see `INTEGRATION_FEASIBILITY.md`), does the client approve that as
an ongoing operating cost?
**Why it matters:** This is a recurring budget line, not a one-time engineering cost, and it
specifically gates whether real X impressions/likes/comments are achievable within budget.
**Can we proceed without it?** Yes, partially — X login/authentication is likely feasible
regardless; only the analytics side depends on this answer.

### 5. Does Admin need more than one permission tier at launch?

**What needs deciding:** Whether all admins should have identical full access at launch, or
whether the client already anticipates e.g. a support-only admin vs. a finance/payout-approving
admin on day one.
**Why it matters:** Affects whether the initial role model needs sub-permissions now or can add
them later without rework.
**Can we proceed without it?** Yes — a single admin role is a safe default; the model is
designed so permission tiers can be layered in later.

### 6. Wallet verification and payout execution process

**What needs deciding:** How wallet ownership should be verified (signed-message is the
proposed default), whether payouts start fully manual (an admin executes each payment) or need
some automation from day one, and whether BEP20 is the only network to support at launch.
**Why it matters:** Directly shapes the Wallet/Payment feature's engineering scope and security
design.
**Can we proceed without it?** Yes, with a safe default: signed-message ownership verification
+ fully manual admin-executed payouts for v1, per `INTEGRATION_FEASIBILITY.md`'s
recommendation.

### 7. Legal/compliance review for international crypto payouts

**What needs deciding:** Whether Creator League has (or needs) legal/compliance guidance on
paying creators internationally in crypto, given jurisdiction-dependent considerations.
**Why it matters:** This is a legal question, not an engineering one, and ideally should be
resolved before real payments go live — not after.
**Can we proceed without it?** Yes for building the UI/tracking around payments; no for
actually executing real payouts.

### 8. Brand onboarding trigger

**What needs deciding:** Who/what initiates creating a brand's portal account — does an admin
manually create it after a collaboration is agreed, or is there meant to be some semi-automated
step after a `/start-campaign` enquiry is accepted?
**Why it matters:** Determines the exact invite/first-login flow to design.
**Can we proceed without it?** Yes — "admin manually creates brand accounts" is a reasonable
default assumption for v1.

### 9. Final support channel details

**What needs deciding:** The actual Telegram bot/handle and official company-domain support
email address(es), once finalized.
**Why it matters:** Nothing can be wired up or displayed without real values — and per
instructions, none have been invented anywhere in this documentation or will be in
implementation.
**Can we proceed without it?** Yes for everything else; no for actually launching the support
touchpoints themselves.

### 10. Should the existing public `/tracking` page be kept, retired, or repurposed?

**What needs deciding:** Once the real, authenticated brand-portal tracking view exists, does
the client want the current public demo page kept (as an illustrative "see how it works" page),
retired, or changed into something else?
**Why it matters:** Avoids ambiguity about whether it's a real product surface or a marketing
illustration going forward.
**Can we proceed without it?** Yes — `SYSTEM_ARCHITECTURE.md` proposes keeping it as a public
illustrative page by default; this can be overridden at any time without affecting other work.

### 11. Is the five-platform list final?

**What needs deciding:** Whether X/CoinMarketCap/Binance Square/Instagram/YouTube is the
complete and final list, or whether others (e.g. TikTok, Farcaster — both already present as
cosmetic platform options in the existing codebase) should be anticipated later.
**Why it matters:** Purely for expectation-setting — the data model is already built to be
platform-extensible, so this doesn't change engineering approach either way.
**Can we proceed without it?** Yes — no action required regardless of the answer.

## Phase 2 — Campaign Management

The following were encountered while building the real campaign/application/submission system
(see `docs/CAMPAIGN_SYSTEM.md`). Each was resolved with a stated, documented default so work
could continue — none of these defaults are hidden assumptions.

### 12. Is the simplified submission-status model acceptable?

**What needs deciding:** The brief suggested a 6-status submission lifecycle including a distinct
`ADMIN_REVIEW` ("admin is actively looking at this") state. The shipped implementation collapses
that into one persisted `SUBMITTED` ("awaiting admin") resting state — `ADMIN_REVIEW` exists in
the database enum for forward-compatibility but nothing currently sets it.
**Why it matters:** If the client specifically wants a visible "claimed for review" step (e.g. to
show which admin is actively working a submission, or to lock it from being picked up twice),
that's a real feature to add, not a bug to fix.
**Can we proceed without it?** Yes — this was built and tested as the resting model; the brief
itself explicitly permitted adapting the suggested statuses for a cleaner model.

### 13. Should resubmission also be allowed from REJECTED, not only CHANGES_REQUESTED?

**What needs deciding:** Currently a creator can only submit a new version while the submission is
in `CHANGES_REQUESTED`. A `REJECTED` submission is terminal — no resubmission path exists.
**Why it matters:** Some campaigns may want a firm "no, this is rejected, final" (current
behavior); others may want rejection to still allow one more attempt.
**Can we proceed without it?** Yes — terminal-on-reject is the safer default and matches "do not
invent lenient business rules the client hasn't asked for."

### 14. Should a creator be allowed to re-apply to a campaign after withdrawing?

**What needs deciding:** `CampaignApplication` has a unique constraint on
`(campaignId, creatorProfileId)` — one application row per creator per campaign, ever. A creator
who withdraws a `PENDING` application cannot apply to that same campaign again; the row simply
sits at `WITHDRAWN` permanently.
**Why it matters:** This may be too strict if the client expects "changed my mind, let me apply
again" to be normal creator behavior.
**Can we proceed without it?** Yes — one-application-ever is the conservative default
(prevents spam re-applications) and is enforced at the database level, so relaxing it later is a
schema/logic change, not a quick toggle — worth confirming before creators start hitting it in
practice.

### 15. Should `participantLimit` block applications once full, or only block acceptance?

**What needs deciding:** Currently a campaign's `participantLimit` is checked only when an admin
tries to **accept** an application (`decideApplication`) — a creator can apply to an already-full
campaign and only find out at decision time, rather than being blocked from applying at all.
**Why it matters:** Affects creator experience (wasted applications to full campaigns) vs.
engineering complexity (checking at apply-time requires re-checking at accept-time anyway, since
other applications could be accepted in between).
**Can we proceed without it?** Yes — blocking only at accept-time is simpler and still fully
prevents over-filling a campaign (the actual constraint that matters); it just doesn't give early
feedback to the applicant.

## Phase 3 — Social Accounts, Authentication & Analytics

The full feasibility research and every decision below is written up in detail in
`docs/SOCIAL_AUTH_AND_ANALYTICS.md` §11 — summarized here for visibility alongside the rest of
this list.

### 16. Is X sign-in/statistics worth paying for?

**What needs deciding:** X's current API pricing bills $0.010 per "user read" — the exact call
needed both to complete X sign-in and to fetch follower/following/post counts — with no free tier
available to a newly created developer app (confirmed against X's own documentation and pricing
page as of this writing). Nothing was built against this, per the zero-paid-services policy.
**Why it matters:** The client explicitly asked for X sign-up and X statistics; this is the one
place in the brief where "do it for free" and "build what was asked" turned out to conflict.
**Can we proceed without it?** Yes — Google sign-in covers the authentication requirement for
now, and the manual statistics submission/Admin review workflow covers the statistics requirement
in the meantime. If the client approves the recurring cost, the architecture was built so adding
real X OAuth is additive, not a rework.

### 17. Should onboarding completion (country/region + X profile) ever block access to features?

**What needs deciding:** A Creator who registers via Google starts without a country/region or X
profile (Google doesn't provide either). Currently this is surfaced as a dismissible prompt, never
enforced.
**Why it matters:** Email/password registration already requires both up front — Google sign-up
is the only path that can leave them missing, so there's a real inconsistency in how "complete" a
Creator account is depending on how they signed up.
**Can we proceed without it?** Yes — not gating anything is the safer default (avoids breaking an
otherwise-working flow for a Google-registered creator); revisit if the client wants it enforced.

### 18. Is a link-only "evidence" field an acceptable substitute for real file upload?

**What needs deciding:** Creators submitting manual social statistics can paste a link to an
existing public screenshot, but there's no way to upload a file directly — this project has no
storage pipeline, and standing one up wasn't done unilaterally given the zero-paid-services
constraint (most real options have a free tier, but picking one is a product/vendor decision, not
an engineering default).
**Why it matters:** Affects how easy it is for a creator to actually provide evidence.
**Can we proceed without it?** Yes — the review workflow works fully without it; an admin can
still ask a creator for more context via the review note field.

## Phase 4 — Referrals, Earnings, Wallets, Scores

The full write-up (architecture, what was and wasn't built, exact reasoning) is in
`docs/PHASE4_REFERRALS_EARNINGS_WALLETS.md`. Summarized here for visibility alongside the rest of
this list — every item below blocks a *calculation or payout*, never the underlying record-keeping,
which is built and working.

### 19. Creator-referral commission eligibility and calculation

**What needs deciding:** The client's own example (`docs/PRODUCT_REQUIREMENTS.md` §F) ties the 5%
commission to "participation **and winning in an eligible paid category**" — but which campaign
categories count as "eligible," what "winning" means operationally (approved submission? campaign
completion? something else?), and whether the 5% is itself final, are all unconfirmed.
**Why it matters:** Any commission number shown without these rules would be fabricated, not
calculated — exactly what we were told not to do.
**Can we proceed without it?** Yes — the referral *relationship* (who referred whom) is fully built
and working (`CreatorReferral`, referral codes, redemption, admin revoke). No commission amount is
computed or displayed anywhere; there is simply no code path that produces one yet.

### 20. Brand/project-referral revenue, attribution timing, and the 10% rate

**What needs deciding:** What "what Creator League receives from that brand/project" actually
means in practice (total contract value? a specific line item? something else), when attribution
should be considered final, and whether 10% is confirmed (the brief itself says "subject to further
agreement").
**Why it matters:** Same reason as #19 — nothing here can be calculated honestly yet.
**Can we proceed without it?** Yes — `BrandProfile`/`BrandInvitation` now carry an optional
`referredByCreatorId`, settable only by the admin creating the invitation (brands don't self-register,
so this is the only real point of attribution). No revenue or commission is calculated from it.

### 21. Wallet ownership verification method

**What needs deciding:** `docs/SECURITY_AND_PRIVACY.md` §6 proposes signed-message verification but
flags the exact flow, re-verification policy, and multi-wallet rules as still open. This was already
listed as question #6 above; repeated here because Phase 4 is the first phase that actually built the
`Wallet` model it affects.
**Why it matters:** Sending a payout to an unverified address the creator doesn't actually control is
a real financial risk once real payouts begin.
**Can we proceed without it?** Yes — creators can add/manage wallet addresses today (multiple
wallets, one marked primary), all stored as `verificationStatus: UNVERIFIED`. No code anywhere
claims or sets `VERIFIED`; the field exists for when a method is agreed. **Treat every wallet
address as creator-claimed, not creator-proven, until this is answered** — a real admin-executed
payout should involve an out-of-band confirmation step with the creator regardless.

### 22. Builder Score / Smart Followers / Soara Score formulas (still unresolved — restated)

**What needs deciding:** Same as question #1 — restated because Phase 4 added the `CreatorScore`
table these would live in.
**Why it matters:** Unchanged from #1.
**Can we proceed without it?** Yes — the table exists (so historical scores stay interpretable once
a formula lands) but nothing writes to it and no endpoint or screen reads from it. Deliberately not
built further than that; see `docs/PHASE4_REFERRALS_EARNINGS_WALLETS.md` for why a "coming soon"
screen wasn't added either (there's nothing real to show yet, and a placeholder page risked looking
more finished than it is).

### 23. Does a payment record ever need to link to the specific campaign/deliverable it's for?

**What needs deciding:** The admin-created `Payment` record has a free-text `description` field
(e.g. "Campaign X — final payout") rather than a structured foreign key to a specific `Campaign`,
`CampaignParticipant`, or `CreatorReferral` row, because which of those (if any) a given payment
should be tied to depends on the still-unconfirmed commission rules above.
**Why it matters:** A structured link would be more useful for reporting once rules exist, but
guessing the wrong shape now means reworking it later anyway.
**Can we proceed without it?** Yes — free text is honest about what's actually known today (an
admin's own description of why they're recording this payment) and doesn't block anything; a
structured reference can be added once there's a real source (an approved submission, a calculated
commission) to link to.

## Phase 5 — Creator Discovery, Profiles & Social Platforms

### 24. Should the public `/creators` directory ever show real registered creators?

**What needs deciding:** `/creators` and `/creators/:slug` are still, as of Phase 5, 100%
Phase-0 mock data (`src/data/creators.ts`) — fabricated engagement rate, audience size, rank,
rate-per-post, recent content, and campaign history, none of it backed by the real `CreatorProfile`
table. This was true before Phase 5 and remains true after it — no Phase 5 work touched these
pages or their data source.
**Why it matters:** Converting this page to show real creators would mean either (a) exposing
early/sparse real signups before the platform has meaningful public traction, or (b) a significant
UI rework to remove fields that have no real equivalent (engagement rate, rank, audience size —
none of this exists for a real creator without the scoring/analytics work that's still blocked on
`docs/OPEN_CLIENT_QUESTIONS.md` §1/§22). This is a product decision about *when* and *what* to show
publicly, not an engineering one.
**Can we proceed without it?** Yes — this page is treated the same way `/tracking` already is (see
question #10 above): a public, illustrative marketing page, not a live product surface, until the
client says otherwise. No real creator's private data is at risk either way, since nothing real is
displayed. If/when the client wants it converted, the honest version would show only: display name,
bio, and platform links the creator has added — nothing fabricated, and no `countryRegion` (private
per `docs/SECURITY_AND_PRIVACY.md` §4).

### 25. Is Meta App Review + business verification something the client is prepared to pursue for Instagram?

**What needs deciding:** Instagram's Basic Display API was deprecated in December 2024; the only
remaining option (Graph API) requires the connected account to be a Professional (Business/Creator)
account, a registered Meta Developer App, and — to read *any* creator's account other than the
developer's own test account — **Advanced Access**, which requires Meta App Review, business
verification, and a submitted screencast demo. This is a business/compliance process with real
lead time, not a coding task.
**Why it matters:** Nothing about this is paid (Meta doesn't charge per call), but it can't be
completed inside an engineering sprint — it requires the client's business entity to go through
Meta's formal review.
**Can we proceed without it?** Yes — Instagram statistics stay in the existing manual
self-reported + admin-review workflow (`docs/SOCIAL_AUTH_AND_ANALYTICS.md`) until/unless the
client completes Meta's review process. No Instagram API code was written.

### 26. Binance Square and CoinMarketCap — confirmed: no automatable path exists today

**What needs deciding:** Nothing — this is a factual finding, not a decision. Binance Square's
official API is publish-only (posting your own content); there is no official endpoint to read
another account's follower count or posts. CoinMarketCap is a market-data aggregator with no
creator-follower concept at all (already flagged as ambiguous in question #2). Neither platform
offers a legitimate, scrapable-free path to real statistics.
**Why it matters:** Confirms the existing manual-submission workflow is the only honest option for
these two platforms for the foreseeable future, not just "for now."
**Can we proceed without it?** Yes — no action needed; this isn't blocking anything.

## Phase 6 — Admin Account & Access Management

### 27. Self-serve password reset ("forgot password")

**What needs deciding:** There is no password-reset path of any kind today — not self-serve, not
admin-assisted. A locked-out creator or brand has no recovery option besides contacting whoever
runs the platform out-of-band. A genuine self-serve "forgot password" flow needs an email-delivery
channel to send the reset link to, and this project has no paid email service in scope (the same
constraint that already makes brand invitation delivery a manual admin task — see
`docs/INTEGRATION_FEASIBILITY.md`). An **admin-initiated** reset (the admin generates a one-time
reset link and delivers it manually, mirroring the existing brand-invitation pattern exactly) would
not require any new paid infrastructure, but it is a different user experience than self-serve and
hasn't been requested anywhere in the existing project documentation.
**Why it matters:** This is a real account-recovery gap, not a cosmetic one — but building either
version without a steer would mean guessing at a product decision (self-serve vs. admin-assisted)
rather than following a recorded requirement.
**Can we proceed without it?** Yes — no code was written for this in Phase 6. Flagging it here
rather than guessing at which version to build.

### 28. In-app/email notifications

**What needs deciding:** There is no notification system anywhere in the app — no email, no
in-app alert, no webhook — for any event (a submission being reviewed, a payment status changing,
a referral being redeemed, an account being deactivated, etc.). Every one of those events is
already recorded in the `AuditLog` (admin can now see it via the Phase 6 audit log viewer), but the
affected creator/brand is never proactively told.
**Why it matters:** This is new infrastructure — a data model for notification state (read/unread,
delivery channel) plus hooks into every existing event-writing service function plus a UI
surface — roughly comparable in size to the rest of this phase combined, and it depends on the same
no-paid-email-service constraint as question #27 above if any channel beyond in-app is wanted.
**Can we proceed without it?** Yes — no code was written for this in Phase 6. This is flagged as a
candidate for its own future phase, not attempted as a partial/half-built feature here.

### 29. Does deactivating a creator or brand account need to affect their in-flight campaigns, submissions, or payments?

**What was built:** `POST /api/admin/creators/:id/status` and `POST /api/admin/brands/:id/status`
only ever toggle `User.isActive`, which blocks login/API access immediately (enforced in
`require-auth.ts`, which already re-checked this on every request since Phase 1 — Phase 6 only
added the trigger). Deactivation deliberately does **not** cascade into anything else: an active
campaign participant stays `ACTIVE`, a pending payment stays `PENDING`, existing submissions are
untouched. An admin who wants to also remove a deactivated creator from an active campaign uses the
existing "remove participant" action separately.
**Why it matters:** Auto-cascading (e.g. "deactivating a creator also removes them from every
active campaign") is a plausible alternative design, but it's a business-rule decision about what
"deactivated" is supposed to mean operationally — not an engineering default that was obviously
implied by existing docs.
**Can we proceed without it?** Yes — the current behavior (login block only, nothing else touched)
is the safer default and was implemented. Flagging the alternative here in case it's not what's
wanted.

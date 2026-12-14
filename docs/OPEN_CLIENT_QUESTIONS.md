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

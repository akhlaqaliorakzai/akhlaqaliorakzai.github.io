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

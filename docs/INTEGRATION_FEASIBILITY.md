# External Integration Feasibility

Status: desk research from general platform-API knowledge, **not a substitute for a live
technical spike.** API pricing, tier limits, and policies for these platforms (X in
particular) change frequently and have changed significantly in the recent past. Every
number and capability below should be re-verified against the current official documentation
immediately before any implementation decision is made or any commitment to the client about
what metrics will be available. Where confidence is limited, that is stated explicitly rather
than smoothed over.

Nothing below should be read as "this is definitely available" — it should be read as "this is
what's documented/understood today, confirm before building."

## X (Twitter) — mandatory platform

| | |
|---|---|
| **Developer account** | Required: a X Developer Portal account + an App registered in it. |
| **Authorization method** | OAuth 2.0 with PKCE ("Sign in with X") for user login/identity. This is generally the most accessible part — letting a user authenticate with their X account is usually feasible even on lower access tiers. |
| **API capabilities for metrics** | Reading a user's own post-level metrics (impressions, likes, reply/comment counts) requires the **data API**, which is separate from login, and is tiered/paid. |
| **Relevant metrics** | Public engagement counts (likes, reposts, replies) are more consistently available than **impressions**, which have historically been inconsistently exposed via the API even when visible to the user on the X website/app. This must be verified directly — do not promise impressions data to the client until confirmed against the current API response schema. |
| **Access restrictions** | X's API access has gone through multiple restructurings since 2023 (tier names, included quotas, and pricing have all changed more than once). As of the last confirmed structure, there was a Free tier (very limited, largely write/post-only, not useful for reading a creator's own analytics at scale), and paid tiers (historically named Basic/Pro, with Basic priced around the low hundreds of USD/month and capped read volumes) required for meaningful read access. **Treat all of this as needing re-confirmation** — this is the single highest-risk integration in the whole plan because of how often it has changed. |
| **Pricing** | Non-trivial and realistically a recurring operating cost, not a one-time engineering cost — needs a budget decision from the client, not just engineering time (see `OPEN_CLIENT_QUESTIONS.md`). |
| **Rate limits** | Tier-dependent; lower tiers have historically been restrictive enough to make "poll every creator's stats frequently" impractical without a higher (costlier) tier. |
| **App review** | X apps generally need to be configured with the correct OAuth scopes/permission level in the developer portal; the level of review has varied by tier and use case. |
| **Real-time feasibility** | Unlikely to be both real-time and economical at launch. A scheduled/batched refresh (e.g. daily or on-demand per creator) is the realistic starting point. |
| **Alternative approach** | If the paid tier cost is prohibitive: (a) rely on OAuth login only (for identity/authentication) and be transparent with creators that detailed analytics require a manual submission or periodic sync, or (b) evaluate a unified third-party analytics provider (below) that already holds X API access at scale and resells normalized data — shifts the cost but may still not be cheap, and adds a dependency. |
| **Confidence** | Login/OAuth: moderate-high confidence it's workable. Metrics API cost/capability: **low confidence** in current specifics — this needs a live spike against the current X Developer Portal before any commitment is made to the client. |

## CoinMarketCap — optional platform

| | |
|---|---|
| **What it actually is** | CoinMarketCap is a cryptocurrency market-data aggregator (prices, rankings, market cap). It is **not** a social content platform with posts, likes, or comments in the way X/Instagram/YouTube are. |
| **Developer account / API** | CoinMarketCap does publish a public API, but it serves market/price data — there is no known CMC "creator profile" or "content engagement" API comparable to a social platform's. |
| **Open question this raises** | It's unclear what "connecting CoinMarketCap" is meant to measure for a creator — a CMC profile link for credibility display, participation in CMC's community/comment features, or something else. **This needs a direct question back to the client rather than an assumption** (see `OPEN_CLIENT_QUESTIONS.md`) — building against a guess here risks wasted engineering effort. |
| **Confidence** | High confidence that CMC has no general-purpose social-engagement API; low confidence about what the client actually intends by "optional platform: CoinMarketCap" without clarification. |

## Binance Square — optional platform

| | |
|---|---|
| **What it is** | Binance's in-app social/content feed for crypto-related posts. |
| **Developer account / API** | No confirmed, broadly-documented public third-party API for reading Binance Square post engagement metrics is known with confidence at the time of this report. |
| **Recommendation** | This requires direct, current investigation — checking Binance's official developer documentation and, if necessary, contacting Binance directly — before any capability is assumed or promised. Do not design a feature around Binance Square metrics until this is confirmed in writing from Binance's own docs. |
| **Alternative approach** | If no public API exists: a manual/self-reported approach (creator pastes a profile link; admin or the creator manually records notable stats) is the realistic fallback, the same as for any platform without programmatic access. |
| **Confidence** | Low — flagged explicitly as unresearched-with-confidence rather than guessed at. |

## Instagram (Meta Graph API) — optional platform

| | |
|---|---|
| **Developer account** | Meta Developer account + a registered Meta App. |
| **Authorization method** | Facebook Login OAuth, with Instagram access granted through it. |
| **Eligibility constraint** | Only **Instagram Business or Creator accounts** (linked to a Facebook Page) can be accessed via the Graph API's Insights endpoints — a personal/non-business Instagram account cannot be measured this way. Creators with personal accounts would need to convert, which is a real adoption friction point worth surfacing to the client. |
| **API capabilities** | Instagram Graph API Insights can provide account- and media-level metrics (impressions, reach, engagement) for eligible Business/Creator accounts. |
| **App review** | Meta requires **App Review** for the specific permissions needed (e.g. `instagram_basic`, `instagram_manage_insights`) before they work for accounts outside your own test users — this has a real lead time (Meta's review process is not instant and can require demonstrating the exact use case). |
| **Rate limits** | Graph API applies standard call-volume rate limiting per app/user; generally workable for per-creator periodic syncing, not for high-frequency polling. |
| **Real-time feasibility** | Periodic sync is realistic; true real-time is not necessary per the client's own stated expectations. |
| **Confidence** | Moderate-high confidence in the general shape (this is one of the more mature, well-documented APIs here) — the Business/Creator-account eligibility requirement specifically should be treated as the main practical gate, and the App Review timeline as the main scheduling risk. |

## YouTube (Data API v3 + Analytics API) — optional platform

| | |
|---|---|
| **Developer account** | Google Cloud project + YouTube Data API v3 enabled, OAuth consent screen configured. |
| **Authorization method** | Google OAuth 2.0. |
| **Two different APIs, two different access levels**: | |
| — YouTube **Data API v3** | Public metadata is readable without the channel owner's authorization for public videos — channel info, video list, and **public counters** (view count, like count, comment count) that are already visible on the public video page. |
| — YouTube **Analytics API** | Requires the channel owner's own OAuth consent (`youtube.readonly` / `yt-analytics.readonly` scopes) and provides materially more — watch time, traffic sources, audience retention, and similar — none of which is available without that creator explicitly connecting their account. |
| **Access restrictions** | Standard Google API quota system — a daily quota of "units" shared across all calls; generous enough for moderate per-creator sync but can require a quota increase request from Google for scale, which has a review/approval step. |
| **Pricing** | The Data/Analytics APIs themselves are free to use within quota; cost risk here is operational (quota management), not a paid-tier fee like X. |
| **Real-time feasibility** | Periodic sync is realistic and sufficient. |
| **Confidence** | Relatively high confidence this is the most accessible and cheapest of the four optional platforms to integrate for genuinely authorized metrics, precisely because public video counters don't even require creator authorization, and the authorized tier (Analytics API) is free within quota. |

## Unified third-party analytics/creator-data providers

Commercial aggregators exist (categories include "influencer marketing platforms" and
"creator analytics APIs") that offer a single integration surface across multiple social
platforms, often handling the OAuth dance and metric normalization themselves, in exchange for
a subscription or usage-based fee. This is a legitimate alternative worth evaluating seriously,
specifically for the platforms where direct integration is hardest or most expensive (X,
Binance Square) — it trades engineering time and platform-relationship risk for a recurring
vendor cost and a dependency on that vendor's own access staying intact. **No specific vendor is
named or recommended here** — this needs its own short evaluation pass (pricing, coverage of
the five required platforms, data freshness, and contract terms) before being treated as a real
option, not assumed to be cheaper or easier by default.

## Wallet authentication & BEP20 payments

| | |
|---|---|
| **Proving wallet ownership** | Standard, well-established pattern: the creator signs a one-time message with their wallet (e.g. via WalletConnect or an injected browser wallet / Trust Wallet's in-app browser) and the backend verifies the signature. This proves *control* of the address, not identity — it is not KYC. |
| **Technology** | Mainstream open-source libraries exist for this (wallet-connection + message-signing flows are a solved, common problem across EVM-compatible chains, which includes BNB Smart Chain/BEP20). No exotic tooling is required for the "connect and verify ownership" half. |
| **The harder half: sending BEP20 payments out** | This is a genuine operational and security undertaking, not a small feature: Creator League needs its own treasury wallet(s), a secure key-management approach (the client's own instruction to never store creators' seed phrases/keys applies to *their* wallets — the company's own payout wallet key security is a separate, equally serious concern), a way to queue/execute/confirm on-chain transactions, and visibility into transaction status (pending/confirmed/failed) for the admin payout screen. |
| **Compliance consideration** | Paying creators internationally in crypto may carry jurisdiction-specific regulatory/compliance considerations depending on where Creator League and its creators are based. This is a **business/legal question, not an engineering one**, and should be confirmed with the client/their counsel before the payments feature is built, not after. |
| **Recommendation** | Treat wallet *connection* (proving ownership) as low-risk and buildable soon. Treat the *payout execution* system as its own dedicated workstream requiring explicit security design review (see `SECURITY_AND_PRIVACY.md`) and, likely, a decision about whether payouts are executed manually by an admin via their own wallet/exchange initially (lower engineering lift, slower, more error-prone) versus a semi-automated treasury system (higher engineering lift, needs real security investment) — this is a sequencing decision for `IMPLEMENTATION_ROADMAP.md`, not something to default into. |

## Summary table

| Platform | Auth feasible? | Metrics feasible? | Cost risk | Confidence |
|---|---|---|---|---|
| X | Yes (login) | Uncertain / tiered & paid | High | Low-moderate |
| CoinMarketCap | N/A — not a social platform | Unclear what's even being asked | Low | Low (needs client clarification) |
| Binance Square | Unconfirmed | Unconfirmed | Unknown | Low (needs direct research) |
| Instagram | Yes, Business/Creator accounts only | Yes, with App Review | Moderate (review lead time) | Moderate-high |
| YouTube | Yes | Yes (public counters free, deeper data needs creator OAuth) | Low | Moderate-high |
| Wallet connect (BEP20) | Yes | N/A | Low (connect) / High (payout system) | High (connect) / Moderate (payout execution) |

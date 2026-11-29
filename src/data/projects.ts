import type { Project } from "@/types";

export const PROJECTS: Project[] = [
  {
    id: "prj_01",
    slug: "nexora-protocol",
    name: "Nexora Protocol",
    tagline: "Cross-chain liquidity routing for the next generation of DeFi.",
    description:
      "Nexora aggregates liquidity across 14 chains into a single swap interface, cutting slippage for traders moving large positions. The campaign supports the mainnet liquidity push ahead of the v3 launch.",
    category: "DeFi",
    status: "open",
    platforms: ["X", "YouTube"],
    rewardPool: 42000,
    opportunities: 18,
    ratePerPost: 650,
    deadline: "2026-12-18",
    tags: ["cross-chain", "liquidity", "mainnet"],
    featured: true,
    createdAt: "2026-11-02",
    requirements: [
      "Minimum 1 long-form video or 3 thread posts covering the v3 liquidity routing mechanics",
      "Must disclose sponsorship per platform guidelines",
      "Include tracked referral link in bio or pinned post for the campaign duration",
    ],
    eligibility: [
      "5,000+ followers on primary platform",
      "Prior content covering DeFi or cross-chain infrastructure",
      "No prior campaign strikes on Creator League",
    ],
    objectives: [
      "Drive qualified traffic to the v3 liquidity app",
      "Educate traders on cross-chain routing mechanics",
      "Build awareness ahead of the NXR token generation event",
    ],
    submissionInstructions:
      "Submit a draft or outline via the application form. The Nexora team reviews within 2 business days and issues an onchain brief once approved.",
    chain: "Multichain",
  },
  {
    id: "prj_02",
    slug: "lumen-finance",
    name: "Lumen Finance",
    tagline: "Real-world asset vaults with transparent, onchain yield.",
    description:
      "Lumen tokenizes short-duration credit instruments into vaults anyone can access. This campaign supports the launch of the USDL savings vault and its audited yield strategy.",
    category: "DeFi",
    status: "filling-fast",
    platforms: ["X", "Instagram"],
    rewardPool: 28000,
    opportunities: 10,
    ratePerPost: 540,
    deadline: "2026-12-08",
    tags: ["RWA", "yield", "stablecoin"],
    featured: false,
    createdAt: "2026-11-10",
    requirements: [
      "One explainer post covering how RWA-backed yield works",
      "Must link to the audited vault contract",
      "Avoid guaranteed-return language per compliance guidelines",
    ],
    eligibility: [
      "3,000+ followers",
      "Prior finance or macro content preferred",
    ],
    objectives: [
      "Grow USDL vault TVL ahead of year-end",
      "Position Lumen as the transparent alternative to opaque RWA desks",
    ],
    submissionInstructions:
      "Apply with two writing or video samples. Lumen's compliance team reviews language before approval.",
    chain: "Ethereum",
  },
  {
    id: "prj_03",
    slug: "glyph-market",
    name: "Glyph Market",
    tagline: "A curated marketplace for generative art and onchain collectibles.",
    description:
      "Glyph focuses on long-term collector relationships rather than flip culture, pairing every drop with artist interviews and provenance tooling. The campaign covers the Season 4 generative drop.",
    category: "NFTs",
    status: "open",
    platforms: ["X", "Instagram", "TikTok"],
    rewardPool: 31000,
    opportunities: 14,
    ratePerPost: 480,
    deadline: "2026-12-22",
    tags: ["generative-art", "collectibles", "drop"],
    featured: true,
    createdAt: "2026-11-05",
    requirements: [
      "Showcase the minting experience and at least 2 pieces from the collection",
      "Tag the collection contract address",
      "Content must go live within the drop week",
    ],
    eligibility: [
      "Active collector or prior NFT content history",
      "2,500+ followers",
    ],
    objectives: [
      "Sell through the Season 4 generative collection",
      "Grow the Glyph collector Discord",
    ],
    submissionInstructions:
      "Apply with a link to your collection or previous NFT coverage. Approved creators receive an allowlist spot for the drop.",
    chain: "Base",
  },
  {
    id: "prj_04",
    slug: "mythshard",
    name: "Mythshard",
    tagline: "Tactical RPG with player-owned heroes and seasonal story arcs.",
    description:
      "Mythshard blends a free-to-play tactical RPG with ownable hero NFTs that carry progress across seasons. The upcoming campaign introduces Season 2 ahead of open beta.",
    category: "NFTs",
    status: "upcoming",
    platforms: ["YouTube", "TikTok", "Discord"],
    rewardPool: 36000,
    opportunities: 12,
    ratePerPost: 700,
    deadline: "2027-01-12",
    tags: ["gaming", "RPG", "season-2"],
    featured: false,
    createdAt: "2026-11-20",
    requirements: [
      "Gameplay footage of at least one full tactical battle",
      "Cover the hero ownership and progression system",
      "No spoilers for the Season 2 story finale",
    ],
    eligibility: [
      "Gaming-focused channel with 4,000+ subscribers",
      "Must complete the closed beta NDA before publishing",
    ],
    objectives: [
      "Build open beta waitlist ahead of January launch",
      "Showcase hero ownership as a differentiator from traditional RPGs",
    ],
    submissionInstructions:
      "Apply now to receive closed beta access before the campaign opens for submissions.",
    chain: "Arbitrum",
  },
  {
    id: "prj_05",
    slug: "wyrmforge",
    name: "Wyrmforge",
    tagline: "A player-driven crafting economy built for competitive guilds.",
    description:
      "Wyrmforge is a crafting-first MMO where guilds compete to control resource territories. The campaign supports the Territory Wars update and guild recruitment push.",
    category: "Gaming",
    status: "open",
    platforms: ["YouTube", "TikTok"],
    rewardPool: 45000,
    opportunities: 16,
    ratePerPost: 600,
    deadline: "2026-12-15",
    tags: ["mmo", "crafting", "guilds"],
    featured: true,
    createdAt: "2026-11-01",
    requirements: [
      "Minimum 8 minutes of gameplay covering the crafting loop or territory combat",
      "Mention the guild recruitment code",
      "Publish during the Territory Wars event window",
    ],
    eligibility: [
      "Gaming channel with 6,000+ subscribers",
      "Prior MMO or crafting-genre content preferred",
    ],
    objectives: [
      "Grow active guild participation in Territory Wars",
      "Showcase the crafting economy to a broader gaming audience",
    ],
    submissionInstructions:
      "Submit your channel link and preferred publish date. The Wyrmforge team schedules a build key once approved.",
    chain: "Solana",
  },
  {
    id: "prj_06",
    slug: "pixel-legion",
    name: "Pixel Legion",
    tagline: "Retro-style tactics battler with weekly ranked tournaments.",
    description:
      "Pixel Legion pairs nostalgic pixel-art combat with weekly ranked ladders and real prize pools. This campaign supports the Winter Ladder season.",
    category: "Gaming",
    status: "filling-fast",
    platforms: ["TikTok", "X"],
    rewardPool: 19500,
    opportunities: 20,
    ratePerPost: 320,
    deadline: "2026-12-05",
    tags: ["tactics", "ranked", "tournament"],
    featured: false,
    createdAt: "2026-11-12",
    requirements: [
      "Short-form clip of a ranked match or tournament highlight",
      "Include the Winter Ladder hashtag",
    ],
    eligibility: ["Open to all creators", "1,000+ followers"],
    objectives: [
      "Boost Winter Ladder sign-ups",
      "Surface standout plays to attract competitive players",
    ],
    submissionInstructions:
      "Apply and receive a ladder invite code within 24 hours.",
    chain: "Base",
  },
  {
    id: "prj_07",
    slug: "cortex-labs",
    name: "Cortex Labs",
    tagline: "Onchain compute marketplace for AI inference workloads.",
    description:
      "Cortex lets developers rent verified GPU compute for AI inference with onchain settlement and proofs of work completed. The campaign supports developer onboarding ahead of the public API launch.",
    category: "AI",
    status: "open",
    platforms: ["X", "YouTube"],
    rewardPool: 38000,
    opportunities: 9,
    ratePerPost: 820,
    deadline: "2026-12-30",
    tags: ["AI", "compute", "developer-tools"],
    featured: false,
    createdAt: "2026-11-08",
    requirements: [
      "Technical walkthrough of the inference API or a GPU provider onboarding guide",
      "Include a working code sample or repo link",
    ],
    eligibility: [
      "Technical or developer-focused audience",
      "Prior AI or infra content required",
    ],
    objectives: [
      "Onboard developers to the public inference API",
      "Recruit GPU providers to the supply side of the marketplace",
    ],
    submissionInstructions:
      "Apply with a sample of prior technical content. API keys are issued to approved creators.",
    chain: "Ethereum",
  },
  {
    id: "prj_08",
    slug: "synapse-ai",
    name: "Synapse AI",
    tagline: "Autonomous trading agents with transparent onchain strategies.",
    description:
      "Synapse lets users deploy autonomous agents that execute published, auditable trading strategies. The campaign covers the agent marketplace launch.",
    category: "AI",
    status: "upcoming",
    platforms: ["X", "YouTube", "Instagram"],
    rewardPool: 51000,
    opportunities: 11,
    ratePerPost: 900,
    deadline: "2027-01-20",
    tags: ["AI-agents", "trading", "marketplace"],
    featured: true,
    createdAt: "2026-11-22",
    requirements: [
      "Walkthrough of deploying an agent and reading its published strategy",
      "Clear risk disclosure in all content",
    ],
    eligibility: [
      "8,000+ followers",
      "Finance, trading, or AI content history",
    ],
    objectives: [
      "Drive early agent deployments ahead of public launch",
      "Build trust through transparent strategy disclosure",
    ],
    submissionInstructions:
      "Apply now for early marketplace access ahead of the public campaign window.",
    chain: "Arbitrum",
  },
  {
    id: "prj_09",
    slug: "pulsewave",
    name: "Pulsewave",
    tagline: "Perpetuals trading with sub-second settlement and deep liquidity.",
    description:
      "Pulsewave is a perpetuals exchange built for high-frequency strategies, offering sub-second settlement and maker rebates. The campaign supports the fee-tier launch.",
    category: "Trading",
    status: "open",
    platforms: ["X", "TikTok"],
    rewardPool: 33000,
    opportunities: 15,
    ratePerPost: 560,
    deadline: "2026-12-11",
    tags: ["perpetuals", "exchange", "liquidity"],
    featured: false,
    createdAt: "2026-11-14",
    requirements: [
      "Cover the new maker fee tiers and settlement speed",
      "Include referral code for tracked sign-ups",
    ],
    eligibility: ["3,500+ followers", "Trading or markets content history"],
    objectives: [
      "Grow trading volume in the first month post fee-tier launch",
      "Attract high-frequency traders from centralized venues",
    ],
    submissionInstructions:
      "Apply with your trading content portfolio. Referral codes are issued on approval.",
    chain: "Solana",
  },
  {
    id: "prj_10",
    slug: "vaultic",
    name: "Vaultic",
    tagline: "Structured products for risk-managed onchain yield.",
    description:
      "Vaultic packages options-based strategies into single-click structured products. This campaign has concluded as the vault reached its funding cap ahead of schedule.",
    category: "Trading",
    status: "closed",
    platforms: ["X"],
    rewardPool: 21000,
    opportunities: 8,
    ratePerPost: 500,
    deadline: "2026-11-20",
    tags: ["structured-products", "options", "yield"],
    featured: false,
    createdAt: "2026-10-18",
    requirements: [
      "Explainer covering how the structured vault manages downside risk",
    ],
    eligibility: ["4,000+ followers"],
    objectives: ["Fill the Q4 structured vault allocation"],
    submissionInstructions:
      "This campaign is closed. Follow Vaultic for the next vault allocation window.",
    chain: "Ethereum",
  },
  {
    id: "prj_11",
    slug: "ironlayer",
    name: "Ironlayer",
    tagline: "Modular rollup infrastructure for app-specific chains.",
    description:
      "Ironlayer gives teams a toolkit to launch app-specific rollups with shared security and one-click bridging. The campaign supports the testnet-to-mainnet developer push.",
    category: "Infrastructure",
    status: "open",
    platforms: ["X", "YouTube"],
    rewardPool: 29500,
    opportunities: 10,
    ratePerPost: 610,
    deadline: "2026-12-28",
    tags: ["rollups", "infrastructure", "developer-tools"],
    featured: false,
    createdAt: "2026-11-09",
    requirements: [
      "Technical deep dive on deploying a rollup with the Ironlayer CLI",
      "Include setup repo or gist",
    ],
    eligibility: [
      "Developer or infrastructure-focused audience",
      "Prior rollup, L2, or modular blockchain content preferred",
    ],
    objectives: [
      "Grow the number of live app-chains on Ironlayer",
      "Build developer trust ahead of mainnet",
    ],
    submissionInstructions:
      "Apply with a GitHub profile or prior technical content. Testnet credits issued on approval.",
    chain: "Multichain",
  },
  {
    id: "prj_12",
    slug: "driftcast",
    name: "Driftcast",
    tagline: "Decentralized social feed with creator-owned monetization.",
    description:
      "Driftcast is a SocialFi feed where creators own their audience graph and collect fees directly from supporter subscriptions. The campaign supports the creator monetization launch.",
    category: "SocialFi",
    status: "filling-fast",
    platforms: ["Farcaster", "X", "Instagram"],
    rewardPool: 24500,
    opportunities: 22,
    ratePerPost: 390,
    deadline: "2026-12-09",
    tags: ["socialfi", "creator-economy", "monetization"],
    featured: true,
    createdAt: "2026-11-16",
    requirements: [
      "Post a short intro covering how creator subscriptions work on Driftcast",
      "Link your Driftcast profile in bio for campaign duration",
    ],
    eligibility: ["2,000+ followers", "Open to all content categories"],
    objectives: [
      "Grow creator sign-ups ahead of the monetization launch",
      "Demonstrate real subscriber payouts",
    ],
    submissionInstructions:
      "Apply with your social links. Approved creators get an early profile claim.",
    chain: "Base",
  },
];

export function getFeaturedProjects(): Project[] {
  return PROJECTS.filter((project) => project.featured);
}

export function getProjectBySlug(slug: string): Project | undefined {
  return PROJECTS.find((project) => project.slug === slug);
}

export function getRelatedProjects(project: Project, limit = 3): Project[] {
  return PROJECTS.filter(
    (candidate) =>
      candidate.slug !== project.slug && candidate.category === project.category,
  )
    .concat(PROJECTS.filter((candidate) => candidate.slug !== project.slug))
    .filter((value, index, arr) => arr.findIndex((v) => v.slug === value.slug) === index)
    .slice(0, limit);
}

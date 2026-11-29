import type { FaqItem } from "@/types";

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "faq_01",
    category: "Creators",
    question: "How are creators vetted?",
    answer:
      "Every creator profile is reviewed against audience authenticity, engagement consistency, and prior campaign conduct before being listed in the league. We check for abnormal follower growth, engagement pods, and content history relevant to the categories they're ranked in.",
  },
  {
    id: "faq_02",
    category: "Brands",
    question: "Which chains and tokens can I pay with?",
    answer:
      "Campaigns can settle in USDC or native assets across Ethereum, Base, Arbitrum, and Solana. You choose the chain and token when you fund a campaign, and payouts route directly to each creator's connected wallet.",
  },
  {
    id: "faq_03",
    category: "Platform",
    question: "What if I don't like a draft?",
    answer:
      "Every deliverable goes through an approval step before it's published. You can request revisions directly in the campaign workspace, with a visible history of edits and sign-offs so nothing goes live without your approval.",
  },
  {
    id: "faq_04",
    category: "Creators",
    question: "Can creators join without a brand invitation?",
    answer:
      "Yes. Creators can apply through the Start a Campaign form or apply directly to any open project in the marketplace. Applications are reviewed by the project team, typically within two business days.",
  },
  {
    id: "faq_05",
    category: "Brands",
    question: "What platforms are supported for campaigns?",
    answer:
      "Creator League supports X, YouTube, TikTok, Instagram, Farcaster, and Discord. You can require specific platforms per campaign, or leave it open to let creators apply with their strongest channel.",
  },
  {
    id: "faq_06",
    category: "Payments",
    question: "When do creators actually get paid?",
    answer:
      "Payouts release onchain as soon as a deliverable is approved, not on a fixed monthly cycle. You can see every pending and completed payout in the campaign tracking dashboard.",
  },
  {
    id: "faq_07",
    category: "Brands",
    question: "How does brand onboarding work?",
    answer:
      "Submit your campaign goal, budget, and timeline through the Start a Campaign form. Our team turns it into a campaign page within two business days, and you can start shortlisting creators as soon as it's live.",
  },
  {
    id: "faq_08",
    category: "Platform",
    question: "What happens if a campaign requirement isn't met?",
    answer:
      "If a deliverable doesn't meet the campaign's stated requirements, it's sent back for revision before payout. Repeated unresolved issues are reflected in a creator's reliability record, visible to brands reviewing applicants.",
  },
];

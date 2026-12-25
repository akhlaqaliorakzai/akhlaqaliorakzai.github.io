import type { FaqItem } from "@/types";

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "faq_01",
    category: "Creators",
    question: "How are creators vetted?",
    answer:
      "Our team reviews new creator profiles before they're eligible for campaigns — checking the platforms you've connected and the content history you provide. There's no automated follower or engagement-fraud detection today; review is a manual step our team performs.",
  },
  {
    id: "faq_02",
    category: "Brands",
    question: "How are creators paid?",
    answer:
      "Creators add a self-custody wallet address to their profile. Payments are currently recorded and tracked manually by our team — there's no automated multi-chain settlement or in-app payment processing yet.",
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
      "Yes. Creators register directly and don't need an invitation from a brand. Once registered, you can be shortlisted for campaigns our team sets up with brands.",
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
      "After a deliverable is approved, our team records the payment and tracks its status until it's paid. This is a manual, admin-reviewed process today, not an automatic or instant payout.",
  },
  {
    id: "faq_07",
    category: "Brands",
    question: "How does brand onboarding work?",
    answer:
      "Submitting a campaign brief through Start a Campaign starts a conversation with our team — it doesn't create a brand account on its own. Brand Portal access is currently granted by our team through an invitation, after we've discussed your campaign.",
  },
];

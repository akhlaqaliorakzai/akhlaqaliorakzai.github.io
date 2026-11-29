import type { PricingPlan } from "@/types";

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "scout",
    name: "Scout",
    price: 0,
    priceLabel: "$0",
    period: "/month",
    description: "Browse the league and test the waters before your first campaign.",
    features: [
      "Browse the full creator league",
      "Shortlist up to 5 creators",
      "1 active campaign brief",
      "10% platform fee on payouts",
    ],
    cta: "Join free",
    highlighted: false,
  },
  {
    id: "pro",
    name: "Pro",
    price: 499,
    priceLabel: "$499",
    period: "/month",
    description: "For teams running ongoing campaigns across multiple creators.",
    features: [
      "Unlimited campaigns",
      "Unlimited shortlists",
      "Live tracking dashboard",
      "Onchain payouts",
      "5% platform fee on payouts",
    ],
    cta: "Start with Pro",
    highlighted: true,
  },
  {
    id: "agency",
    name: "Agency",
    price: null,
    priceLabel: "Custom",
    period: "",
    description: "For agencies and large brands managing creator programs at scale.",
    features: [
      "Everything in Pro",
      "Team seats and roles",
      "White-label reporting",
      "Dedicated account manager",
      "Custom platform fee",
    ],
    cta: "Talk to us",
    highlighted: false,
  },
];

export interface PricingPlan {
  id: string;
  name: string;
  price: number | null;
  priceLabel: string;
  period: string;
  description: string;
  features: string[];
  cta: string;
  highlighted: boolean;
}

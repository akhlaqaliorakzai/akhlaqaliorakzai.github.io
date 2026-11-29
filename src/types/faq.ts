export type FaqCategory =
  | "Creators"
  | "Brands"
  | "Payments"
  | "Platform";

export interface FaqItem {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
}

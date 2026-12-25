import { ROUTES } from "./routes";
import { HOME_SECTIONS, type HomeSectionId } from "./sections";

export type NavTarget =
  | { type: "home-top" }
  | { type: "route"; path: string }
  | { type: "section"; sectionId: HomeSectionId };

export interface NavItem {
  label: string;
  target: NavTarget;
  emphasize?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Home", target: { type: "home-top" } },
  {
    label: "Creators",
    target: { type: "section", sectionId: HOME_SECTIONS.creators },
  },
  {
    label: "Brands",
    target: { type: "section", sectionId: HOME_SECTIONS.brands },
  },
  {
    label: "How It Works",
    target: { type: "section", sectionId: HOME_SECTIONS.howItWorks },
  },
  { label: "Tracking", target: { type: "route", path: ROUTES.tracking } },
  {
    label: "Pricing",
    target: { type: "section", sectionId: HOME_SECTIONS.pricing },
  },
  { label: "FAQ", target: { type: "section", sectionId: HOME_SECTIONS.faq } },
  {
    label: "Start a Campaign",
    target: { type: "route", path: ROUTES.startCampaign },
    emphasize: true,
  },
];

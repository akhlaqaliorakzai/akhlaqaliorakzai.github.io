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
  { label: "Projects", target: { type: "route", path: ROUTES.projects } },
  { label: "Creators", target: { type: "route", path: ROUTES.creators } },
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

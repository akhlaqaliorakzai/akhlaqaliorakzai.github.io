import {
  Banknote,
  BarChart3,
  Briefcase,
  Building2,
  CircleDollarSign,
  FileCheck2,
  History,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Receipt,
  Share2,
  UserCircle,
  Users,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { APP_ROUTES } from "@/constants/app-routes";
import type { Role } from "@/types";

export interface PortalNavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

/**
 * A labeled section of the sidebar (e.g. "Financial", "Campaigns"). `label:
 * null` renders with no group heading at all — used for "Overview," which
 * always sits pinned above every group, not inside one.
 */
export interface PortalNavGroup {
  label: string | null;
  items: PortalNavItem[];
}

const CREATOR_NAV_GROUPS: PortalNavGroup[] = [
  { label: null, items: [{ label: "Overview", path: APP_ROUTES.creator.root, icon: LayoutDashboard }] },
  {
    label: "Campaigns",
    items: [{ label: "Campaigns", path: APP_ROUTES.creator.campaigns, icon: Briefcase }],
  },
  {
    label: "Earnings",
    items: [
      { label: "Earnings", path: APP_ROUTES.creator.earnings, icon: CircleDollarSign },
      { label: "Referrals", path: APP_ROUTES.creator.referrals, icon: Share2 },
      { label: "Wallet", path: APP_ROUTES.creator.wallet, icon: Wallet },
    ],
  },
  {
    label: "Profile",
    items: [
      { label: "Profile", path: APP_ROUTES.creator.profile, icon: UserCircle },
      { label: "Analytics", path: APP_ROUTES.creator.analytics, icon: BarChart3 },
    ],
  },
];

const BRAND_NAV_GROUPS: PortalNavGroup[] = [
  { label: null, items: [{ label: "Overview", path: APP_ROUTES.brand.root, icon: LayoutDashboard }] },
  {
    label: "Campaigns",
    items: [{ label: "Campaigns", path: APP_ROUTES.brand.campaigns, icon: Briefcase }],
  },
  {
    label: "Billing",
    items: [{ label: "Billing", path: APP_ROUTES.brand.billing, icon: Receipt }],
  },
  {
    label: "Account",
    items: [{ label: "Profile", path: APP_ROUTES.brand.profile, icon: UserCircle }],
  },
];

const ADMIN_NAV_GROUPS: PortalNavGroup[] = [
  { label: null, items: [{ label: "Overview", path: APP_ROUTES.admin.root, icon: LayoutDashboard }] },
  {
    label: "People",
    items: [
      { label: "Creators", path: APP_ROUTES.admin.creators, icon: Users },
      { label: "Brands", path: APP_ROUTES.admin.brands, icon: Building2 },
      { label: "Inquiries", path: APP_ROUTES.admin.inquiries, icon: Inbox },
    ],
  },
  {
    label: "Campaigns",
    items: [
      { label: "Campaigns", path: APP_ROUTES.admin.campaigns, icon: Briefcase },
      { label: "Submissions", path: APP_ROUTES.admin.submissions, icon: FileCheck2 },
      { label: "Social statistics", path: APP_ROUTES.admin.socialMetrics, icon: BarChart3 },
    ],
  },
  {
    label: "Financial Management",
    items: [
      { label: "Referrals", path: APP_ROUTES.admin.referrals, icon: Share2 },
      { label: "Payouts", path: APP_ROUTES.admin.payouts, icon: Banknote },
      { label: "Billing", path: APP_ROUTES.admin.billing, icon: Receipt },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Audit log", path: APP_ROUTES.admin.auditLog, icon: History },
      { label: "Account", path: APP_ROUTES.admin.account, icon: KeyRound },
    ],
  },
];

export const PORTAL_NAV_GROUPS: Record<Role, PortalNavGroup[]> = {
  creator: CREATOR_NAV_GROUPS,
  brand: BRAND_NAV_GROUPS,
  admin: ADMIN_NAV_GROUPS,
};

/** Flattened view of PORTAL_NAV_GROUPS, in the same document order — kept for anything that just needs "every route for this role" (tests, the account menu's "back to your portal" link, etc.) without caring about grouping. */
export const PORTAL_NAV_ITEMS: Record<Role, PortalNavItem[]> = {
  creator: CREATOR_NAV_GROUPS.flatMap((g) => g.items),
  brand: BRAND_NAV_GROUPS.flatMap((g) => g.items),
  admin: ADMIN_NAV_GROUPS.flatMap((g) => g.items),
};

export const PORTAL_ROOT: Record<Role, string> = {
  creator: APP_ROUTES.creator.root,
  brand: APP_ROUTES.brand.root,
  admin: APP_ROUTES.admin.root,
};

/** The route housing this role's own profile/account-settings + password-change UI — used by the shared account menu's shortcut link. */
export const PORTAL_ACCOUNT_ROUTE: Record<Role, string> = {
  creator: APP_ROUTES.creator.profile,
  brand: APP_ROUTES.brand.profile,
  admin: APP_ROUTES.admin.account,
};

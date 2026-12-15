import {
  Banknote,
  BadgeCheck,
  BarChart3,
  Briefcase,
  Building2,
  CircleDollarSign,
  FileCheck2,
  History,
  LayoutDashboard,
  LifeBuoy,
  Share2,
  Trophy,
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

const CREATOR_NAV_ITEMS: PortalNavItem[] = [
  { label: "Overview", path: APP_ROUTES.creator.root, icon: LayoutDashboard },
  { label: "Profile", path: APP_ROUTES.creator.profile, icon: UserCircle },
  { label: "Analytics", path: APP_ROUTES.creator.analytics, icon: BarChart3 },
  { label: "Campaigns", path: APP_ROUTES.creator.campaigns, icon: Briefcase },
  { label: "Earnings", path: APP_ROUTES.creator.earnings, icon: CircleDollarSign },
  { label: "Referrals", path: APP_ROUTES.creator.referrals, icon: Share2 },
  { label: "Wallet", path: APP_ROUTES.creator.wallet, icon: Wallet },
  { label: "Impact Card", path: APP_ROUTES.creator.impactCard, icon: BadgeCheck },
];

const BRAND_NAV_ITEMS: PortalNavItem[] = [
  { label: "Overview", path: APP_ROUTES.brand.root, icon: LayoutDashboard },
  { label: "Profile", path: APP_ROUTES.brand.profile, icon: UserCircle },
  { label: "Campaigns", path: APP_ROUTES.brand.campaigns, icon: Briefcase },
];

const ADMIN_NAV_ITEMS: PortalNavItem[] = [
  { label: "Overview", path: APP_ROUTES.admin.root, icon: LayoutDashboard },
  { label: "Creators", path: APP_ROUTES.admin.creators, icon: Users },
  { label: "Brands", path: APP_ROUTES.admin.brands, icon: Building2 },
  { label: "Campaigns", path: APP_ROUTES.admin.campaigns, icon: Briefcase },
  { label: "Submissions", path: APP_ROUTES.admin.submissions, icon: FileCheck2 },
  { label: "Social statistics", path: APP_ROUTES.admin.socialMetrics, icon: BarChart3 },
  { label: "Referrals", path: APP_ROUTES.admin.referrals, icon: Share2 },
  { label: "Payouts", path: APP_ROUTES.admin.payouts, icon: Banknote },
  { label: "Success stories", path: APP_ROUTES.admin.successStories, icon: Trophy },
  { label: "Support", path: APP_ROUTES.admin.support, icon: LifeBuoy },
  { label: "Audit log", path: APP_ROUTES.admin.auditLog, icon: History },
];

export const PORTAL_NAV_ITEMS: Record<Role, PortalNavItem[]> = {
  creator: CREATOR_NAV_ITEMS,
  brand: BRAND_NAV_ITEMS,
  admin: ADMIN_NAV_ITEMS,
};

export const PORTAL_ROOT: Record<Role, string> = {
  creator: APP_ROUTES.creator.root,
  brand: APP_ROUTES.brand.root,
  admin: APP_ROUTES.admin.root,
};

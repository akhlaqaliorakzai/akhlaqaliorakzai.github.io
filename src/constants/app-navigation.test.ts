import { describe, expect, it } from "vitest";
import { PORTAL_ACCOUNT_ROUTE, PORTAL_NAV_GROUPS, PORTAL_NAV_ITEMS, PORTAL_ROOT } from "@/constants/app-navigation";
import { APP_ROUTES } from "@/constants/app-routes";

describe("PORTAL_NAV_ITEMS (flattened from PORTAL_NAV_GROUPS)", () => {
  it("gives the creator role exactly the 7 documented routes", () => {
    const paths = PORTAL_NAV_ITEMS.creator.map((item) => item.path);
    expect(paths).toEqual([
      APP_ROUTES.creator.root,
      APP_ROUTES.creator.campaigns,
      APP_ROUTES.creator.earnings,
      APP_ROUTES.creator.referrals,
      APP_ROUTES.creator.wallet,
      APP_ROUTES.creator.profile,
      APP_ROUTES.creator.analytics,
    ]);
  });

  it("gives the brand role exactly the 4 documented routes", () => {
    expect(PORTAL_NAV_ITEMS.brand.map((item) => item.path)).toEqual([
      APP_ROUTES.brand.root,
      APP_ROUTES.brand.campaigns,
      APP_ROUTES.brand.billing,
      APP_ROUTES.brand.profile,
    ]);
  });

  it("gives the admin role exactly the 12 documented routes", () => {
    expect(PORTAL_NAV_ITEMS.admin.map((item) => item.path)).toEqual([
      APP_ROUTES.admin.root,
      APP_ROUTES.admin.creators,
      APP_ROUTES.admin.brands,
      APP_ROUTES.admin.inquiries,
      APP_ROUTES.admin.campaigns,
      APP_ROUTES.admin.submissions,
      APP_ROUTES.admin.socialMetrics,
      APP_ROUTES.admin.referrals,
      APP_ROUTES.admin.payouts,
      APP_ROUTES.admin.billing,
      APP_ROUTES.admin.auditLog,
      APP_ROUTES.admin.account,
    ]);
  });

  it("never lets one role's nav item path collide with another role's branch", () => {
    const allPaths = [
      ...PORTAL_NAV_ITEMS.creator.map((i) => i.path),
      ...PORTAL_NAV_ITEMS.brand.map((i) => i.path),
      ...PORTAL_NAV_ITEMS.admin.map((i) => i.path),
    ];
    expect(new Set(allPaths).size).toBe(allPaths.length);
  });
});

describe("PORTAL_NAV_GROUPS", () => {
  it("flattens back to exactly PORTAL_NAV_ITEMS for every role (single source of truth, no drift)", () => {
    for (const role of ["creator", "brand", "admin"] as const) {
      const flattenedPaths = PORTAL_NAV_GROUPS[role].flatMap((g) => g.items).map((i) => i.path);
      expect(flattenedPaths).toEqual(PORTAL_NAV_ITEMS[role].map((i) => i.path));
    }
  });

  it("always starts with an ungrouped Overview item", () => {
    for (const role of ["creator", "brand", "admin"] as const) {
      const firstGroup = PORTAL_NAV_GROUPS[role][0];
      expect(firstGroup.label).toBeNull();
      expect(firstGroup.items).toHaveLength(1);
      expect(firstGroup.items[0].label).toBe("Overview");
      expect(firstGroup.items[0].path).toBe(PORTAL_ROOT[role]);
    }
  });

  it("every non-Overview group has a non-empty label and at least one item", () => {
    for (const role of ["creator", "brand", "admin"] as const) {
      for (const group of PORTAL_NAV_GROUPS[role].slice(1)) {
        expect(group.label).toBeTruthy();
        expect(group.items.length).toBeGreaterThan(0);
      }
    }
  });

  it("admin's larger navigation set is organized into distinct functional groups", () => {
    const labels = PORTAL_NAV_GROUPS.admin.map((g) => g.label);
    expect(labels).toEqual([null, "People", "Campaigns", "Financial Management", "System"]);
  });
});

describe("PORTAL_ROOT", () => {
  it("maps each role to its own overview route", () => {
    expect(PORTAL_ROOT.creator).toBe(APP_ROUTES.creator.root);
    expect(PORTAL_ROOT.brand).toBe(APP_ROUTES.brand.root);
    expect(PORTAL_ROOT.admin).toBe(APP_ROUTES.admin.root);
  });
});

describe("PORTAL_ACCOUNT_ROUTE", () => {
  it("points each role at a route that actually exists in its own nav items", () => {
    for (const role of ["creator", "brand", "admin"] as const) {
      const allPaths = PORTAL_NAV_ITEMS[role].map((i) => i.path);
      expect(allPaths).toContain(PORTAL_ACCOUNT_ROUTE[role]);
    }
  });

  it("creator and brand point at their Profile page; admin points at Account", () => {
    expect(PORTAL_ACCOUNT_ROUTE.creator).toBe(APP_ROUTES.creator.profile);
    expect(PORTAL_ACCOUNT_ROUTE.brand).toBe(APP_ROUTES.brand.profile);
    expect(PORTAL_ACCOUNT_ROUTE.admin).toBe(APP_ROUTES.admin.account);
  });
});

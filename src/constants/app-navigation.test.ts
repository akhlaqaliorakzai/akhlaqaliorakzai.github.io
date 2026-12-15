import { describe, expect, it } from "vitest";
import { PORTAL_NAV_ITEMS, PORTAL_ROOT } from "@/constants/app-navigation";
import { APP_ROUTES } from "@/constants/app-routes";

describe("PORTAL_NAV_ITEMS", () => {
  it("gives the creator role exactly the 8 documented routes", () => {
    const paths = PORTAL_NAV_ITEMS.creator.map((item) => item.path);
    expect(paths).toEqual([
      APP_ROUTES.creator.root,
      APP_ROUTES.creator.profile,
      APP_ROUTES.creator.analytics,
      APP_ROUTES.creator.campaigns,
      APP_ROUTES.creator.earnings,
      APP_ROUTES.creator.referrals,
      APP_ROUTES.creator.wallet,
      APP_ROUTES.creator.impactCard,
    ]);
  });

  it("gives the brand role exactly the 3 documented routes", () => {
    expect(PORTAL_NAV_ITEMS.brand.map((item) => item.path)).toEqual([
      APP_ROUTES.brand.root,
      APP_ROUTES.brand.profile,
      APP_ROUTES.brand.campaigns,
    ]);
  });

  it("gives the admin role exactly the 11 documented routes", () => {
    expect(PORTAL_NAV_ITEMS.admin.map((item) => item.path)).toEqual([
      APP_ROUTES.admin.root,
      APP_ROUTES.admin.creators,
      APP_ROUTES.admin.brands,
      APP_ROUTES.admin.campaigns,
      APP_ROUTES.admin.submissions,
      APP_ROUTES.admin.socialMetrics,
      APP_ROUTES.admin.referrals,
      APP_ROUTES.admin.payouts,
      APP_ROUTES.admin.successStories,
      APP_ROUTES.admin.support,
      APP_ROUTES.admin.auditLog,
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

describe("PORTAL_ROOT", () => {
  it("maps each role to its own overview route", () => {
    expect(PORTAL_ROOT.creator).toBe(APP_ROUTES.creator.root);
    expect(PORTAL_ROOT.brand).toBe(APP_ROUTES.brand.root);
    expect(PORTAL_ROOT.admin).toBe(APP_ROUTES.admin.root);
  });
});

import { describe, expect, it, vi, beforeEach } from "vitest";
import { resolveNotificationRoute } from "./resolve-notification-route";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { Notification, NotificationType } from "@/types/notification";

vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: { getSubmission: vi.fn() },
}));

const mockedCreatorCampaigns = vi.mocked(creatorCampaignsService);

function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: "notif-1",
    userId: "user-1",
    type: "SUBMISSION_CREATED" as NotificationType,
    title: "Title",
    body: null,
    targetType: null,
    targetId: null,
    readAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockedCreatorCampaigns.getSubmission.mockReset();
});

describe("resolveNotificationRoute: Campaign and Invoice (regression — unchanged behavior)", () => {
  it("resolves a Campaign notification to the correct per-role campaign detail route", async () => {
    const n = notification({ targetType: "Campaign", targetId: "camp-1" });
    expect(await resolveNotificationRoute("creator", n)).toBe("/app/creator/campaigns/camp-1");
    expect(await resolveNotificationRoute("brand", n)).toBe("/app/brand/campaigns/camp-1");
    expect(await resolveNotificationRoute("admin", n)).toBe("/app/admin/campaigns/camp-1");
  });

  it("resolves an Invoice notification to the correct per-role billing detail route, and null for a creator (no billing access)", async () => {
    const n = notification({ targetType: "Invoice", targetId: "inv-1" });
    expect(await resolveNotificationRoute("brand", n)).toBe("/app/brand/billing/inv-1");
    expect(await resolveNotificationRoute("admin", n)).toBe("/app/admin/billing/inv-1");
    expect(await resolveNotificationRoute("creator", n)).toBeNull();
  });

  it("returns null when there is no targetId at all", async () => {
    const n = notification({ targetType: "Campaign", targetId: null });
    expect(await resolveNotificationRoute("creator", n)).toBeNull();
  });
});

describe("resolveNotificationRoute: Submission", () => {
  it("creator: resolves via the existing own-submission lookup to that submission's campaign detail page", async () => {
    mockedCreatorCampaigns.getSubmission.mockResolvedValueOnce({
      submission: { campaignId: "camp-42" },
    } as Awaited<ReturnType<typeof creatorCampaignsService.getSubmission>>);
    const n = notification({ targetType: "Submission", targetId: "sub-1", type: "SUBMISSION_FORWARDED_TO_BRAND" });

    const route = await resolveNotificationRoute("creator", n);

    expect(mockedCreatorCampaigns.getSubmission).toHaveBeenCalledWith("sub-1");
    expect(route).toBe("/app/creator/campaigns/camp-42");
  });

  it("creator: returns null (never throws) when the lookup fails — e.g. the submission no longer exists", async () => {
    mockedCreatorCampaigns.getSubmission.mockRejectedValueOnce(new Error("404"));
    const n = notification({ targetType: "Submission", targetId: "sub-missing" });

    await expect(resolveNotificationRoute("creator", n)).resolves.toBeNull();
  });

  it("admin: falls back to the admin Submissions list (no single-submission admin route exists)", async () => {
    const n = notification({ targetType: "Submission", targetId: "sub-1", type: "SUBMISSION_CREATED" });
    expect(await resolveNotificationRoute("admin", n)).toBe("/app/admin/submissions");
    expect(mockedCreatorCampaigns.getSubmission).not.toHaveBeenCalled();
  });

  it("brand: falls back to the Brand Campaigns list (no flat submissions view exists for brand)", async () => {
    const n = notification({ targetType: "Submission", targetId: "sub-1", type: "SUBMISSION_REVIEWED" });
    expect(await resolveNotificationRoute("brand", n)).toBe("/app/brand/campaigns");
  });
});

describe("resolveNotificationRoute: CampaignApplication", () => {
  it("creator: resolves to the Campaigns page's My Applications tab", async () => {
    const n = notification({ targetType: "CampaignApplication", targetId: "app-1", type: "APPLICATION_ACCEPTED" });
    expect(await resolveNotificationRoute("creator", n)).toBe("/app/creator/campaigns?tab=applications");
  });

  it("never resolves for a non-creator role (this type is never sent to anyone else)", async () => {
    const n = notification({ targetType: "CampaignApplication", targetId: "app-1" });
    expect(await resolveNotificationRoute("admin", n)).toBeNull();
    expect(await resolveNotificationRoute("brand", n)).toBeNull();
  });
});

describe("resolveNotificationRoute: Payment (Creator payout record)", () => {
  it("creator: resolves to Earnings — there is no individual payment-detail route", async () => {
    const n = notification({ targetType: "Payment", targetId: "pay-1", type: "PAYMENT_RECORD_CREATED" });
    expect(await resolveNotificationRoute("creator", n)).toBe("/app/creator/earnings");
  });
});

describe("resolveNotificationRoute: SocialMetricSubmission", () => {
  it("creator: an approval resolves to Analytics (where the approved reading actually appears)", async () => {
    const n = notification({ targetType: "SocialMetricSubmission", targetId: "sub-1", type: "SOCIAL_METRICS_APPROVED" });
    expect(await resolveNotificationRoute("creator", n)).toBe("/app/creator/analytics");
  });

  it("creator: a rejection resolves to Profile — a rejected submission never appears on Analytics", async () => {
    const n = notification({ targetType: "SocialMetricSubmission", targetId: "sub-1", type: "SOCIAL_METRICS_REJECTED" });
    expect(await resolveNotificationRoute("creator", n)).toBe("/app/creator/profile");
  });
});

describe("resolveNotificationRoute: unresolvable / legacy types", () => {
  it("returns null for an unrecognized targetType, including legacy 'PaymentSubmission' rows written before this fix", async () => {
    const n = notification({ targetType: "PaymentSubmission", targetId: "sub-1" });
    expect(await resolveNotificationRoute("admin", n)).toBeNull();
    expect(await resolveNotificationRoute("brand", n)).toBeNull();
  });
});

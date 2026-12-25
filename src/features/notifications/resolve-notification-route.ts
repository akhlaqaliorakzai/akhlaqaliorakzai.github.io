import { APP_ROUTES } from "@/constants/app-routes";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { Notification } from "@/types/notification";
import type { Role } from "@/types";

function campaignDetailRoute(role: Role, campaignId: string): string {
  if (role === "admin") return APP_ROUTES.admin.campaignDetail(campaignId);
  if (role === "brand") return APP_ROUTES.brand.campaignDetail(campaignId);
  return APP_ROUTES.creator.campaignDetail(campaignId);
}

/** `targetId` is already the real invoiceId — both roles already have an existing billing-detail route keyed on exactly that id, so this resolves directly with no extra fetch. Creator never receives an Invoice-type notification (no billing access), so there's nothing to resolve for that role. */
function invoiceDetailRoute(role: Role, invoiceId: string): string | null {
  if (role === "admin") return APP_ROUTES.admin.billingInvoiceDetail(invoiceId);
  if (role === "brand") return APP_ROUTES.brand.billingInvoiceDetail(invoiceId);
  return null;
}

/**
 * Resolves a notification's `targetType`/`targetId` to somewhere the
 * *recipient's own role* can actually open — never a route this backend
 * wouldn't also authorize for them. Three tiers, in order of how directly
 * each type can resolve:
 *
 * 1. Direct — the id already IS a route param an existing detail page
 *    accepts for this role (Campaign, Invoice).
 * 2. Resolved via an existing, already-ownership-checked lookup — right
 *    now only a Creator's own submission detail
 *    (`GET /api/creators/campaigns/submissions/:id`), which already
 *    returns the parent campaign id, letting a Submission-type
 *    notification land on the one page that actually shows it (the
 *    campaign detail page's deliverable/submission thread). Neither
 *    Admin nor Brand has an equivalent single-submission lookup today —
 *    inventing one is out of this fix's scope — so they fall through to
 *    tier 3 instead.
 * 3. Fallback to the most relevant existing LIST page, when there's no
 *    single-record route for this role at all: Admin's "every submission
 *    awaiting review" page, Brand's Campaigns list (a Brand has no flat
 *    submissions view — each campaign's own Submissions tab is where
 *    they actually review), the Creator's My Applications tab, Earnings
 *    page, Analytics page, or Profile page, depending on type.
 *
 * Returns `null` only when nothing applies for this role/type combination,
 * or the tier-2 lookup itself fails (e.g. the record was deleted) — the
 * caller still marks the notification read and tells the user so, rather
 * than silently doing nothing.
 */
export async function resolveNotificationRoute(role: Role, notification: Notification): Promise<string | null> {
  const { targetType, targetId, type } = notification;
  if (!targetId) return null;

  switch (targetType) {
    case "Campaign":
      return campaignDetailRoute(role, targetId);

    case "Invoice":
      return invoiceDetailRoute(role, targetId);

    case "Submission":
      if (role === "creator") {
        try {
          const { submission } = await creatorCampaignsService.getSubmission(targetId);
          return campaignDetailRoute(role, submission.campaignId);
        } catch {
          return null;
        }
      }
      // Admin: the one page listing every submission across every
      // campaign awaiting review — the new/resubmitted one this
      // notification is about will be in it.
      if (role === "admin") return APP_ROUTES.admin.submissions;
      // Brand: no flat submissions view exists — Campaigns is the closest
      // existing page; the notification's own body text names the
      // campaign and deliverable so the brand knows what to look for.
      if (role === "brand") return APP_ROUTES.brand.campaigns;
      return null;

    // A Creator's own application history — no single-application detail
    // route exists (or is needed); My Applications already shows every
    // application with its current status.
    case "CampaignApplication":
      return role === "creator" ? APP_ROUTES.creator.campaignsTab("applications") : null;

    // No individual payment-detail route exists for a Creator payout
    // record — Earnings is the one page that lists them.
    case "Payment":
      return role === "creator" ? APP_ROUTES.creator.earnings : null;

    // No individual submission-detail route exists for a social-stats
    // submission either. Approved numbers actually show up on Analytics;
    // a rejected submission never does (Analytics only ever shows the
    // latest *approved* reading) — Profile's per-platform history is the
    // one place that shows a submission regardless of its outcome.
    case "SocialMetricSubmission":
      if (role !== "creator") return null;
      return type === "SOCIAL_METRICS_APPROVED" ? APP_ROUTES.creator.analytics : APP_ROUTES.creator.profile;

    default:
      return null;
  }
}

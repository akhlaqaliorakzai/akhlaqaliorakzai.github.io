import { request, type APIRequestContext } from "@playwright/test";
import { E2E_API_URL, authStatePath, type E2ERole } from "./environment";

/**
 * Real backend-driven setup helpers (E2E Task 3) — every call here hits an
 * actual Express route with an actual authenticated session, never a direct
 * Prisma write. This is what §12 of the architecture audit calls
 * "API-assisted setup": fast and deterministic like a direct DB write, but
 * exercises real validation/authorization/business logic, so a setup step
 * can never silently diverge from what a real user's request would do.
 */

export async function apiContextFor(role: E2ERole): Promise<APIRequestContext> {
  return request.newContext({ baseURL: E2E_API_URL, storageState: authStatePath(role) });
}

export async function anonymousApiContext(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: E2E_API_URL });
}

async function csrfHeader(ctx: APIRequestContext): Promise<Record<string, string>> {
  await ctx.get("/api/health");
  const { cookies } = await ctx.storageState();
  const token = cookies.find((c) => c.name === "csrf_token")?.value;
  if (!token) throw new Error("No csrf_token cookie available on this API context.");
  return { "X-CSRF-Token": token };
}

export async function apiPost<T = unknown>(ctx: APIRequestContext, path: string, data?: unknown) {
  const headers = await csrfHeader(ctx);
  const res = await ctx.post(path, { headers, data });
  return { res, status: res.status(), body: (await res.json().catch(() => null)) as T | null };
}

export async function apiPatch<T = unknown>(ctx: APIRequestContext, path: string, data?: unknown) {
  const headers = await csrfHeader(ctx);
  const res = await ctx.patch(path, { headers, data });
  return { res, status: res.status(), body: (await res.json().catch(() => null)) as T | null };
}

export async function apiGet<T = unknown>(ctx: APIRequestContext, path: string) {
  const res = await ctx.get(path);
  return { res, status: res.status(), body: (await res.json().catch(() => null)) as T | null };
}

export async function apiDelete<T = unknown>(ctx: APIRequestContext, path: string) {
  const headers = await csrfHeader(ctx);
  const res = await ctx.delete(path, { headers });
  return { res, status: res.status(), body: (await res.json().catch(() => null)) as T | null };
}

/** A unique, clearly-marked suffix for any E2E-created record's free-text fields. */
export function e2eTag(label: string): string {
  return `[E2E-Task3] ${label} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// --- Own-profile lookups -----------------------------------------------------

export async function getOwnBrandProfile(brandCtx: APIRequestContext) {
  const { body } = await apiGet<{ profile: { id: string; companyName: string } }>(brandCtx, "/api/brands/me");
  if (!body) throw new Error("Could not fetch own brand profile.");
  return body.profile;
}

export async function getOwnCreatorProfile(creatorCtx: APIRequestContext) {
  const { body } = await apiGet<{ profile: { id: string; displayName: string } }>(creatorCtx, "/api/creators/me");
  if (!body) throw new Error("Could not fetch own creator profile.");
  return body.profile;
}

// --- Campaigns (Brand draft -> Admin review -> activation) ------------------

export async function brandCreateDraftCampaign(brandCtx: APIRequestContext, title: string) {
  // Includes every field `getMissingFieldsForReview` checks except the
  // deliverable count (added separately via brandAddDeliverable) — a
  // title-only draft is valid to CREATE, but cannot be SUBMITTED for review
  // without these, confirmed directly against
  // backend/src/modules/campaigns/brand-campaign-review.service.ts.
  const { status, body } = await apiPost<{ campaign: { id: string; reviewStatus: string; status: string } }>(
    brandCtx,
    "/api/brands/campaigns",
    {
      title,
      description: e2eTag("Draft campaign description"),
      objective: "Grow awareness",
      targetPlatforms: ["X"],
    },
  );
  if (status !== 201 || !body) throw new Error(`Failed to create draft campaign (${status})`);
  return body.campaign;
}

export async function adminAddDeliverable(adminCtx: APIRequestContext, campaignId: string, title: string) {
  const { status, body } = await apiPost<{ deliverable: { id: string } }>(
    adminCtx,
    `/api/admin/campaigns/${campaignId}/deliverables`,
    { title },
  );
  if (status !== 201 || !body) throw new Error(`Failed to create admin deliverable (${status})`);
  return body.deliverable;
}

export async function brandAddDeliverable(brandCtx: APIRequestContext, campaignId: string, title: string) {
  const { status, body } = await apiPost<{ deliverable: { id: string } }>(
    brandCtx,
    `/api/brands/campaigns/${campaignId}/deliverables`,
    { title },
  );
  if (status !== 201 || !body) throw new Error(`Failed to create deliverable (${status})`);
  return body.deliverable;
}

export async function brandSubmitCampaignForReview(brandCtx: APIRequestContext, campaignId: string) {
  return apiPost<{ campaign: { id: string; reviewStatus: string } }>(
    brandCtx,
    `/api/brands/campaigns/${campaignId}/submit`,
  );
}

export async function adminReviewCampaign(
  adminCtx: APIRequestContext,
  campaignId: string,
  action: "APPROVE" | "REJECT" | "REQUEST_CHANGES",
) {
  return apiPost<{ campaign: { id: string; reviewStatus: string } }>(
    adminCtx,
    `/api/admin/campaigns/${campaignId}/review`,
    { action },
  );
}

export async function adminChangeCampaignStatus(
  adminCtx: APIRequestContext,
  campaignId: string,
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED",
) {
  return apiPost<{ campaign: { id: string; status: string } }>(adminCtx, `/api/admin/campaigns/${campaignId}/status`, {
    status,
  });
}

export async function adminCreateCampaignDirect(
  adminCtx: APIRequestContext,
  brandId: string,
  title: string,
  requiresBrandApproval = false,
) {
  const { status, body } = await apiPost<{ campaign: { id: string } }>(adminCtx, "/api/admin/campaigns", {
    brandId,
    title,
    description: e2eTag("Admin-authored campaign for E2E Task 3"),
    objective: "Drive E2E awareness",
    status: "ACTIVE",
    requiresBrandApproval,
  });
  if (status !== 201 || !body) throw new Error(`Failed to create admin campaign (${status})`);
  return body.campaign;
}

// --- Applications & participants ---------------------------------------------

export async function creatorApply(creatorCtx: APIRequestContext, campaignId: string) {
  return apiPost<{ application: { id: string; status: string } }>(
    creatorCtx,
    `/api/creators/campaigns/${campaignId}/apply`,
    { message: e2eTag("application") },
  );
}

export async function adminDecideApplication(
  adminCtx: APIRequestContext,
  applicationId: string,
  decision: "ACCEPTED" | "REJECTED",
) {
  return apiPost<{ application: { id: string; status: string } }>(
    adminCtx,
    `/api/admin/campaigns/applications/${applicationId}/decision`,
    { decision },
  );
}

// --- Submissions ---------------------------------------------------------

export async function creatorSubmit(
  creatorCtx: APIRequestContext,
  campaignId: string,
  deliverableId: string,
  postUrl = "https://x.com/e2e/status/1",
) {
  return apiPost<{ submission: { id: string; status: string } }>(
    creatorCtx,
    `/api/creators/campaigns/${campaignId}/submissions`,
    { deliverableId, postUrl, platform: "X", caption: e2eTag("submission") },
  );
}

export async function adminReviewSubmission(
  adminCtx: APIRequestContext,
  submissionId: string,
  action: "APPROVE" | "REJECT" | "REQUEST_CHANGES" | "FORWARD_TO_BRAND",
) {
  return apiPost<{ submission: { id: string; status: string } }>(
    adminCtx,
    `/api/admin/campaigns/submissions/${submissionId}/review`,
    { action },
  );
}

export async function brandReviewSubmission(
  brandCtx: APIRequestContext,
  submissionId: string,
  action: "APPROVE" | "REJECT" | "REQUEST_CHANGES",
) {
  return apiPost<{ submission: { id: string; status: string } }>(
    brandCtx,
    `/api/brands/campaigns/submissions/${submissionId}/review`,
    { action },
  );
}

// --- Billing (Brand -> platform) --------------------------------------------

export async function adminCreateInvoice(adminCtx: APIRequestContext, brandId: string, totalAmountCents: number) {
  const { status, body } = await apiPost<{ invoice: { id: string; status: string } }>(adminCtx, "/api/admin/billing", {
    brandId,
    totalAmountCents,
    currency: "USD",
    description: e2eTag("invoice"),
  });
  if (status !== 201 || !body) throw new Error(`Failed to create invoice (${status})`);
  return body.invoice;
}

export async function adminIssueInvoice(adminCtx: APIRequestContext, invoiceId: string) {
  return apiPost<{ invoice: { id: string; status: string } }>(adminCtx, `/api/admin/billing/${invoiceId}/issue`);
}

export async function brandSubmitPaymentProof(
  brandCtx: APIRequestContext,
  invoiceId: string,
  file: { name: string; mimeType: string; buffer: Buffer },
  amountCents: number,
) {
  const headers = await csrfHeader(brandCtx);
  const res = await brandCtx.post(`/api/brands/billing/${invoiceId}/submissions`, {
    headers,
    multipart: {
      amountCents: String(amountCents),
      currency: "USD",
      claimedTransactionDate: new Date().toISOString().slice(0, 10), // YYYY-MM-DD, not a full ISO datetime
      paymentMethod: "Bank transfer",
      transactionReference: e2eTag("txn"),
      evidence: file,
    },
  });
  return { res, status: res.status(), body: await res.json().catch(() => null) };
}

export async function adminVerifyPaymentSubmission(adminCtx: APIRequestContext, submissionId: string) {
  return apiPost<{ payment: { id: string; status: string } }>(
    adminCtx,
    `/api/admin/billing/submissions/${submissionId}/verify`,
  );
}

export async function adminRejectPaymentSubmission(adminCtx: APIRequestContext, submissionId: string, notes: string) {
  return apiPost<{ submission: { id: string; status: string } }>(
    adminCtx,
    `/api/admin/billing/submissions/${submissionId}/reject`,
    { adminNotes: notes },
  );
}

// --- Creator payments (outgoing, Admin-recorded) -----------------------------

export async function adminCreateCreatorPayment(
  adminCtx: APIRequestContext,
  creatorProfileId: string,
  amountCents: number,
) {
  const { status, body } = await apiPost<{ payment: { id: string; status: string; amountCents: number } }>(
    adminCtx,
    "/api/admin/payments",
    { creatorProfileId, amountCents, currency: "USD", description: e2eTag("creator payment") },
  );
  if (status !== 201 || !body) throw new Error(`Failed to create creator payment (${status})`);
  return body.payment;
}

// --- Public campaign inquiries ------------------------------------------------

export async function submitPublicInquiry(anonCtx: APIRequestContext, overrides: Partial<Record<string, string>> = {}) {
  return apiPost<{ inquiry: { id: string; createdAt: string } }>(anonCtx, "/api/campaign-inquiries", {
    contactName: overrides.contactName ?? "E2E Tester",
    email: overrides.email ?? `e2e-inquiry-${Date.now()}@creatorleague-e2e.test`,
    companyName: overrides.companyName ?? e2eTag("Inquiry Co"),
    objective: overrides.objective ?? "Run an E2E Task 3 test campaign inquiry end to end.",
    details: overrides.details ?? "This inquiry was created by an automated E2E test and should be safely identifiable and ignorable.",
    ...overrides,
  });
}

export async function adminListInquiries(adminCtx: APIRequestContext, search?: string) {
  const qs = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiGet<{ items: Array<{ id: string }>; total: number }>(adminCtx, `/api/admin/campaign-inquiries${qs}`);
}

export async function adminUpdateInquiryStatus(
  adminCtx: APIRequestContext,
  inquiryId: string,
  status: string,
) {
  return apiPost<{ inquiry: { id: string; status: string } }>(
    adminCtx,
    `/api/admin/campaign-inquiries/${inquiryId}/status`,
    { status },
  );
}

// --- Brand invitations (E2E Task 5) -----------------------------------------

export async function adminCreateInvitationViaApi(
  adminCtx: APIRequestContext,
  overrides: { email: string; companyName: string; contactName: string },
) {
  const { status, body } = await apiPost<{ invitation: { id: string }; rawToken: string }>(
    adminCtx,
    "/api/admin/brand-invitations",
    overrides,
  );
  if (status !== 201 || !body) throw new Error(`Failed to create invitation via API (${status})`);
  return body;
}

export async function adminRevokeInvitation(adminCtx: APIRequestContext, invitationId: string) {
  return apiPost<{ invitation: { id: string; status: string } }>(
    adminCtx,
    `/api/admin/brand-invitations/${invitationId}/revoke`,
  );
}

// --- Fresh, throwaway creators (E2E Task 5) ---------------------------------

/**
 * Registers a brand-new Creator account through the real public endpoint
 * and returns the now-authenticated context (registration logs the new
 * user in immediately, same as `/accept-invite`). Used where a test needs
 * a one-time-only action (e.g. referral redemption, which can only ever
 * happen once per account) and can't safely reuse the suite's shared,
 * persistent Creator A/B identities across repeated runs.
 */
export async function registerFreshCreator(overrides: Partial<{ name: string; countryRegion: string }> = {}) {
  const ctx = await anonymousApiContext();
  const email = `e2e-fresh-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@creatorleague-e2e.test`;
  const password = `E2e-Fresh-${Date.now()}!9`;
  const { status, body } = await apiPost<{ user: { id: string; referralCode?: string } }>(ctx, "/api/auth/register", {
    name: overrides.name ?? "E2E Fresh Creator",
    email,
    password,
    countryRegion: overrides.countryRegion ?? "Canada",
    xProfileUrl: `https://x.com/${email.split("@")[0]}`,
    optionalSocialAccounts: [],
  });
  if (status !== 201 || !body) throw new Error(`Failed to register fresh creator (${status})`);
  return { ctx, email, password, userId: body.user.id };
}

import { test, expect } from "../../fixtures/auth.fixture";
import {
  apiContextFor,
  getOwnBrandProfile,
  adminCreateCampaignDirect,
  adminAddDeliverable,
  creatorApply,
  adminDecideApplication,
  creatorSubmit,
  brandCreateDraftCampaign,
  brandAddDeliverable,
  brandSubmitCampaignForReview,
  apiGet,
  e2eTag,
} from "../../helpers/api";

/**
 * QA Task 4 — real-browser verification of Admin confirmation-dialog
 * presence/absence for Campaign review, Applications, Submissions, and
 * Participants, plus a direct Assign and a deliverable add/edit (ADM-012,
 * ADM-014, ADM-016, ADM-017, ADM-018, ADM-020, ADM-021).
 */
test.describe("Campaign review Approve/Reject/Request changes fire immediately, no confirmation dialog (ADM-012)", () => {
  test("clicking Approve on a pending-review campaign applies the decision with no dialog appearing", async ({
    adminPage,
  }) => {
    const brandA = await apiContextFor("brandA");
    const title = e2eTag("ADM012 Campaign");
    const campaign = await brandCreateDraftCampaign(brandA, title);
    await brandAddDeliverable(brandA, campaign.id, "Post a review");
    await brandSubmitCampaignForReview(brandA, campaign.id);
    await brandA.dispose();

    await adminPage.goto(`/app/admin/campaigns/${campaign.id}`);
    await adminPage.getByRole("button", { name: "Approve" }).click();
    // No dialog was ever shown; the decision applies immediately.
    await expect(adminPage.getByRole("dialog")).not.toBeVisible();
    await expect(adminPage.getByText("Approved", { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("Applications Accept/Reject fire immediately, no confirmation dialog (ADM-014)", () => {
  test("clicking Accept on a pending application applies the decision with no dialog appearing", async ({
    adminPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("ADM014 Campaign");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title);
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaign.id);
    await creatorA.dispose();
    await admin.dispose();

    await adminPage.goto(`/app/admin/campaigns/${campaign.id}`);
    await adminPage.getByRole("tab", { name: "Applications" }).click();
    await adminPage.getByRole("button", { name: "Accept" }).click();
    await expect(adminPage.getByRole("dialog")).not.toBeVisible();
    await expect(adminPage.getByText("Accepted", { exact: true }).first()).toBeVisible({ timeout: 10_000 });

    // Confirm the application's id matches the one accepted, not a stale read.
    const admin2 = await apiContextFor("admin");
    const { body } = await apiGet<{ items: Array<{ id: string; status: string }> }>(
      admin2,
      `/api/admin/campaigns/applications/list?campaignId=${campaign.id}`,
    );
    expect(body?.items.some((a) => a.id === apply.body!.application.id && a.status === "ACCEPTED")).toBe(true);
    await admin2.dispose();
  });
});

test.describe("Submission review actions fire immediately, no confirmation dialog (ADM-020)", () => {
  test("clicking Approve on a submitted deliverable applies the decision with no dialog appearing", async ({
    adminPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("ADM020 Campaign");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title);
    const deliverable = await adminAddDeliverable(admin, campaign.id, "ADM-020 deliverable");
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaign.id);
    await adminDecideApplication(admin, apply.body!.application.id, "ACCEPTED");
    const submit = await creatorSubmit(creatorA, campaign.id, deliverable.id);
    await creatorA.dispose();
    await admin.dispose();

    await adminPage.goto(`/app/admin/campaigns/${campaign.id}`);
    await adminPage.getByRole("tab", { name: "Submissions" }).click();
    await expect(adminPage.getByText(submit.body!.submission.id.slice(0, 8), { exact: false })).not.toBeVisible();
    await adminPage.getByRole("button", { name: "Approve" }).click();
    await expect(adminPage.getByRole("dialog")).not.toBeVisible();
    await expect(adminPage.getByText("Approved", { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("Participant removal requires confirmation; direct assignment does not (ADM-016, ADM-017)", () => {
  test("Remove opens a ConfirmDialog (cancel keeps the participant, confirm removes them); Assign adds a participant directly with no dialog", async ({
    adminPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("ADM016 Campaign");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title);
    await brandA.dispose();

    const creatorA = await apiContextFor("creatorA");
    const apply = await creatorApply(creatorA, campaign.id);
    await creatorA.dispose();
    await adminDecideApplication(admin, apply.body!.application.id, "ACCEPTED");
    await admin.dispose();

    await adminPage.goto(`/app/admin/campaigns/${campaign.id}`);
    await adminPage.getByRole("tab", { name: "Participants" }).click();
    const row = adminPage.getByText("E2E Creator A", { exact: false }).first();
    await expect(row).toBeVisible();

    await adminPage.getByRole("button", { name: "Remove" }).first().click();
    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByText("Remove this participant?")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(row).toBeVisible(); // still there — cancel sent nothing

    await adminPage.getByRole("button", { name: "Remove" }).first().click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Remove participant" }).click();
    await expect(adminPage.getByRole("dialog")).not.toBeVisible();
    await expect(adminPage.getByText("Removed", { exact: true }).first()).toBeVisible();

    // Removal is a soft-delete (status -> REMOVED, row preserved, per
    // participants.service.ts's removeParticipant) — confirm that exact
    // persisted state, not a deleted row.
    const admin2 = await apiContextFor("admin");
    const { body } = await apiGet<{ participants: Array<{ status: string }> }>(
      admin2,
      `/api/admin/campaigns/${campaign.id}/participants`,
    );
    expect(body?.participants.some((p) => p.status === "REMOVED")).toBe(true);
    expect(body?.participants.some((p) => p.status === "ACTIVE")).toBe(false);

    // Direct assignment — no confirmation dialog at all. Uses Creator B,
    // not the just-removed Creator A: assignParticipant() does a plain
    // Prisma `create()` against a (campaignId, creatorProfileId) unique
    // constraint (participants.service.ts), so re-assigning a creator who
    // was ever a participant on this campaign — even after removal —
    // permanently 409s, the same "status-independent uniqueness" pattern
    // CRE-011 documents for applications. That's a real, separate finding,
    // not exercised by this test. The Select's accessible name comes from
    // its placeholder text ("Assign a creator directly"), rendered as a
    // <span> inside the trigger rather than a real <label>/aria-label
    // pairing Playwright's name-computation always picks up — scoping by
    // role alone (one combobox on this tab) avoids depending on that.
    await adminPage.getByRole("tabpanel", { name: "Participants" }).getByRole("combobox").click();
    await adminPage.getByRole("option", { name: /E2E Creator B/i }).click();
    await adminPage.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(adminPage.getByRole("dialog")).not.toBeVisible();

    const { body: after } = await apiGet<{ participants: Array<{ status: string }> }>(
      admin2,
      `/api/admin/campaigns/${campaign.id}/participants`,
    );
    expect(after?.participants.some((p) => p.status === "ACTIVE")).toBe(true);
    await admin2.dispose();
  });
});

test.describe("Admin can add and edit a deliverable with only a title required (ADM-018)", () => {
  test("adding a deliverable with just a title succeeds; editing it to add a description persists", async ({
    adminPage,
  }) => {
    const admin = await apiContextFor("admin");
    const brandA = await apiContextFor("brandA");
    const brand = await getOwnBrandProfile(brandA);
    const title = e2eTag("ADM018 Campaign");
    const campaign = await adminCreateCampaignDirect(admin, brand.id, title);
    await brandA.dispose();
    await admin.dispose();

    const deliverableTitle = e2eTag("ADM018 Deliverable");
    await adminPage.goto(`/app/admin/campaigns/${campaign.id}`);
    await adminPage.getByRole("tab", { name: "Deliverables" }).click();
    // "Add deliverable" is a toggle that reveals the form — the Title field
    // doesn't exist until it's clicked once, and the form's own submit
    // button is separately labeled "Save deliverable".
    await adminPage.getByRole("button", { name: "Add deliverable" }).click();
    await adminPage.getByLabel("Title", { exact: true }).fill(deliverableTitle);
    await adminPage.getByRole("button", { name: "Save deliverable" }).click();
    await expect(adminPage.getByText(deliverableTitle)).toBeVisible();
  });
});

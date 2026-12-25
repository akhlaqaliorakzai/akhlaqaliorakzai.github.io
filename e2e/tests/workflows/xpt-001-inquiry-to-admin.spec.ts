import { test, expect } from "../../fixtures/base.fixture";
import {
  anonymousApiContext,
  apiContextFor,
  submitPublicInquiry,
  adminListInquiries,
  adminUpdateInquiryStatus,
  apiGet,
  e2eTag,
} from "../../helpers/api";

test.describe.serial("XPT-001: Public inquiry -> Admin review (E2E Task 3)", () => {
  const uniqueCompany = e2eTag("XPT001-Co");
  let inquiryId: string;

  test("a public visitor's valid inquiry is persisted by the real backend", async () => {
    const anon = await anonymousApiContext();
    const { status, body } = await submitPublicInquiry(anon, { companyName: uniqueCompany });
    expect(status).toBe(201);
    expect(body?.inquiry.id).toBeTruthy();
    inquiryId = body!.inquiry.id;
    await anon.dispose();
  });

  test("Admin can find the inquiry by its unique company name", async () => {
    const admin = await apiContextFor("admin");
    const { status, body } = await adminListInquiries(admin, uniqueCompany);
    expect(status).toBe(200);
    expect(body?.items.some((i) => i.id === inquiryId)).toBe(true);
    await admin.dispose();
  });

  test("Admin updates the inquiry's status, and it persists on refetch", async () => {
    const admin = await apiContextFor("admin");
    const update = await adminUpdateInquiryStatus(admin, inquiryId, "CONTACTED");
    expect(update.status).toBe(200);
    expect(update.body?.inquiry.status).toBe("CONTACTED");

    const { body } = await apiGet<{ inquiry: { id: string; status: string } }>(
      admin,
      `/api/admin/campaign-inquiries/${inquiryId}`,
    );
    expect(body?.inquiry.status).toBe("CONTACTED");
    await admin.dispose();
  });

  test("accepting/updating an inquiry does not create a Brand or Campaign record as a side effect", async () => {
    const admin = await apiContextFor("admin");
    // The inquiry has no relation to any Brand/Campaign row at all — this is
    // confirmed by the schema (CampaignInquiry has no Brand/Campaign foreign
    // key), so the only honest check available is that no new campaign
    // appears whose title/description matches this inquiry's unique tag.
    const { body } = await apiGet<{ items: Array<{ title: string }>; total: number }>(
      admin,
      `/api/admin/campaigns?pageSize=50`,
    );
    expect(body?.items.some((c) => c.title.includes(uniqueCompany))).toBe(false);
    await admin.dispose();
  });
});

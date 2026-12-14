import { describe, expect, it } from "vitest";
import {
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";

async function loginAsNewAdmin() {
  const admin = await createAdminDirectly();
  return loginViaHttp(admin.email, admin.password);
}

describe("admin campaign CRUD", () => {
  it("creates a campaign as a draft by default", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginAsNewAdmin();

    const res = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        title: "Launch Campaign",
        description: "A description that is long enough.",
        objective: "Grow awareness",
      });

    expect(res.status).toBe(201);
    expect(res.body.campaign.status).toBe("DRAFT");
    expect(res.body.campaign.slug).toContain("launch-campaign");
  });

  it("rejects a campaign with endDate before startDate", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginAsNewAdmin();

    const res = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        title: "Bad Dates",
        description: "A description that is long enough.",
        objective: "Grow awareness",
        startDate: "2026-06-01",
        endDate: "2026-01-01",
      });

    expect(res.status).toBe(400);
  });

  it("rejects an unknown brandId", async () => {
    const { agent, csrfToken } = await loginAsNewAdmin();
    const res = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: "00000000-0000-0000-0000-000000000000",
        title: "No Brand",
        description: "A description that is long enough.",
        objective: "Grow awareness",
      });
    expect(res.status).toBe(400);
  });

  it("edits a campaign's details", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginAsNewAdmin();

    const created = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        title: "Editable",
        description: "A description that is long enough.",
        objective: "Grow awareness",
      });

    const edited = await agent
      .patch(`/api/admin/campaigns/${created.body.campaign.id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ title: "Edited Title" });

    expect(edited.status).toBe(200);
    expect(edited.body.campaign.title).toBe("Edited Title");
  });

  it("lists and searches campaigns", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginAsNewAdmin();

    await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        title: "Findable Unique Title XYZ",
        description: "A description that is long enough.",
        objective: "Grow awareness",
      });

    const res = await agent.get("/api/admin/campaigns").query({ search: "Unique Title XYZ" });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].title).toBe("Findable Unique Title XYZ");
  });
});

describe("admin campaign lifecycle", () => {
  it("allows DRAFT -> ACTIVE", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginAsNewAdmin();
    const created = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, title: "Test Title", description: "desc desc desc", objective: "Grow awareness" });

    const res = await agent
      .post(`/api/admin/campaigns/${created.body.campaign.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "ACTIVE" });

    expect(res.status).toBe(200);
    expect(res.body.campaign.status).toBe("ACTIVE");
  });

  it("rejects DRAFT -> COMPLETED (invalid transition)", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginAsNewAdmin();
    const created = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, title: "Test Title", description: "desc desc desc", objective: "Grow awareness" });

    const res = await agent
      .post(`/api/admin/campaigns/${created.body.campaign.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "COMPLETED" });

    expect(res.status).toBe(409);
  });

  it("rejects any transition out of ARCHIVED", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginAsNewAdmin();
    const created = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({ brandId: brand.brandProfileId, title: "Test Title", description: "desc desc desc", objective: "Grow awareness" });

    await agent
      .post(`/api/admin/campaigns/${created.body.campaign.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "ARCHIVED" });

    const res = await agent
      .post(`/api/admin/campaigns/${created.body.campaign.id}/status`)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "ACTIVE" });

    expect(res.status).toBe(409);
  });

  it("allows ACTIVE -> PAUSED -> ACTIVE -> COMPLETED -> ARCHIVED", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginAsNewAdmin();
    const created = await agent
      .post("/api/admin/campaigns")
      .set("X-CSRF-Token", csrfToken)
      .send({
        brandId: brand.brandProfileId,
        title: "Test Title",
        description: "desc desc desc",
        objective: "Grow awareness",
        status: "ACTIVE",
      });
    const id = created.body.campaign.id;

    for (const status of ["PAUSED", "ACTIVE", "COMPLETED", "ARCHIVED"]) {
      const res = await agent
        .post(`/api/admin/campaigns/${id}/status`)
        .set("X-CSRF-Token", csrfToken)
        .send({ status });
      expect(res.status).toBe(200);
      expect(res.body.campaign.status).toBe(status);
    }
  });
});

describe("admin campaign endpoints require ADMIN", () => {
  it("rejects unauthenticated access", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/admin/campaigns");
    expect(res.status).toBe(401);
  });

  it("rejects a CREATOR session", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/admin/campaigns");
    expect(res.status).toBe(403);
  });

  it("rejects a BRAND session", async () => {
    const brand = await createBrandDirectly();
    const { agent } = await loginViaHttp(brand.email, brand.password);
    const res = await agent.get("/api/admin/campaigns");
    expect(res.status).toBe(403);
  });
});

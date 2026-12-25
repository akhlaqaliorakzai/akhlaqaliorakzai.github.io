import { describe, expect, it } from "vitest";
import { createAdminDirectly, createBrandDirectly, loginViaHttp, makeAgent, registerCreatorViaHttp } from "./helpers.js";

async function adminSession() {
  const admin = await createAdminDirectly();
  return loginViaHttp(admin.email, admin.password);
}

describe("GET /api/admin/brands/search", () => {
  it("rejects unauthenticated access", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/admin/brands/search");
    expect(res.status).toBe(401);
  });

  it("rejects non-admin roles", async () => {
    const { agent: creatorAgent } = await registerCreatorViaHttp();
    const creatorRes = await creatorAgent.get("/api/admin/brands/search");
    expect(creatorRes.status).toBe(403);

    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const brandRes = await brandAgent.get("/api/admin/brands/search");
    expect(brandRes.status).toBe(403);
  });

  it("finds a brand by company name (case-insensitive, partial)", async () => {
    const { agent } = await adminSession();
    const suffix = Math.random().toString(36).slice(2);
    await createBrandDirectly(undefined, `Zelda Search Target ${suffix}`);

    const res = await agent.get("/api/admin/brands/search").query({ search: `zelda search target ${suffix}` });
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    expect(
      res.body.items.some((b: { companyName: string }) => b.companyName === `Zelda Search Target ${suffix}`),
    ).toBe(true);
  });

  it("finds a brand by contact name", async () => {
    const { agent } = await adminSession();
    const suffix = Math.random().toString(36).slice(2);
    await createBrandDirectly(undefined, "Acme Co", `Contact Findme ${suffix}`);

    const res = await agent.get("/api/admin/brands/search").query({ search: `findme ${suffix}` });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].contactName).toBe(`Contact Findme ${suffix}`);
  });

  it("finds a brand by email", async () => {
    const { agent } = await adminSession();
    const email = `findme-brand-${Date.now()}@example.com`;
    await createBrandDirectly(email);

    const res = await agent.get("/api/admin/brands/search").query({ search: email });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].user.email).toBe(email);
  });

  it("paginates results and returns correct total/totalPages metadata", async () => {
    const { agent } = await adminSession();
    const suffix = Math.random().toString(36).slice(2);
    for (let i = 0; i < 3; i++) {
      await createBrandDirectly(undefined, `Page Test ${suffix} ${i}`);
    }

    const res = await agent.get("/api/admin/brands/search").query({ search: `Page Test ${suffix}`, pageSize: 2, page: 1 });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.total).toBe(3);
    expect(res.body.totalPages).toBe(2);
    expect(res.body.page).toBe(1);
    expect(res.body.pageSize).toBe(2);

    const page2 = await agent.get("/api/admin/brands/search").query({ search: `Page Test ${suffix}`, pageSize: 2, page: 2 });
    expect(page2.body.items).toHaveLength(1);
  });

  it("rejects an invalid pageSize (over the max of 50)", async () => {
    const { agent } = await adminSession();
    const res = await agent.get("/api/admin/brands/search").query({ pageSize: 51 });
    expect(res.status).toBe(400);
  });

  it("rejects an invalid page (zero or negative)", async () => {
    const { agent } = await adminSession();
    const res = await agent.get("/api/admin/brands/search").query({ page: 0 });
    expect(res.status).toBe(400);
  });

  it("rejects a search string over 200 characters", async () => {
    const { agent } = await adminSession();
    const res = await agent.get("/api/admin/brands/search").query({ search: "a".repeat(201) });
    expect(res.status).toBe(400);
  });

  it("returns an empty, well-formed result for a search that matches nothing", async () => {
    const { agent } = await adminSession();
    const res = await agent.get("/api/admin/brands/search").query({ search: `no-such-brand-${Date.now()}` });
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.total).toBe(0);
    expect(res.body.totalPages).toBe(1);
  });

  it("defaults to no search filter, returning brands with no query param at all", async () => {
    const { agent } = await adminSession();
    await createBrandDirectly();

    const res = await agent.get("/api/admin/brands/search");
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
  });
});

describe("GET /api/admin/brands (legacy, unpaginated) — unchanged regression guard", () => {
  it("still returns a flat { brands: [...] } shape with no pagination wrapper", async () => {
    const { agent } = await adminSession();
    await createBrandDirectly();

    const res = await agent.get("/api/admin/brands");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.brands)).toBe(true);
    expect(res.body.items).toBeUndefined();
    expect(res.body.total).toBeUndefined();
    expect(res.body.page).toBeUndefined();
  });

  it("still rejects non-admins the same way", async () => {
    const { agent } = await registerCreatorViaHttp();
    const res = await agent.get("/api/admin/brands");
    expect(res.status).toBe(403);
  });

  it("still returns every brand, unfiltered — the picker dropdowns' contract", async () => {
    const { agent } = await adminSession();
    const suffix = Math.random().toString(36).slice(2);
    await createBrandDirectly(undefined, `Unfiltered Picker Brand ${suffix}`);

    const res = await agent.get("/api/admin/brands");
    expect(res.status).toBe(200);
    expect(
      res.body.brands.some((b: { companyName: string }) => b.companyName === `Unfiltered Picker Brand ${suffix}`),
    ).toBe(true);
  });
});

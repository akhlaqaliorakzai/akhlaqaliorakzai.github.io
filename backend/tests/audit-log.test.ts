import { describe, expect, it } from "vitest";
import {
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";

describe("GET /api/admin/audit-log", () => {
  it("rejects unauthenticated access", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/admin/audit-log");
    expect(res.status).toBe(401);
  });

  it("rejects non-admin roles", async () => {
    const { agent: creatorAgent } = await registerCreatorViaHttp();
    expect((await creatorAgent.get("/api/admin/audit-log")).status).toBe(403);

    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    expect((await brandAgent.get("/api/admin/audit-log")).status).toBe(403);
  });

  it("surfaces an already-written entry (e.g. USER_REGISTERED from a creator signing up)", async () => {
    const { email } = await registerCreatorViaHttp();
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.get("/api/admin/audit-log").query({ action: "USER_REGISTERED", pageSize: 100 });
    expect(res.status).toBe(200);
    expect(
      res.body.items.some((entry: { actor: { email?: string } | null }) => entry.actor?.email === email),
    ).toBe(true);
  });

  it("filters by action", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", csrfToken)
      .send({ email: "audit-filter-target@example.com", companyName: "Acme", contactName: "AA" });

    const res = await agent.get("/api/admin/audit-log").query({ action: "BRAND_INVITATION_CREATED", pageSize: 100 });
    expect(res.status).toBe(200);
    for (const entry of res.body.items) {
      expect(entry.action).toBe("BRAND_INVITATION_CREATED");
    }
    expect(
      res.body.items.some(
        (entry: { metadata: { email?: string } }) => entry.metadata?.email === "audit-filter-target@example.com",
      ),
    ).toBe(true);
  });

  it("paginates results", async () => {
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);

    const res = await agent.get("/api/admin/audit-log").query({ page: 1, pageSize: 2 });
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeLessThanOrEqual(2);
    expect(res.body.pageSize).toBe(2);
    expect(res.body.page).toBe(1);
    expect(typeof res.body.total).toBe("number");
    expect(typeof res.body.totalPages).toBe("number");
  });

  it("includes the actor's email/role, never a password hash or other credential", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    await agent
      .post("/api/admin/brand-invitations")
      .set("X-CSRF-Token", csrfToken)
      .send({ email: "actor-shape@example.com", companyName: "Acme", contactName: "AA" });

    const res = await agent.get("/api/admin/audit-log").query({ action: "BRAND_INVITATION_CREATED", pageSize: 100 });
    const entry = res.body.items.find(
      (e: { metadata: { email?: string } }) => e.metadata?.email === "actor-shape@example.com",
    );
    expect(entry.actor.email).toBe(admin.email);
    expect(entry.actor).not.toHaveProperty("passwordHash");
  });

  it("rejects an unrecognized action filter value", async () => {
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const res = await agent.get("/api/admin/audit-log").query({ action: "NOT_A_REAL_ACTION" });
    expect(res.status).toBe(400);
  });

  it("is read-only: there is no route to create, edit, or delete an audit log entry directly", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/admin/audit-log")
      .set("X-CSRF-Token", csrfToken)
      .send({ action: "USER_REGISTERED" });
    expect(res.status).toBe(404);
  });
});

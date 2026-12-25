import { describe, expect, it } from "vitest";
import {
  createAdminDirectly,
  createBrandDirectly,
  getCreatorProfileId,
  loginViaHttp,
  registerCreatorViaHttp,
} from "./helpers.js";

describe("creator wallets: ownership & validation", () => {
  it("lets a creator add a wallet", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ address: "0x1234567890abcdef1234567890abcdef12345678", network: "BEP20", label: "Main" });

    expect(res.status).toBe(201);
    expect(res.body.wallet.verificationStatus).toBe("UNVERIFIED");
    expect(res.body.wallet.isPrimary).toBe(false);
  });

  it("rejects a wallet address that's too short", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ address: "0x1", network: "BEP20" });
    expect(res.status).toBe(400);
  });

  it("rejects adding the exact same address+network twice", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const payload = { address: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", network: "BEP20" };
    const first = await agent.post("/api/creators/me/wallets").set("X-CSRF-Token", csrfToken).send(payload);
    expect(first.status).toBe(201);
    const second = await agent.post("/api/creators/me/wallets").set("X-CSRF-Token", csrfToken).send(payload);
    expect(second.status).toBe(409);
  });

  it("allows the same address on a different network (compound uniqueness)", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const address = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const first = await agent.post("/api/creators/me/wallets").set("X-CSRF-Token", csrfToken).send({ address, network: "BEP20" });
    expect(first.status).toBe(201);
    const second = await agent.post("/api/creators/me/wallets").set("X-CSRF-Token", csrfToken).send({ address, network: "ERC20" });
    expect(second.status).toBe(201);
  });

  it("only ever allows one wallet to be primary at a time", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const first = await agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ address: "0xcccccccccccccccccccccccccccccccccccccccc", network: "BEP20", isPrimary: true });
    const second = await agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ address: "0xdddddddddddddddddddddddddddddddddddddddd", network: "BEP20", isPrimary: true });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const list = await agent.get("/api/creators/me/wallets");
    const primaries = list.body.wallets.filter((w: { isPrimary: boolean }) => w.isPrimary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0].id).toBe(second.body.wallet.id);
  });

  it("lets a creator update a wallet's label and primary flag, but never its address", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const created = await agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ address: "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", network: "BEP20" });

    const updated = await agent
      .patch(`/api/creators/me/wallets/${created.body.wallet.id}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ label: "Renamed", isPrimary: true });

    expect(updated.status).toBe(200);
    expect(updated.body.wallet.label).toBe("Renamed");
    expect(updated.body.wallet.isPrimary).toBe(true);
    expect(updated.body.wallet.address).toBe("0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee");
  });

  it("lets a creator remove their own wallet", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const created = await agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ address: "0xffffffffffffffffffffffffffffffffffffffff", network: "BEP20" });

    const removed = await agent.delete(`/api/creators/me/wallets/${created.body.wallet.id}`).set("X-CSRF-Token", csrfToken);
    expect(removed.status).toBe(200);

    const list = await agent.get("/api/creators/me/wallets");
    expect(list.body.wallets).toHaveLength(0);
  });

  it("never lets a creator view, edit, or delete another creator's wallet", async () => {
    const creatorA = await registerCreatorViaHttp();
    const created = await creatorA.agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", creatorA.csrfToken)
      .send({ address: "0x9999999999999999999999999999999999999999", network: "BEP20" });

    const creatorB = await registerCreatorViaHttp();

    const listB = await creatorB.agent.get("/api/creators/me/wallets");
    expect(listB.body.wallets).toHaveLength(0);

    const updateAttempt = await creatorB.agent
      .patch(`/api/creators/me/wallets/${created.body.wallet.id}`)
      .set("X-CSRF-Token", creatorB.csrfToken)
      .send({ label: "Hijacked" });
    expect(updateAttempt.status).toBe(404);

    const deleteAttempt = await creatorB.agent
      .delete(`/api/creators/me/wallets/${created.body.wallet.id}`)
      .set("X-CSRF-Token", creatorB.csrfToken);
    expect(deleteAttempt.status).toBe(404);

    // Confirm it's still there from creator A's point of view.
    const listA = await creatorA.agent.get("/api/creators/me/wallets");
    expect(listA.body.wallets).toHaveLength(1);
  });
});

describe("admin wallet visibility (read-only)", () => {
  it("lets an admin list wallets across all creators", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ address: "0x1111111111111111111111111111111111111a", network: "BEP20" });

    const admin = await createAdminDirectly();
    const { agent: adminAgent } = await loginViaHttp(admin.email, admin.password);
    const res = await adminAgent.get("/api/admin/wallets");

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    expect(res.body.items[0].creatorProfile.displayName).toBeDefined();
  });

  it("rejects a Creator or Brand trying to list all wallets (admin-only)", async () => {
    const creator = await registerCreatorViaHttp();
    const creatorAttempt = await creator.agent.get("/api/admin/wallets");
    expect(creatorAttempt.status).toBe(403);

    const brand = await createBrandDirectly();
    const { agent: brandAgent } = await loginViaHttp(brand.email, brand.password);
    const brandAttempt = await brandAgent.get("/api/admin/wallets");
    expect(brandAttempt.status).toBe(403);
  });

  it("has no route for an admin to create, edit, or delete a creator's wallet", async () => {
    const admin = await createAdminDirectly();
    const { agent, csrfToken } = await loginViaHttp(admin.email, admin.password);
    const res = await agent
      .post("/api/admin/wallets")
      .set("X-CSRF-Token", csrfToken)
      .send({ creatorProfileId: "irrelevant", address: "0x0", network: "BEP20" });
    expect(res.status).toBe(404);
  });

  it("filters wallets by creatorProfileId, returning only that creator's wallets (regression — Admin Creator Detail financial navigation)", async () => {
    const creatorA = await registerCreatorViaHttp();
    await creatorA.agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", creatorA.csrfToken)
      .send({ address: "0x2222222222222222222222222222222222222a", network: "BEP20" });

    const creatorB = await registerCreatorViaHttp();
    await creatorB.agent
      .post("/api/creators/me/wallets")
      .set("X-CSRF-Token", creatorB.csrfToken)
      .send({ address: "0x3333333333333333333333333333333333333b", network: "BEP20" });

    const creatorAProfileId = await getCreatorProfileId(creatorA.email);

    const admin = await createAdminDirectly();
    const { agent: adminAgent } = await loginViaHttp(admin.email, admin.password);
    const res = await adminAgent.get(`/api/admin/wallets?creatorProfileId=${creatorAProfileId}`);

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    for (const item of res.body.items) {
      expect(item.creatorProfile.id).toBe(creatorAProfileId);
    }
    expect(
      res.body.items.some(
        (item: { address: string }) => item.address === "0x3333333333333333333333333333333333333b",
      ),
    ).toBe(false);
  });
});

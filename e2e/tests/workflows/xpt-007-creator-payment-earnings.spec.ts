import { test, expect } from "../../fixtures/base.fixture";
import { apiContextFor, getOwnCreatorProfile, adminCreateCreatorPayment, apiGet, apiPost } from "../../helpers/api";

test.describe.serial("XPT-007: Admin creator payment -> Creator earnings visibility (E2E Task 3)", () => {
  let creatorAProfileId: string;
  let paymentId: string;
  const amountCents = 25_000;

  test.beforeAll(async () => {
    const creatorA = await apiContextFor("creatorA");
    creatorAProfileId = (await getOwnCreatorProfile(creatorA)).id;
    await creatorA.dispose();
  });

  test("Admin records a creator payment — no external transfer is initiated, only a database record", async () => {
    const admin = await apiContextFor("admin");
    const payment = await adminCreateCreatorPayment(admin, creatorAProfileId, amountCents);
    paymentId = payment.id;
    expect(payment.amountCents).toBe(amountCents);
    expect(payment.status).toBe("PENDING"); // admin-recorded, not a completed transfer
    await admin.dispose();
  });

  test("Creator A sees the exact payment under their own earnings", async () => {
    const creatorA = await apiContextFor("creatorA");
    const { body } = await apiGet<{ payments: Array<{ id: string; amountCents: number; status: string }> }>(
      creatorA,
      "/api/creators/me/payments",
    );
    const found = body?.payments.find((p) => p.id === paymentId);
    expect(found?.amountCents).toBe(amountCents);
    await creatorA.dispose();
  });

  test("Creator B cannot see Creator A's payment record", async () => {
    const creatorB = await apiContextFor("creatorB");
    const { body } = await apiGet<{ payments: Array<{ id: string }> }>(creatorB, "/api/creators/me/payments");
    expect(body?.payments.some((p) => p.id === paymentId)).toBe(false);
    await creatorB.dispose();
  });

  test("Admin can transition the payment's status, reflecting record-keeping only — never a real transfer claim", async () => {
    const admin = await apiContextFor("admin");
    const { status, body } = await apiPost<{ payment: { status: string } }>(
      admin,
      `/api/admin/payments/${paymentId}/status`,
      { status: "PROCESSING" },
    );
    expect(status).toBe(200);
    expect(body?.payment.status).toBe("PROCESSING");
    await admin.dispose();
  });
});

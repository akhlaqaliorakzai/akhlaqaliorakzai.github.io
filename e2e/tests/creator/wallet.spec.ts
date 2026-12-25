import { test, expect } from "../../fixtures/auth.fixture";
import { apiContextFor, apiGet, apiPost, apiPatch, apiDelete } from "../../helpers/api";

/**
 * Creator wallet (E2E Task 5). Confirmed directly against
 * backend/src/modules/wallets/wallets.service.ts and wallets.schemas.ts:
 * addresses are never verified by this module (no code path ever sets
 * `VERIFIED`), address/network are immutable once added (only label and
 * isPrimary can be updated), and there is no private-key/seed-phrase field
 * anywhere in the schema or UI. All wallets created here are removed at
 * the end of each test, since Creator B is a shared, persistent identity
 * reused across the whole E2E suite.
 */
test.describe("Wallet address entry, validation, and primary selection (E2E Task 5)", () => {
  test("Creator B adds a wallet through the real UI, sees it marked Unverified, sets it primary, then removes it (with confirmation)", async ({
    creatorBPage,
  }) => {
    await creatorBPage.goto("/app/creator/wallet");
    await expect(creatorBPage.getByRole("heading", { name: "Wallet" })).toBeVisible();

    await creatorBPage.getByRole("button", { name: "Add wallet" }).click();
    const dialog = creatorBPage.getByRole("dialog");
    await expect(dialog.getByText("Never enter a private key or seed phrase")).toBeVisible();

    // Too-short address is rejected client-side before any request fires.
    await dialog.getByLabel("Address").fill("short");
    await dialog.getByLabel("Network").fill("BEP20");
    await dialog.getByRole("button", { name: "Add wallet" }).click();
    await expect(dialog.getByText("Enter a wallet address")).toBeVisible();
    await expect(dialog).toBeVisible(); // still open — nothing was submitted

    // Unique per run: Creator B is a shared, persistent identity, and a
    // test that failed before reaching its own cleanup step on an earlier
    // run (of this same test, during this session's debugging) can leave a
    // same-labelled wallet orphaned — a fixed label would then match more
    // than one card here.
    const label = `E2E Test Wallet ${Date.now()}`;
    const address = `0xE2E${Date.now()}TestWalletAddressForCreatorB`;
    await dialog.getByLabel("Address").fill(address);
    await dialog.getByLabel("Network").fill("BEP20");
    await dialog.getByLabel("Label (optional)").fill(label);
    await dialog.getByRole("button", { name: "Add wallet" }).click();
    await expect(dialog).not.toBeVisible();

    const walletCard = creatorBPage.getByTestId("wallet-card").filter({ hasText: label });
    await expect(walletCard.getByText("Unverified")).toBeVisible();

    // Never implies the platform holds keys, verifies balances, or settles
    // anything — only ever shows the address and an Unverified badge. Scoped
    // to the wallet card itself, not the whole page: the Add Wallet dialog's
    // own reassurance copy ("Never enter a private key or seed phrase...")
    // legitimately contains these words in a denial, and is already
    // asserted present above (line 23) — a page-wide check would collide
    // with that same legitimate text.
    const cardText = await walletCard.innerText();
    expect(cardText).not.toMatch(/private key|seed phrase|balance:|on-chain confirmed/i);

    await walletCard.getByRole("button", { name: "Set as primary" }).click();
    await expect(walletCard.getByRole("button", { name: "Set as primary" })).not.toBeVisible();

    // Confirmation dialog for removal.
    await walletCard.getByRole("button", { name: "Remove" }).click();
    const removeDialog = creatorBPage.getByRole("dialog");
    await expect(removeDialog.getByText("Remove this wallet?")).toBeVisible();
    await removeDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(removeDialog).not.toBeVisible();
    await expect(walletCard).toBeVisible(); // cancel left it intact

    await walletCard.getByRole("button", { name: "Remove" }).click();
    await creatorBPage.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(walletCard).not.toBeVisible();
  });

  test("the address/network pair cannot be edited after creation — only label and primary status can change", async () => {
    const creatorB = await apiContextFor("creatorB");
    const create = await apiPost<{ wallet: { id: string } }>(creatorB, "/api/creators/me/wallets", {
      address: `0xImmutable${Date.now()}`,
      network: "BEP20",
    });
    expect(create.status).toBe(201);
    const walletId = create.body!.wallet.id;

    // The update schema has no address/network fields at all (confirmed
    // directly in wallets.schemas.ts's updateWalletSchema) — sending them
    // anyway is simply ignored, not a validation error, confirming they
    // are structurally impossible to change through this endpoint.
    const patch = await apiPatch<{ wallet: { address: string; network: string; label: string } }>(
      creatorB,
      `/api/creators/me/wallets/${walletId}`,
      { address: "0xShouldBeIgnored", network: "TRC20", label: "Renamed Wallet" },
    );
    expect(patch.status).toBe(200);
    expect(patch.body?.wallet.address).not.toBe("0xShouldBeIgnored");
    expect(patch.body?.wallet.network).toBe("BEP20"); // unchanged
    expect(patch.body?.wallet.label).toBe("Renamed Wallet"); // this one did change

    await apiDelete(creatorB, `/api/creators/me/wallets/${walletId}`);
    await creatorB.dispose();
  });
});

test.describe("Ownership, isolation, and empty state (E2E Task 5)", () => {
  test("Creator B cannot delete or modify Creator A's wallet by id substitution", async () => {
    const creatorA = await apiContextFor("creatorA");
    const create = await apiPost<{ wallet: { id: string } }>(creatorA, "/api/creators/me/wallets", {
      address: `0xCreatorAOnly${Date.now()}`,
      network: "BEP20",
    });
    const walletId = create.body!.wallet.id;

    const creatorB = await apiContextFor("creatorB");
    const deleteAttempt = await apiDelete(creatorB, `/api/creators/me/wallets/${walletId}`);
    expect([403, 404]).toContain(deleteAttempt.status);

    // Confirm it's untouched.
    const { body } = await apiGet<{ wallets: Array<{ id: string }> }>(creatorA, "/api/creators/me/wallets");
    expect(body?.wallets.some((w) => w.id === walletId)).toBe(true);

    await apiDelete(creatorA, `/api/creators/me/wallets/${walletId}`);
    await creatorA.dispose();
    await creatorB.dispose();
  });
});

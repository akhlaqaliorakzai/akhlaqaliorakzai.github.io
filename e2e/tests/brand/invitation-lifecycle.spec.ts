import { test, expect } from "../../fixtures/auth.fixture";
import {
  apiContextFor,
  anonymousApiContext,
  adminCreateInvitationViaApi,
  adminRevokeInvitation,
  registerFreshCreator,
  apiGet,
  apiPost,
  e2eTag,
} from "../../helpers/api";
import { createTestInvitation } from "../../helpers/invitations";
import { E2E_API_URL } from "../../helpers/environment";

/**
 * Brand invitation lifecycle (E2E Task 5). Uses the real 7-day TTL and real
 * revoke/accept semantics throughout — the only test-only seam is
 * `createTestInvitation({ expired: true })`, which creates a real
 * invitation through the actual service function and then backdates its
 * `expiresAt` directly in the dedicated E2E database (see
 * backend/e2e-setup/create-test-invitation.ts for why this is the smallest
 * safe way to test a real multi-day expiry deterministically).
 */
function uniqueRecipient(label: string) {
  return {
    email: `e2e-invite-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@creatorleague-e2e.test`,
    companyName: e2eTag(`Invite Co ${label}`),
    contactName: `E2E Contact ${label}`,
  };
}

test.describe("Brand invitation lifecycle (E2E Task 5)", () => {
  test("Admin creates an invitation, and the real UI accepts it end to end, landing the new Brand in its portal", async ({ page }) => {
    const admin = await apiContextFor("admin");
    const recipient = uniqueRecipient("valid");
    const { rawToken, invitation } = await adminCreateInvitationViaApi(admin, recipient);
    await admin.dispose();

    // The intended recipient opens the invitation — real browser navigation.
    await page.goto(`/accept-invite/${rawToken}`);
    await expect(page.getByRole("heading", { name: "Activate your brand account" })).toBeVisible();
    await expect(page.getByText(recipient.companyName)).toBeVisible();

    const password = `E2e-Invite-${Date.now()}!9`;
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Activate account" }).click();

    await expect(page).toHaveURL(/\/app\/brand$/);

    // Durable: log out, then log back in with the chosen password — not
    // just relying on the session the acceptance flow itself created.
    await page.goto("/login");
    await page.getByLabel("Email").fill(recipient.email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/app\/brand/);

    const admin2 = await apiContextFor("admin");
    const { body } = await apiGet<{ invitations: Array<{ id: string; status: string }> }>(admin2, "/api/admin/brand-invitations");
    expect(body?.invitations.find((i) => i.id === invitation.id)?.status).toBe("ACCEPTED");
    await admin2.dispose();
  });

  test("an expired invitation cannot be accepted, and shows the same generic error as any other invalid link", async ({ page }) => {
    const admin = await apiContextFor("admin");
    const recipient = uniqueRecipient("expired");
    const { rawToken } = await createTestInvitation(admin, { ...recipient, expired: true });
    await admin.dispose();

    await page.goto(`/accept-invite/${rawToken}`);
    await expect(page.getByRole("heading", { name: "This invitation link is invalid or has expired" })).toBeVisible();
    // No password form should even render for an invalid preview.
    await expect(page.getByLabel("Password", { exact: true })).not.toBeVisible();
  });

  test("a revoked invitation cannot be accepted", async ({ page }) => {
    const admin = await apiContextFor("admin");
    const recipient = uniqueRecipient("revoked");
    const { rawToken, invitation } = await adminCreateInvitationViaApi(admin, recipient);
    const revoke = await adminRevokeInvitation(admin, invitation.id);
    expect(revoke.status).toBe(200);
    await admin.dispose();

    await page.goto(`/accept-invite/${rawToken}`);
    await expect(page.getByRole("heading", { name: "This invitation link is invalid or has expired" })).toBeVisible();
  });

  test("a previously accepted invitation cannot be reused, and repeated acceptance attempts never create a duplicate account", async ({ page }) => {
    const admin = await apiContextFor("admin");
    const recipient = uniqueRecipient("reuse");
    const { rawToken } = await adminCreateInvitationViaApi(admin, recipient);
    await admin.dispose();

    const password = `E2e-Reuse-${Date.now()}!9`;
    await page.goto(`/accept-invite/${rawToken}`);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Activate account" }).click();
    await expect(page).toHaveURL(/\/app\/brand$/);

    // Revisit the exact same link again (simulating the brand rep clicking
    // an old email/bookmark a second time, or a second person reusing it).
    await page.goto(`/accept-invite/${rawToken}`);
    await expect(page.getByRole("heading", { name: "This invitation link is invalid or has expired" })).toBeVisible();

    // Confirm no duplicate account exists for this email.
    const admin2 = await apiContextFor("admin");
    const { body } = await apiGet<{ items: Array<{ user: { email: string } }> }>(
      admin2,
      `/api/admin/brands/search?search=${encodeURIComponent(recipient.email)}&pageSize=50`,
    );
    const matches = body?.items.filter((b) => b.user.email === recipient.email) ?? [];
    expect(matches.length).toBe(1);
    await admin2.dispose();
  });

  test("an invalid/tampered token is rejected with the same generic message, leaking nothing about why", async ({ page }) => {
    await page.goto("/accept-invite/this-token-was-never-issued-by-anyone");
    await expect(page.getByRole("heading", { name: "This invitation link is invalid or has expired" })).toBeVisible();
    // No stack trace, SQL error, or internal detail anywhere on the page.
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toMatch(/prisma|sql|stack|error:/i);
  });

  test("an already-authenticated Creator session can still accept an unrelated Brand invitation — it creates only that invitation's Brand account, and the acting Creator's own account is untouched", async ({ browser }) => {
    // Deliberately a FRESH, throwaway creator here, never the suite's
    // shared Creator A/B identities — the real /accept-invite/:token flow
    // calls regenerateSession() on success, which destroys whatever
    // session cookie the request carried in. Doing this with Creator A's
    // shared storageState would invalidate that session's row in the
    // database for the rest of the entire suite run, since every other
    // test file's creatorAPage/getOwnCreatorProfile(creatorA) fixture
    // reuses that exact same pre-captured session (this was caught and
    // fixed after a first run of this test broke ~20 unrelated tests
    // elsewhere in the suite — see the Task 5 report for the full story).
    const admin = await apiContextFor("admin");
    const recipient = uniqueRecipient("unrelated");
    const { rawToken } = await adminCreateInvitationViaApi(admin, recipient);
    await admin.dispose();

    const actingCreator = await registerFreshCreator({ name: "E2E Unrelated Acting Creator" });
    const actingCreatorState = await actingCreator.ctx.storageState();
    const context = await browser.newContext({ storageState: actingCreatorState });
    const page = await context.newPage();

    const password = `E2e-Unrelated-${Date.now()}!9`;
    await page.goto(`/accept-invite/${rawToken}`);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Activate account" }).click();
    await expect(page).toHaveURL(/\/app\/brand$/);

    // The resulting session is the new Brand account, not the acting
    // creator's. Uses the backend's own origin explicitly — a relative path
    // here would resolve against the current page's origin (the frontend
    // dev server at E2E_BASE_URL), which has no /api route and serves the
    // SPA's index.html for any unmatched path, so the response wouldn't
    // even be JSON.
    const meRes = await page.request.get(`${E2E_API_URL}/api/auth/me`);
    const me = await meRes.json();
    expect(me.user.email).toBe(recipient.email);
    expect(me.user.role).toBe("BRAND"); // raw backend enum value, not the frontend-normalized lowercase role

    // The acting creator's own account is unaffected (separate row,
    // untouched) — verified via a brand-new login, not `actingCreator.ctx`:
    // that context's cookie was captured via storageState into the browser
    // context above, and the accept-invite flow's regenerateSession() call
    // destroys the underlying session-store row both copies pointed to, so
    // `actingCreator.ctx`'s own cookie is now stale too (same lesson as the
    // comment at the top of this test, just via the duplicated-cookie path
    // instead of a shared fixture).
    const admin2 = await apiContextFor("admin");
    const freshLogin = await anonymousApiContext();
    const loginRes = await apiPost(freshLogin, "/api/auth/login", {
      email: actingCreator.email,
      password: actingCreator.password,
    });
    expect(loginRes.status).toBe(200);
    const { body } = await apiGet<{ profile: { id: string } }>(freshLogin, "/api/creators/me");
    expect(body?.profile.id).toBeTruthy();
    await freshLogin.dispose();
    await actingCreator.ctx.dispose();
    await admin2.dispose();
    await context.close();
  });
});

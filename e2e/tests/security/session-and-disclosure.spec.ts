import { test as baseTest, expect } from "../../fixtures/base.fixture";
import { test as authTest } from "../../fixtures/auth.fixture";
import {
  apiContextFor,
  anonymousApiContext,
  apiGet,
  apiPost,
  submitPublicInquiry,
  adminListInquiries,
  adminCreateInvitationViaApi,
  e2eTag,
} from "../../helpers/api";
import { E2E_API_URL, E2E_IDENTITIES } from "../../helpers/environment";

/**
 * QA Task 4 — additional, previously-uncovered security/session cases:
 * logout really destroys the server-side session (SEC-007), a deactivated
 * account's already-open session is rejected on its very next request, not
 * just on a fresh login attempt (SEC-008), an invitation token never leaks
 * into page metadata (SEC-012), free-text user input renders as literal
 * text rather than executing (SEC-013), and a generic invalid-input error
 * leaks no internal detail (SEC-014, applied to a second endpoint).
 */
baseTest.describe("Logout destroys the real session, not just a client-side flag (SEC-007)", () => {
  baseTest("after logout, the same browser context's cookies are rejected by a protected API", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_IDENTITIES.creatorA.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_IDENTITIES.creatorA.password!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/app\/creator/);

    const beforeLogout = await page.request.get(`${E2E_API_URL}/api/creators/me`);
    expect(beforeLogout.ok()).toBe(true);

    // Real UI click-through (the account menu's own "Log out" item), not a
    // raw fetch — this also exercises the real CSRF-protected request path
    // the frontend's api-client.ts wrapper drives (CRE-035 covers this
    // click path for its own purpose; this test's focus is what happens to
    // the session server-side afterward).
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    const afterLogout = await page.request.get(`${E2E_API_URL}/api/creators/me`);
    expect(afterLogout.status()).toBe(401);
  });
});

baseTest.describe("A deactivated account's already-open session is rejected on its very next request (SEC-008)", () => {
  baseTest(
    "Creator B's existing session is rejected immediately after Admin deactivates the account, then reactivation restores it",
    async () => {
      // A fresh, independent login (not the shared storageState fixture),
      // so this test's own deactivate/reactivate cycle can't race the rest
      // of the suite reusing creatorBPage concurrently.
      const freshLogin = await anonymousApiContext();
      const loginRes = await apiPost(freshLogin, "/api/auth/login", {
        email: E2E_IDENTITIES.creatorB.email,
        password: E2E_IDENTITIES.creatorB.password,
      });
      expect(loginRes.status).toBe(200);

      const beforeDeactivate = await apiGet(freshLogin, "/api/creators/me");
      expect(beforeDeactivate.status).toBe(200);

      const admin = await apiContextFor("admin");
      const { body: searchBody } = await apiGet<{ items: Array<{ id: string }> }>(
        admin,
        `/api/admin/creators/search?search=${encodeURIComponent(E2E_IDENTITIES.creatorB.email)}&pageSize=5`,
      );
      const creatorBProfileId = searchBody?.items[0]?.id;
      expect(creatorBProfileId).toBeTruthy();

      const deactivate = await apiPost(admin, `/api/admin/creators/${creatorBProfileId}/status`, {
        isActive: false,
      });
      expect(deactivate.status).toBe(200);

      try {
        // The already-open session's very next request must be rejected —
        // this is the whole point of server-side sessions over JWT.
        const afterDeactivate = await apiGet(freshLogin, "/api/creators/me");
        expect(afterDeactivate.status).toBe(401);
      } finally {
        // Clean up: restore Creator B to active, since this is a shared,
        // persistent E2E identity reused across the whole suite.
        const reactivate = await apiPost(admin, `/api/admin/creators/${creatorBProfileId}/status`, {
          isActive: true,
        });
        expect(reactivate.status).toBe(200);
        await admin.dispose();
        await freshLogin.dispose();
      }

      // Confirm reactivation genuinely restores access with a brand-new login.
      const relogin = await anonymousApiContext();
      const reloginRes = await apiPost(relogin, "/api/auth/login", {
        email: E2E_IDENTITIES.creatorB.email,
        password: E2E_IDENTITIES.creatorB.password,
      });
      expect(reloginRes.status).toBe(200);
      await relogin.dispose();
    },
  );
});

baseTest.describe("Invitation token is never exposed in page metadata (SEC-012)", () => {
  baseTest("a valid invitation link's page title/meta tags never contain the raw token", async ({ page }) => {
    const admin = await apiContextFor("admin");
    const recipient = {
      email: `e2e-sec012-${Date.now()}@creatorleague-e2e.test`,
      companyName: e2eTag("SEC-012 Co"),
      contactName: "E2E SEC-012 Contact",
    };
    const { rawToken } = await adminCreateInvitationViaApi(admin, recipient);
    await admin.dispose();

    await page.goto(`/accept-invite/${rawToken}`);
    await expect(page.getByRole("heading", { name: "Activate your brand account" })).toBeVisible();

    const title = await page.title();
    expect(title).not.toContain(rawToken);
    const metaContents = await page
      .locator("meta[name], meta[property]")
      .evaluateAll((els) => els.map((el) => el.getAttribute("content") ?? ""));
    for (const content of metaContents) {
      expect(content).not.toContain(rawToken);
    }
  });
});

authTest.describe("Free-text input renders as literal text, never executes (SEC-013)", () => {
  authTest(
    "a script-tag-like string submitted via the public inquiry form is displayed literally in the Admin UI, not executed",
    async ({ adminPage }) => {
      const anon = await anonymousApiContext();
      const payload = `<script>window.__e2eXssProbe = true;</script>`;
      const companyName = e2eTag("XSS-Probe Co");
      const { status } = await submitPublicInquiry(anon, {
        companyName,
        details: `Safe-render probe: ${payload}`,
      });
      expect(status).toBe(201);
      await anon.dispose();

      const admin = await apiContextFor("admin");
      const { body } = await adminListInquiries(admin, companyName);
      const inquiryId = body!.items[0]!.id;
      await admin.dispose();

      await adminPage.goto(`/app/admin/inquiries/${inquiryId}`);
      // The literal text (including the angle brackets) must be visible as
      // text content — if it had been injected unsafely, the browser would
      // have parsed and executed the <script> tag instead of displaying it.
      await adminPage.getByText(payload, { exact: false }).waitFor({ state: "visible" });
      const executed = await adminPage.evaluate(
        () => (window as unknown as { __e2eXssProbe?: boolean }).__e2eXssProbe,
      );
      expect(executed).toBeUndefined();
    },
  );
});

baseTest.describe("Generic invalid-input errors leak no internal detail, applied to a second endpoint (SEC-014)", () => {
  baseTest(
    "an admin-only lookup with a structurally invalid id returns a generic error, not a stack trace or SQL fragment",
    async () => {
      const admin = await apiContextFor("admin");
      const res = await admin.get("/api/admin/creators/not-a-valid-uuid-at-all");
      expect([400, 404]).toContain(res.status());
      const text = await res.text();
      expect(text.toLowerCase()).not.toMatch(/prisma|at \/|\.ts:\d+|stack/);
      await admin.dispose();
    },
  );
});

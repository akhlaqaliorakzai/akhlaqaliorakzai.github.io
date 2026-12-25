import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { authStatePath } from "../helpers/environment";

type RoleFixtures = {
  adminPage: Page;
  brandAPage: Page;
  brandBPage: Page;
  creatorAPage: Page;
  creatorBPage: Page;
};

/**
 * One fixture per role, each backed by its own storageState file and its
 * own fresh `browser.newContext()` — contexts don't share cookies, so this
 * is what prevents one role's session from leaking into another's test,
 * per the E2E architecture audit's authentication strategy (§6).
 */
export const test = base.extend<RoleFixtures>({
  adminPage: async ({ browser }, use) => {
    const context = await browser.newContext({ storageState: authStatePath("admin") });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
  brandAPage: async ({ browser }, use) => {
    const context = await browser.newContext({ storageState: authStatePath("brandA") });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
  brandBPage: async ({ browser }, use) => {
    const context = await browser.newContext({ storageState: authStatePath("brandB") });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
  creatorAPage: async ({ browser }, use) => {
    const context = await browser.newContext({ storageState: authStatePath("creatorA") });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
  creatorBPage: async ({ browser }, use) => {
    const context = await browser.newContext({ storageState: authStatePath("creatorB") });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});

export { expect };

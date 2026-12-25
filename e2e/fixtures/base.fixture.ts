// Thin re-export, kept as its own file so role-scoped fixtures (auth.fixture.ts)
// and any future shared fixture both extend from one place rather than
// importing @playwright/test directly everywhere.
export { test, expect } from "@playwright/test";

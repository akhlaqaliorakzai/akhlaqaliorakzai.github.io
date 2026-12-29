import { createApp } from "../../backend/dist/app.js";
import { env } from "../../backend/dist/config/env.js";

/**
 * Netlify Server (Early Access) entry point — required at this exact path
 * per Netlify's own documentation ("a project has at most one server,
 * defined in a single entry file" at `netlify/server/index.ts`).
 *
 * Deliberately just re-exports and starts the existing `createApp()` —
 * every middleware (CORS, cookies, sessions, CSRF), every /api/* router, and
 * the Prisma/pg.Pool singletons they depend on are already wired inside
 * backend/src/app.ts and its imports. Nothing is duplicated or
 * re-registered here, and nothing about the authentication model or
 * database schema changes.
 *
 * Imports from backend/dist (compiled output), not backend/src (TypeScript
 * source) — deliberately, not incidentally. Every relative import across the
 * entire backend (294 sites, all of app.ts's transitive graph) is written in
 * TypeScript's "NodeNext" convention: an explicit `.js` extension that only
 * `tsc`'s own NodeNext-aware resolver understands as pointing at a sibling
 * `.ts` source file. Netlify Server's real runtime resolves ESM imports the
 * same way plain Node does — literally — so it can never follow a `.js`
 * specifier to a `.ts` file, at this import or any deeper one. Pointing at
 * `backend/dist` instead works everywhere at once, because `tsc` already
 * compiles backend/src to dist/ preserving those same `.js` specifiers, and
 * once compiled they point at real `.js` siblings. This is the exact same
 * compiled artifact backend's own existing production entry point already
 * uses (`backend/package.json`'s `"start": "node dist/server.js"`) — not a
 * new build step, just reusing it here too. See
 * docs/NETLIFY_STAGING_IMPLEMENTATION_PLAN.md and netlify.toml's `[build]
 * command`, which must produce backend/dist before this file ever runs.
 */

// Defense-in-depth: declares the same /api/* scoping netlify.toml's
// redirect ordering already establishes, so the server never tries to
// claim a request the SPA fallback was meant to serve. Netlify's own
// entry-file config convention for this is documented, but its exact
// runtime effect alongside netlify.toml's redirects has not been verified
// against a real deployment yet — see
// docs/NETLIFY_STAGING_IMPLEMENTATION_PLAN.md §2.3/§2.6.
export const config = { path: "/api/*" };

const app = createApp();

// Netlify Server injects its own PORT; env.PORT (backend/src/config/env.ts)
// already resolves process.env.PORT with no hardcoded value other than the
// existing 4000 fallback used only when the variable is entirely absent.
app.listen(env.PORT, () => {
  console.log(`Creator League API (Netlify Server) listening on port ${env.PORT}`);
});

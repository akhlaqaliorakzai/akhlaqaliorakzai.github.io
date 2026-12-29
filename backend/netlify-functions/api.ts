import serverless from "serverless-http";
import { createApp } from "../dist/app.js";

/**
 * Netlify Function entry point — Netlify Server (Early Access) is not
 * available on the Free plan ("Netlify Server is only available on
 * credit-based plans", confirmed from the real first deployment attempt).
 * Classic Netlify Functions, via `serverless-http`, is Netlify's officially
 * documented, generally-available way to run an existing Express app
 * (https://docs.netlify.com/build/frameworks/framework-setup-guides/express/):
 * `export const handler = serverless(app)`, nothing more — no `app.listen()`,
 * since the function is invoked per-request, not run as a long-lived process.
 *
 * Lives inside backend/ (netlify.toml sets [functions] directory =
 * "backend/netlify-functions") — deliberately, not incidentally. Confirmed
 * empirically: esbuild/Netlify's packaging step auto-externalizes
 * @prisma/client (its native query-engine binary can't be inlined as
 * JavaScript), and an externalized package is only resolvable at runtime
 * from the bundled function's own ancestor directories. From
 * netlify/functions/ (the default location, one level outside backend/),
 * backend/node_modules — where every backend dependency actually lives —
 * is not an ancestor at all, so @prisma/client (and anything else forced
 * external) becomes unresolvable regardless of any included_files/
 * external_node_modules configuration. From backend/netlify-functions/,
 * backend/node_modules is a direct, two-levels-up ancestor, which resolves
 * correctly.
 *
 * Imports from backend/dist (compiled output), not backend/src — every
 * relative import across the backend uses TypeScript's NodeNext
 * `.js`-labeled-import convention, which only resolves correctly against
 * compiled siblings, not the original .ts source. netlify.toml's
 * `[build] command` still produces backend/dist before this function is
 * ever bundled.
 *
 * Reuses createApp() completely unmodified — every middleware (CORS,
 * cookies, sessions, CSRF), every /api/* router, and the Prisma/pg.Pool
 * singletons they depend on are wired exactly once, inside
 * backend/src/app.ts. Nothing is duplicated or re-implemented here.
 *
 * The full /api/... path (not a stripped/relative one) is what Express's
 * own routers expect to match against — createApp() mounts every router at
 * its full path (e.g. app.use("/api/auth", authRouter)), not relative to
 * some assumed mount point. netlify.toml's rewrite rule
 * (/api/* -> /.netlify/functions/api/:splat) preserves that full original
 * path for serverless-http to reconstruct, so no path stripping or
 * double-prefixing happens here.
 */
const app = createApp();

export const handler = serverless(app);

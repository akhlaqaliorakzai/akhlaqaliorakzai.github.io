/**
 * Verified from repo evidence, not guessed:
 *
 * - `git remote -v` → `akhlaqaliorakzai/akhlaqaliorakzai.github.io` — a
 *   GitHub *user* Pages repo, which GitHub always serves at exactly
 *   `https://<user>.github.io/` (fixed platform behavior, not configurable).
 * - `.github/workflows/deploy.yml` deploys `dist/` via the official
 *   `actions/configure-pages` + `actions/deploy-pages` GitHub Pages flow.
 * - `vite.config.ts`'s `base: "/"` is explicitly commented "served as a
 *   user Pages site... at the account root, not a project subpath."
 * - `public/404.html`'s own SPA-redirect script sets
 *   `pathSegmentsToKeep = 0` with the comment "served at the domain root
 *   (user Pages site)."
 *
 * Four independent, converging pieces of evidence — update this constant
 * (and only this constant) if a custom domain is ever configured via a
 * `CNAME` file, which does not currently exist in `public/`.
 */
export const PRODUCTION_ORIGIN = "https://akhlaqaliorakzai.github.io";

export type RobotsDirective = "index, follow" | "noindex, follow" | "noindex, nofollow";

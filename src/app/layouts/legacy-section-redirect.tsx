import { Navigate } from "react-router-dom";
import { ROUTES } from "@/constants/routes";
import type { HomeSectionId } from "@/constants/sections";
import type { HomeNavigationState } from "@/hooks/use-section-nav";

/**
 * Task 46: the old standalone /projects and /creators pages (and their
 * :slug detail routes) were retired once their content moved onto the
 * homepage permanently — their underlying mock data had already been
 * emptied of fabricated records (Task 35), so there was no genuine
 * standalone page left to keep. A visitor hitting any of these legacy
 * URLs (bookmark, old link, typed slug) lands on the matching homepage
 * section instead of a dead/empty page — using the same router-state
 * `scrollTarget` mechanism `useSectionNav`/`useConsumeScrollTarget`
 * already use for cross-route section navigation, not a new redirect
 * mechanism. `replace` so the dead URL never ends up in browser history.
 */
export function LegacySectionRedirect({ sectionId }: { sectionId: HomeSectionId }) {
  const state: HomeNavigationState = { scrollTarget: sectionId };
  return <Navigate to={ROUTES.home} state={state} replace />;
}

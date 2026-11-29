import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { scrollToId, scrollToTop } from "@/utils/scroll";
import type { HomeNavigationState } from "@/hooks/use-section-nav";

/**
 * Mounted on the home page. Reads a `scrollTarget` left in router state by
 * `useSectionNav` (set when navigating in from a dedicated route) and
 * performs the scroll once this page has rendered, then clears the state so
 * back/forward navigation doesn't re-trigger it.
 */
export function useConsumeScrollTarget() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const state = location.state as HomeNavigationState | null;
    const target = state?.scrollTarget;
    if (!target) return;

    if (target === "top") {
      scrollToTop("auto");
    } else {
      scrollToId(target);
    }

    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);
}

import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import type { HomeNavigationState } from "@/hooks/use-section-nav";

/**
 * Resets scroll position to the top whenever the route changes, unless the
 * navigation carried a `scrollTarget` (handled instead by
 * `useConsumeScrollTarget` on the home page).
 */
export function ScrollManager() {
  const location = useLocation();
  const previousPathname = useRef(location.pathname);

  useLayoutEffect(() => {
    const state = location.state as HomeNavigationState | null;
    if (state?.scrollTarget) return;

    if (previousPathname.current !== location.pathname) {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
    previousPathname.current = location.pathname;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return null;
}

import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ROUTES } from "@/constants/routes";
import type { NavTarget } from "@/constants/navigation";
import { scrollToId, scrollToTop } from "@/utils/scroll";

export interface HomeNavigationState {
  scrollTarget?: string;
}

/**
 * Central navigation resolver for both dedicated routes and homepage
 * sections. Works whether the visitor is already on "/" (scrolls directly)
 * or on a dedicated route (navigates to "/" and passes the target section
 * via router state, consumed by `useConsumeScrollTarget` on the home page).
 */
export function useSectionNav() {
  const navigate = useNavigate();
  const location = useLocation();

  return useCallback(
    (target: NavTarget) => {
      const isHome = location.pathname === ROUTES.home;

      if (target.type === "route") {
        navigate(target.path);
        return;
      }

      if (target.type === "home-top") {
        if (isHome) {
          scrollToTop();
        } else {
          navigate(ROUTES.home, { state: { scrollTarget: "top" } });
        }
        return;
      }

      // target.type === "section"
      if (isHome) {
        scrollToId(target.sectionId);
      } else {
        navigate(ROUTES.home, { state: { scrollTarget: target.sectionId } });
      }
    },
    [navigate, location.pathname],
  );
}

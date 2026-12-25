import { Link } from "react-router-dom";
import type { NavTarget } from "@/constants/navigation";
import { useSectionNav } from "@/hooks/use-section-nav";

interface NavActionProps {
  target: NavTarget;
  className?: string;
  ariaCurrent?: "page";
  /** Called after navigation is triggered — e.g. closing the mobile drawer. */
  onAfterNavigate?: () => void;
  children: React.ReactNode;
}

/**
 * Renders a genuine `<Link>` for a route target (so it gets real anchor
 * semantics, middle-click/new-tab, and no full-page reload) or a `<button>`
 * for a same-page scroll target (section / home-top — these don't always
 * navigate, so a link's href/role would be misleading). Shared by Navbar,
 * MobileNav and Footer so this branch isn't duplicated three times.
 */
export function NavAction({ target, className, ariaCurrent, onAfterNavigate, children }: NavActionProps) {
  const navigateToTarget = useSectionNav();

  if (target.type === "route") {
    return (
      <Link to={target.path} className={className} aria-current={ariaCurrent} onClick={onAfterNavigate}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={className}
      aria-current={ariaCurrent}
      onClick={() => {
        navigateToTarget(target);
        onAfterNavigate?.();
      }}
    >
      {children}
    </button>
  );
}

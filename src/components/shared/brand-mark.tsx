import { Sparkles } from "lucide-react";

/**
 * The gradient-icon + wordmark combo used anywhere "Creator League" acts as
 * a home/logo link (public navbar, footer, portal sidebar). Each caller
 * keeps its own interactive wrapper (`<button>` for scroll-aware nav,
 * `<Link>` for a plain route) — this only owns the visual mark itself, so
 * extracting it doesn't change any click behavior.
 */
export function BrandMark() {
  return (
    <>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-accent-violet to-accent-fuchsia">
        <Sparkles className="h-4 w-4 text-white" />
      </span>
      Creator League
    </>
  );
}

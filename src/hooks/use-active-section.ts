import { useEffect, useState } from "react";
import { HOME_SECTION_ORDER, type HomeSectionId } from "@/constants/sections";

/**
 * Scroll-spy for the homepage. Tracks which section is currently most
 * visible beneath the sticky navbar using IntersectionObserver, with
 * document-order used to resolve ties when multiple sections intersect.
 */
export function useActiveSection(enabled: boolean): HomeSectionId | null {
  const [activeId, setActiveId] = useState<HomeSectionId | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const visible = new Set<HomeSectionId>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id as HomeSectionId;
          if (entry.isIntersecting) {
            visible.add(id);
          } else {
            visible.delete(id);
          }
        }

        const next = HOME_SECTION_ORDER.find((id) => visible.has(id));
        if (next) setActiveId(next);
      },
      {
        rootMargin: "-20% 0px -65% 0px",
        threshold: 0,
      },
    );

    const elements = HOME_SECTION_ORDER.map((id) =>
      document.getElementById(id),
    ).filter((el): el is HTMLElement => el !== null);

    elements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [enabled]);

  return activeId;
}

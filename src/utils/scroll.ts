/**
 * Waits for an element to exist in the DOM (up to ~1s across animation
 * frames) before scrolling to it. Avoids relying on an arbitrary fixed
 * timeout when navigating cross-route into a section that has just mounted.
 */
export function scrollToId(id: string, attempt = 0): void {
  const el = document.getElementById(id);

  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (attempt > 30) return;

  requestAnimationFrame(() => scrollToId(id, attempt + 1));
}

export function scrollToTop(behavior: ScrollBehavior = "smooth"): void {
  window.scrollTo({ top: 0, behavior });
}

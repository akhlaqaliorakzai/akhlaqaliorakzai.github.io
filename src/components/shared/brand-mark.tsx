import { BuilderLogo } from "@/components/shared/builder-logo";

/**
 * The logo + wordmark combo used anywhere "Builder" acts as a home/logo
 * link (public navbar, footer, portal sidebar/mobile drawer). Each caller
 * keeps its own interactive wrapper (`<button>` for scroll-aware nav,
 * `<Link>` for a plain route) — this only owns the visual mark itself, so
 * extracting it doesn't change any click behavior. This is the one shared
 * composed "brand" component referenced from all four experiences — see
 * BuilderLogo for the image itself.
 */
export function BrandMark() {
  return (
    <>
      <BuilderLogo size={32} />
      <span className="font-display font-bold">Builder</span>
    </>
  );
}

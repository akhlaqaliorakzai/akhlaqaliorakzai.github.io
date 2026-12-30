import { cn } from "@/utils/cn";

interface BuilderLogoProps {
  /** Square size in pixels — the source art is itself a 1:1 square (1024x1024), so one dimension is all that's needed; it is never stretched to a different aspect ratio. */
  size?: number;
  className?: string;
}

/**
 * Renders the original Builder logo artwork (public/brand/builder-logo.jpeg)
 * directly — never a recreated/redrawn version. The source file has its
 * brand-black background (#05050D) baked in, which is also this app's dark-
 * theme `--background` value (sampled from this same asset), so on dark
 * surfaces the tile's edges effectively disappear into the page. On light
 * surfaces it reads as a small rounded app-icon-style tile, the same
 * presentation pattern virtually every square logo-with-background asset
 * uses (iOS/Android app icons, Slack, Discord) — `rounded-lg` only clips
 * the displayed corners at render time, it does not crop, distort, or
 * otherwise modify the source file.
 */
export function BuilderLogo({ size = 32, className }: BuilderLogoProps) {
  return (
    <img
      src="/brand/builder-logo.jpeg"
      alt="Builder"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={cn("shrink-0 rounded-lg object-contain", className)}
    />
  );
}

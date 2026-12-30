import * as React from "react";
import { cn } from "@/utils/cn";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * Restrained elevation for a Card that should visually lift off the page
   * (e.g. a filter bar sitting above a data table) — distinct from the
   * default flat/bordered Card, which is unaffected unless this is set.
   * Background shifts to the existing `--surface-elevated` token (the same
   * one Dialog/popover content already uses to read as "above" the base
   * surface — not a new color), plus a subtle shadow. In dark mode the
   * shadow alone barely reads against the near-black background, so
   * elevation there comes mainly from the lighter surface tone; the shadow
   * is kept but tuned down rather than removed, so there's still a faint
   * cue on dark surfaces too.
   */
  elevated?: boolean;
}

export function Card({ className, elevated = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card text-card-foreground",
        elevated && "bg-surface-elevated shadow-md shadow-black/[0.04] dark:shadow-black/30",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex flex-col gap-1.5 p-6", className)} {...props} />
  );
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn("text-lg font-semibold leading-tight tracking-tight", className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("text-sm leading-relaxed text-muted-foreground", className)} {...props} />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-6 pt-0", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex items-center p-6 pt-0", className)} {...props} />
  );
}

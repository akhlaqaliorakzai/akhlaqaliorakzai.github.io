import { cn } from "@/utils/cn";

interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  /**
   * Spans the full width of the parent container instead of the default
   * max-w-2xl column. Text stays center/left-aligned per `align` — only the
   * wrapper's width constraint changes. Used by sections (e.g. Pricing)
   * whose intro should match the width of the content below it.
   */
  fullWidth?: boolean;
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  fullWidth = false,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:gap-4",
        fullWidth ? "w-full" : "max-w-2xl",
        align === "center" && "items-center text-center",
        align === "center" && !fullWidth && "mx-auto",
        className,
      )}
    >
      {eyebrow && (
        <span className="inline-flex w-fit items-center rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium uppercase tracking-wider text-accent-violet">
          {eyebrow}
        </span>
      )}
      <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {description && (
        <p className="text-balance text-base leading-relaxed text-muted-foreground sm:text-lg">
          {description}
        </p>
      )}
    </div>
  );
}

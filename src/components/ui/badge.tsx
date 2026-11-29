import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-border bg-surface-elevated text-foreground",
        outline: "border-border bg-transparent text-muted-foreground",
        violet: "border-transparent bg-accent-violet/15 text-violet-700 dark:text-violet-200",
        success: "border-transparent bg-success/15 text-emerald-700 dark:text-emerald-300",
        warning: "border-transparent bg-warning/15 text-amber-700 dark:text-amber-300",
        destructive: "border-transparent bg-destructive/15 text-red-700 dark:text-red-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

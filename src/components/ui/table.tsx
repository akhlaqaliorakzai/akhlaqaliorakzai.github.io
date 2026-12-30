import * as React from "react";
import { cn } from "@/utils/cn";

/**
 * Semantic HTML table primitives, styled to this app's existing design
 * tokens (same ones Card/Badge/Button already use — no new colors
 * introduced). Deliberately unopinionated about row interaction: existing
 * list pages mix a navigable identity cell (a real `<Link>`) with
 * independent in-row action buttons (e.g. an account-status toggle) in the
 * same row, so `TableRow` only owns hover/selected styling — it never
 * attaches its own click/navigation handler, which would either swallow
 * those action buttons' clicks or require `stopPropagation()` scattered
 * through every consumer. Each cell decides what it contains, exactly like
 * a native `<table>`.
 *
 * Responsive behavior: `Table` wraps its `<table>` in a horizontally
 * scrollable container, so a wide table scrolls *within its own bounds* on
 * narrow viewports instead of forcing the whole document to scroll
 * horizontally. Column priority on small screens (which columns hide vs.
 * stay) is left to each consuming page via ordinary responsive classes on
 * its own `TableHead`/`TableCell` elements (e.g. `hidden sm:table-cell`),
 * not baked into this primitive.
 */

export function Table({ className, ...props }: React.HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto rounded-xl border border-border">
      <table className={cn("w-full caption-bottom border-collapse text-sm", className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("bg-surface-elevated/60", className)} {...props} />;
}

export function TableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-border-subtle", className)} {...props} />;
}

export function TableRow({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "border-b border-border-subtle transition-colors last:border-b-0 hover:bg-surface-hover/60 data-[state=selected]:bg-surface-elevated",
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        "h-11 whitespace-nowrap px-4 text-left align-middle text-xs font-semibold uppercase tracking-wider text-muted-foreground first:pl-5 last:pr-5",
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn("px-4 py-3.5 align-middle first:pl-5 last:pr-5", className)}
      {...props}
    />
  );
}

export function TableCaption({ className, ...props }: React.HTMLAttributes<HTMLTableCaptionElement>) {
  return <caption className={cn("mt-3 text-sm text-muted-foreground", className)} {...props} />;
}

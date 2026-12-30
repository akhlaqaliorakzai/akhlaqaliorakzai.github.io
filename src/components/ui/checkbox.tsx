import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/utils/cn";

export type CheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "size">;

/**
 * A native `<input type="checkbox">` with custom styling layered on top via
 * `appearance-none` + a peer-driven check mark — not a Radix primitive,
 * since checked/unchecked/disabled/focus are all states the native element
 * already models correctly. Works uncontrolled (`defaultChecked`) or
 * controlled (`checked` + `onChange`) exactly like any other `<input>`,
 * and forwards every standard checkbox attribute (`id`, `name`, `required`,
 * `aria-*`, react-hook-form's `ref`, etc.) through unchanged.
 */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, ...props }, ref) => {
    return (
      <span className="relative inline-flex h-4 w-4 shrink-0 items-center justify-center">
        <input
          ref={ref}
          type="checkbox"
          className={cn(
            "peer h-4 w-4 shrink-0 cursor-pointer appearance-none rounded-[4px] border border-input bg-surface transition-colors",
            "checked:border-transparent checked:bg-accent-violet",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-invalid:border-destructive aria-invalid:ring-destructive/40",
            className,
          )}
          {...props}
        />
        <Check
          className="pointer-events-none absolute h-3 w-3 text-white opacity-0 transition-opacity peer-checked:opacity-100"
          strokeWidth={3}
        />
      </span>
    );
  },
);
Checkbox.displayName = "Checkbox";

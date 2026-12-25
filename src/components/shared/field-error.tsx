interface FieldErrorProps {
  /** Must match the input's `aria-describedby` so the message is announced on focus. */
  id: string;
  message?: string;
  /** Shown in the same slot when there's no error — e.g. a persistent format hint. */
  hint?: React.ReactNode;
}

/**
 * One stable description slot per field: the input always points its
 * `aria-describedby` at this `id`, whether it currently renders the
 * validation error or (if provided) a persistent hint — so screen-reader
 * users get the same association regardless of which is showing.
 */
export function FieldError({ id, message, hint }: FieldErrorProps) {
  if (message) {
    return (
      <p id={id} className="text-xs text-destructive">
        {message}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={id} className="text-xs text-muted-foreground">
        {hint}
      </p>
    );
  }
  return null;
}

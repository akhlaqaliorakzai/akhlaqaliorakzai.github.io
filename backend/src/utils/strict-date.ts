import { z } from "zod";

const ISO_CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A real calendar date in strict `YYYY-MM-DD` form.
 *
 * Replaces the naive `z.coerce.date()` pattern (still used elsewhere in this
 * backend, e.g. campaigns.schemas.ts — not touched here, out of scope for
 * this fix) — which just runs the input through JS's native `Date`
 * constructor. That constructor never throws; it *normalizes*, which opens
 * two real gaps `z.coerce.date()` can't catch because by the time Zod's own
 * `isNaN(date.getTime())` check runs, the Date object it's looking at is
 * already "valid," just wrong:
 *
 *   new Date("20000-02-02") -> a real Date for the year 20000 (V8 parses a
 *     5+ digit year as an ISO 8601 *extended* year, not an error)
 *   new Date("2020-02-30")  -> silently rolls over to 2020-03-01 (Date
 *     normalizes an out-of-range day instead of rejecting it)
 *
 * This schema rejects both: the regex alone already rules out a 5-digit
 * year (and single-digit month/day, which triggers a *different* bug —
 * non-strict-format date-only strings get parsed in the server's local
 * timezone instead of UTC, per the ECMA-262 Date Time String spec). Then,
 * because `Date.UTC()` *also* silently normalizes, the resulting date's own
 * year/month/day are compared back against what was asked for — the actual
 * check that catches a rollover.
 */
export const strictIsoDateSchema = z
  .string()
  .trim()
  .refine((value) => ISO_CALENDAR_DATE_PATTERN.test(value), {
    message: "Enter a date as YYYY-MM-DD (a 4-digit year).",
  })
  .transform((value, ctx) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a real calendar date." });
      return z.NEVER;
    }
    return date;
  });

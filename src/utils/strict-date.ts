/**
 * Mirrors backend/src/utils/strict-date.ts exactly. A native
 * `<input type="date">` always gives a real `YYYY-MM-DD` string through
 * normal UI interaction, but nothing stops a crafted request (or, on some
 * browser/OS combinations, direct keyboard entry into the date input) from
 * producing something else — this validates the string itself rather than
 * trusting the input type to have enforced it.
 *
 * Rejects what `new Date(value)` alone would silently accept:
 *   new Date("20000-02-02") -> a real Date for the year 20000 (a 5+ digit
 *     year parses as an ISO 8601 *extended* year, not an error)
 *   new Date("2020-02-30")  -> silently rolls over to 2020-03-01 instead of
 *     being rejected as an impossible day
 */
const ISO_CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_CALENDAR_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

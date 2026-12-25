import { describe, expect, it } from "vitest";
import { invoiceFormSchema, parseDollarsToCents, BLANK_INVOICE_FORM_VALUES } from "./invoice-form-schema";
import { isValidIsoCalendarDate } from "@/utils/strict-date";

/**
 * These are schema/pure-function level tests, not component tests —
 * deliberately. A real (and jsdom's) `<input type="date">` sanitizes an
 * out-of-range value like "2020-02-30" to an empty string before it ever
 * reaches React state (confirmed empirically: `fireEvent.change` with that
 * value never shows up in the rendered form at all), so a malformed or
 * calendar-impossible date is only ever reachable via a bypassed/crafted
 * request — exactly the DevTools scenario in the original bug report. The
 * validation logic itself (this schema) is what's authoritative for that
 * case, so it's tested directly here rather than faked through a DOM that
 * can't actually produce the input in the first place.
 */
describe("isValidIsoCalendarDate", () => {
  it("accepts a real calendar date", () => {
    expect(isValidIsoCalendarDate("2026-06-15")).toBe(true);
  });

  it("rejects a 5-digit year", () => {
    expect(isValidIsoCalendarDate("20000-02-02")).toBe(false);
  });

  it("rejects February 30th", () => {
    expect(isValidIsoCalendarDate("2020-02-30")).toBe(false);
  });

  it("rejects a non-leap-year February 29th", () => {
    expect(isValidIsoCalendarDate("2021-02-29")).toBe(false);
  });

  it("accepts a leap-year February 29th", () => {
    expect(isValidIsoCalendarDate("2024-02-29")).toBe(true);
  });

  it("rejects month 13", () => {
    expect(isValidIsoCalendarDate("2020-13-01")).toBe(false);
  });

  it("rejects a malformed (non-ISO) string", () => {
    expect(isValidIsoCalendarDate("not-a-date")).toBe(false);
  });

  it("rejects single-digit month/day (non-strict ISO form)", () => {
    expect(isValidIsoCalendarDate("2020-2-2")).toBe(false);
  });
});

describe("parseDollarsToCents", () => {
  it("parses a plain dollar amount", () => {
    expect(parseDollarsToCents("100")).toBe(10_000);
  });

  it("parses two decimal places", () => {
    expect(parseDollarsToCents("1000.50")).toBe(100_050);
  });

  it("rejects zero", () => {
    expect(parseDollarsToCents("0")).toBeNull();
  });

  it("rejects a negative amount", () => {
    expect(parseDollarsToCents("-5")).toBeNull();
  });

  it("rejects more than 2 decimal places", () => {
    expect(parseDollarsToCents("10.999")).toBeNull();
  });

  it("rejects a non-numeric string", () => {
    expect(parseDollarsToCents("abc")).toBeNull();
  });

  it("rejects an amount above the safety cap", () => {
    expect(parseDollarsToCents("99999999999")).toBeNull();
  });
});

describe("invoiceFormSchema", () => {
  const base = { ...BLANK_INVOICE_FORM_VALUES, brandId: "brand-1", flatAmountDollars: "100" };

  it("accepts a minimal valid form", () => {
    expect(invoiceFormSchema.safeParse(base).success).toBe(true);
  });

  it("rejects the exact reported bug values (dueDate=20000-02-02)", () => {
    const result = invoiceFormSchema.safeParse({
      ...base,
      issueDate: "2020-02-02",
      dueDate: "20000-02-02",
      description: ";kds",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a missing brand", () => {
    expect(invoiceFormSchema.safeParse({ ...base, brandId: "" }).success).toBe(false);
  });

  it("rejects an invalid currency code", () => {
    expect(invoiceFormSchema.safeParse({ ...base, currency: "XYZ" }).success).toBe(false);
  });

  it("rejects a due date before the issue date", () => {
    const result = invoiceFormSchema.safeParse({ ...base, issueDate: "2026-06-15", dueDate: "2026-01-01" });
    expect(result.success).toBe(false);
  });

  it("accepts a due date equal to the issue date", () => {
    const result = invoiceFormSchema.safeParse({ ...base, issueDate: "2026-06-15", dueDate: "2026-06-15" });
    expect(result.success).toBe(true);
  });

  it("does not require issueDate/dueDate at all (no arbitrary historical-date restriction)", () => {
    expect(invoiceFormSchema.safeParse({ ...base, issueDate: "2010-01-01", dueDate: "" }).success).toBe(true);
  });

  it("requires a positive amount when there are no line items", () => {
    expect(invoiceFormSchema.safeParse({ ...base, flatAmountDollars: "" }).success).toBe(false);
  });

  it("accepts line items in place of a flat amount", () => {
    const result = invoiceFormSchema.safeParse({
      ...base,
      flatAmountDollars: "",
      lineItems: [{ key: "1", description: "Sponsored post", quantity: "2", unitPriceDollars: "250" }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a line item with a non-positive quantity", () => {
    const result = invoiceFormSchema.safeParse({
      ...base,
      lineItems: [{ key: "1", description: "x", quantity: "0", unitPriceDollars: "10" }],
    });
    expect(result.success).toBe(false);
  });
});

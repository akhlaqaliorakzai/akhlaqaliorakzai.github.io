import { describe, expect, it } from "vitest";
import { AUDIT_ACTIONS } from "./admin-account";

describe("AUDIT_ACTIONS (single source for AuditAction type + the Admin Audit Log dropdown)", () => {
  it("exposes all 47 currently-defined action types (regression — this previously stopped at 34)", () => {
    expect(AUDIT_ACTIONS.length).toBe(47);
  });

  it("has no duplicate entries", () => {
    expect(new Set(AUDIT_ACTIONS).size).toBe(AUDIT_ACTIONS.length);
  });

  it("includes the 13 action types that were previously missing from this list", () => {
    const previouslyMissing = [
      "PASSWORD_CHANGED",
      "CAMPAIGN_SUBMITTED_FOR_REVIEW",
      "CAMPAIGN_REVIEW_WITHDRAWN",
      "CAMPAIGN_REVIEWED",
      "INVOICE_CREATED",
      "INVOICE_ISSUED",
      "INVOICE_UPDATED",
      "INVOICE_VOIDED",
      "PAYMENT_SUBMISSION_CREATED",
      "PAYMENT_SUBMISSION_REVIEWED",
      "PAYMENT_VERIFIED",
      "PAYMENT_REJECTED",
      "BANK_INSTRUCTIONS_UPDATED",
    ] as const;

    for (const action of previouslyMissing) {
      expect(AUDIT_ACTIONS).toContain(action);
    }
  });
});

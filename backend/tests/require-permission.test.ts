import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { requirePermission } from "../src/middleware/require-role.js";
import type { AuthenticatedUser } from "../src/middleware/require-auth.js";

/**
 * Direct, isolated unit tests of `requirePermission()` itself — this
 * function has zero call sites in any route today (see the Admin
 * authorization audit), so it has no HTTP-level coverage anywhere else.
 * These tests exercise the middleware function directly with lightweight
 * req/res mocks rather than going through Supertest/a real route, since
 * there is no route to go through. Per the task, `requirePermission()` is
 * NOT wired to any route by this change — this only locks in that the
 * already-correct logic stays correct if it's ever used in the future.
 */

function mockRequest(user?: AuthenticatedUser): Request {
  return { user } as unknown as Request;
}

function mockResponse(): Response & { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> } {
  const res = {} as Response & { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> };
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

function adminUser(permissions: string[] = []): AuthenticatedUser {
  return { id: "admin-1", email: "admin@example.com", role: "ADMIN", permissions };
}

describe("requirePermission() middleware (unit — not wired to any route)", () => {
  it("rejects with 403 when there is no authenticated user on the request", () => {
    const req = mockRequest(undefined);
    const res = mockResponse();
    const next = vi.fn();

    requirePermission("manage-payouts")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: "You do not have access to this resource." });
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects with 403 for a non-Admin user, even if their permissions array happens to include the requested value", () => {
    const req = mockRequest({ id: "creator-1", email: "creator@example.com", role: "CREATOR", permissions: ["manage-payouts"] });
    const res = mockResponse();
    const next = vi.fn();

    requirePermission("manage-payouts")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("allows an Admin with an empty permissions array (today's unrestricted default)", () => {
    const req = mockRequest(adminUser([]));
    const res = mockResponse();
    const next = vi.fn();

    requirePermission("manage-payouts")(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it("allows an Admin whose permissions array includes the required permission", () => {
    const req = mockRequest(adminUser(["manage-payouts", "view-audit-log"]));
    const res = mockResponse();
    const next = vi.fn();

    requirePermission("manage-payouts")(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it("rejects with 403 an Admin with a non-empty permissions array missing the required permission", () => {
    const req = mockRequest(adminUser(["view-audit-log"]));
    const res = mockResponse();
    const next = vi.fn();

    requirePermission("manage-payouts")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects with 403 an Admin restricted to a different, specific permission", () => {
    const req = mockRequest(adminUser(["view-audit-log"]));
    const res = mockResponse();
    const next = vi.fn();

    requirePermission("verify-invoice-payments")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});

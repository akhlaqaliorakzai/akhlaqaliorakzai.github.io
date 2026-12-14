import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";

/** Must run after `requireAuth`. Default-deny: unknown/missing role is rejected. */
export function requireRole(...allowed: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !allowed.includes(req.user.role)) {
      res.status(403).json({ error: "You do not have access to this resource." });
      return;
    }
    next();
  };
}

/**
 * For admin sub-permissions (see `User.permissions` in schema.prisma): an
 * admin with an *empty* permissions array is treated as a full/unrestricted
 * admin (today's only real-world case — see docs/OPEN_CLIENT_QUESTIONS.md).
 * An admin with a non-empty array is restricted to exactly what's listed.
 * This lets a future "support-only admin" exist without touching this
 * function or any route that calls it.
 */
export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || req.user.role !== "ADMIN") {
      res.status(403).json({ error: "You do not have access to this resource." });
      return;
    }
    const hasRestrictions = req.user.permissions.length > 0;
    if (hasRestrictions && !req.user.permissions.includes(permission)) {
      res.status(403).json({ error: "You do not have access to this resource." });
      return;
    }
    next();
  };
}

import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";
import { prisma } from "../db/prisma.js";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
  permissions: string[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Loads the current user FRESH from the database on every request, keyed
 * only off `req.session.userId` (set at login, server-side, httpOnly
 * cookie). The role on `req.user` is never taken from anything the client
 * sent — there is no code path anywhere in this backend that reads a role
 * out of a request body or header.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = req.session.userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated." });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true, permissions: true, isActive: true },
  });

  if (!user || !user.isActive) {
    req.session.userId = undefined;
    res.status(401).json({ error: "Not authenticated." });
    return;
  }

  req.user = {
    id: user.id,
    email: user.email,
    role: user.role,
    permissions: user.permissions,
  };
  next();
}

import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { isProduction } from "../config/env.js";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Centralized so every route gets the same safe-error shape — no stack
 * traces, no raw database error messages, nothing sensitive leaked to the
 * client, regardless of which handler threw.
 */
// Express identifies error-handling middleware by arity (4 params) — `_req`
// and `_next` must stay in the signature even though they're unused here.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Invalid request.",
      issues: err.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  console.error(err);
  res.status(500).json({
    error: "Something went wrong.",
    ...(isProduction ? {} : { detail: err instanceof Error ? err.message : String(err) }),
  });
}

/** Wraps an async route handler so a rejected promise reaches `errorHandler`. */
export function asyncHandler<T extends (req: Request, res: Response, next: NextFunction) => Promise<void>>(
  fn: T,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env, isProduction } from "../config/env.js";

const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";

/**
 * Stateless double-submit CSRF protection.
 *
 * Why stateless: it needs to work for the *pre-login* register/login
 * requests too, not just already-authenticated ones — tying it to
 * `req.session` would mean creating a session for every anonymous visitor
 * just to hold a CSRF token, which we'd rather avoid (`saveUninitialized`
 * stays false).
 *
 * How it works: the token is `${nonce}.${hmac(nonce)}`, so any token we
 * issue can be verified without a DB/session lookup. The actual CSRF
 * protection comes from the double-submit property: a cross-site attacker
 * can trigger a request that auto-attaches the victim's cookie, but
 * (same-origin policy) cannot *read* that cookie's value to also set the
 * matching header — so header !== cookie unless the real frontend made the
 * request.
 */
function sign(nonce: string): string {
  return createHmac("sha256", env.CSRF_SECRET).update(nonce).digest("hex");
}

export function issueCsrfToken(): string {
  const nonce = randomBytes(24).toString("base64url");
  return `${nonce}.${sign(nonce)}`;
}

function isValidToken(token: string): boolean {
  const [nonce, signature] = token.split(".");
  if (!nonce || !signature) return false;
  const expected = sign(nonce);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function setCsrfCookie(res: Response, token: string) {
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false, // must be readable by frontend JS to echo back as a header
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
  });
}

/** Mounted once; always issues/refreshes the cookie so a fresh client can get one. */
export function csrfBootstrap(req: Request, res: Response, next: NextFunction) {
  const existing = req.cookies?.[CSRF_COOKIE];
  if (!existing || !isValidToken(existing)) {
    setCsrfCookie(res, issueCsrfToken());
  }
  next();
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Applied to all routes; only state-changing methods are actually checked. */
export function requireCsrf(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.headers[CSRF_HEADER];

  if (
    typeof cookieToken !== "string" ||
    typeof headerToken !== "string" ||
    !cookieToken ||
    cookieToken !== headerToken ||
    !isValidToken(cookieToken)
  ) {
    res.status(403).json({ error: "Invalid or missing CSRF token." });
    return;
  }

  next();
}

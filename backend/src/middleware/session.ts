import type { Request } from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
import { env, isProduction } from "../config/env.js";

const PgSession = connectPgSimple(session);

// A dedicated pg.Pool (not the Prisma client) because connect-pg-simple
// drives the session table directly with its own SQL — Prisma's `Session`
// model (see schema.prisma) only exists so that table is covered by our
// migrations, not so Prisma reads/writes it at runtime.
const sessionPool = new pg.Pool({ connectionString: env.DATABASE_URL });

/**
 * "Remember me" persistent-session lifetime (see auth.routes.ts). Capped at
 * 14 days per the product requirement — deliberately short of
 * connect-pg-simple's own default pruning cadence being relevant here; this
 * is the cookie's own Max-Age/Expires, which both the browser and (via
 * `getExpireTime()` in connect-pg-simple) the session *store* derive their
 * expiration from, so the two can never disagree.
 */
export const PERSISTENT_SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 14;

/**
 * Normal (non-"remember me") session inactivity cap, store-side only — see
 * the `ttl` option below. 1 day was already connect-pg-simple's *undocumented
 * default* fallback when a session has no `cookie.maxAge` (its internal
 * `getExpireTime()` falls back to `this.ttl || ONE_DAY`); this makes that an
 * explicit, intentional decision instead of an implicit library default.
 */
const NORMAL_SESSION_TTL_SECONDS = 60 * 60 * 24;

export const sessionMiddleware = session({
  store: new PgSession({
    pool: sessionPool,
    tableName: "session",
    createTableIfMissing: false, // table comes from our Prisma migration instead
    ttl: NORMAL_SESSION_TTL_SECONDS,
  }),
  name: "cl_session",
  secret: env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    // Deliberately no `maxAge` here: with none set, express-session issues a
    // true browser-session cookie (no Max-Age/Expires sent at all — the
    // browser drops it on close), which is "remember me" unchecked. The
    // store still independently caps an idle session's life via `ttl`
    // above, refreshed every request by `rolling: true`'s touch() call, so
    // an unattended, never-closed browser tab still can't stay
    // authenticated forever. "Remember me" checked explicitly overrides this
    // per-login by setting `req.session.cookie.maxAge` — see
    // `applyRememberMe()` below.
  },
});

/**
 * Called once per successful login (password or Google), after
 * `req.session.regenerate()` — regenerate resets `req.session.cookie` back
 * to the template above (no `maxAge`), so this is the one place a
 * "remember me" choice actually takes effect. Setting `.maxAge` makes
 * express-session compute and set `.expires` too, which is what both the
 * `Set-Cookie` header *and* connect-pg-simple's own `getExpireTime()` read —
 * the two can't drift apart because they come from the same value.
 *
 * `rememberMe: false` (or omitted) intentionally does nothing: the session
 * is left exactly as `regenerate()` set it up — a true session cookie,
 * capped by the store's own `ttl` safety net, not a second persistence path.
 */
export function applyRememberMe(req: Request, rememberMe: boolean): void {
  if (rememberMe) {
    req.session.cookie.maxAge = PERSISTENT_SESSION_MAX_AGE_MS;
  }
}

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

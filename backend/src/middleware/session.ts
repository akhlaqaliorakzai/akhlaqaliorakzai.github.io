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

export const sessionMiddleware = session({
  store: new PgSession({
    pool: sessionPool,
    tableName: "session",
    createTableIfMissing: false, // table comes from our Prisma migration instead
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
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
  },
});

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

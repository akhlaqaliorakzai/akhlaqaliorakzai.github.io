import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db/prisma.js";
import { hashPassword } from "../src/utils/password.js";

export const app = createApp();

export const DEFAULT_PASSWORD = "Sup3rSecret!1";

/** Extracts a cookie's value from a supertest response's Set-Cookie header. */
function readCookie(res: { headers: Record<string, string | string[] | undefined> }, name: string): string | undefined {
  const raw = res.headers["set-cookie"];
  if (!raw) return undefined;
  const list = Array.isArray(raw) ? raw : [raw];
  const match = list.find((c: string) => c.startsWith(`${name}=`));
  if (!match) return undefined;
  return decodeURIComponent(match.split(";")[0].split("=")[1]);
}

/**
 * A supertest agent (persists cookies across calls, like a browser) plus a
 * fetched CSRF token to attach to mutating requests — mirrors exactly what
 * the real frontend does: GET something once, read the csrf_token cookie,
 * echo it back as a header on POST/PATCH/DELETE.
 */
export async function makeAgent() {
  const agent = request.agent(app);
  const res = await agent.get("/api/health");
  const csrfToken = readCookie(res, "csrf_token");
  if (!csrfToken) throw new Error("Test setup failed: no csrf_token cookie issued");
  return { agent, csrfToken };
}

interface RegisterOverrides {
  name?: string;
  email?: string;
  password?: string;
  countryRegion?: string;
  xProfileUrl?: string;
}

export async function registerCreatorViaHttp(overrides: RegisterOverrides = {}) {
  const { agent, csrfToken } = await makeAgent();
  const email = overrides.email ?? `creator-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

  const res = await agent
    .post("/api/auth/register")
    .set("X-CSRF-Token", csrfToken)
    .send({
      name: overrides.name ?? "Test Creator",
      email,
      password: overrides.password ?? DEFAULT_PASSWORD,
      countryRegion: overrides.countryRegion ?? "Canada",
      xProfileUrl: overrides.xProfileUrl ?? "https://x.com/testcreator",
    });

  return { agent, csrfToken, email, response: res };
}

/** Admins are never created over HTTP — mirrors the real bootstrap script. */
export async function createAdminDirectly(email?: string) {
  const resolvedEmail =
    email ?? `admin-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const passwordHash = await hashPassword(DEFAULT_PASSWORD);
  const user = await prisma.user.create({
    data: { email: resolvedEmail, passwordHash, role: "ADMIN" },
  });
  return { email: resolvedEmail, password: DEFAULT_PASSWORD, userId: user.id };
}

export async function loginViaHttp(email: string, password: string) {
  const { agent, csrfToken } = await makeAgent();
  const res = await agent.post("/api/auth/login").set("X-CSRF-Token", csrfToken).send({ email, password });
  return { agent, csrfToken, response: res };
}

export async function createBrandDirectly(email?: string, companyName = "Test Co") {
  const resolvedEmail =
    email ?? `brand-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const passwordHash = await hashPassword(DEFAULT_PASSWORD);
  const user = await prisma.user.create({
    data: {
      email: resolvedEmail,
      passwordHash,
      role: "BRAND",
      brandProfile: {
        create: { companyName, contactName: "Test Contact" },
      },
    },
    include: { brandProfile: true },
  });
  return {
    email: resolvedEmail,
    password: DEFAULT_PASSWORD,
    userId: user.id,
    brandProfileId: user.brandProfile!.id,
  };
}

export async function getCreatorProfileId(email: string): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    include: { creatorProfile: true },
  });
  return user.creatorProfile!.id;
}

/** Creates an ACTIVE campaign owned by `brandProfileId`, via direct DB writes (campaign creation itself is covered by its own admin-route tests). */
export async function createActiveCampaignDirectly(
  brandProfileId: string,
  adminUserId: string,
  overrides: { requiresBrandApproval?: boolean; applicationDeadline?: Date | null } = {},
) {
  return prisma.campaign.create({
    data: {
      brandId: brandProfileId,
      createdByUserId: adminUserId,
      title: `Test Campaign ${Date.now()}-${Math.random().toString(36).slice(2)}`,
      slug: `test-campaign-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      description: "A test campaign",
      objective: "Test objective",
      status: "ACTIVE",
      requiresBrandApproval: overrides.requiresBrandApproval ?? false,
      applicationDeadline: overrides.applicationDeadline,
    },
  });
}

import { describe, expect, it } from "vitest";
import {
  DEFAULT_PASSWORD,
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";

describe("creator registration", () => {
  it("registers successfully and starts a session", async () => {
    const { response } = await registerCreatorViaHttp();
    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe("CREATOR");
    expect(response.body.user.passwordHash).toBeUndefined();
  });

  it("rejects a duplicate email", async () => {
    const email = "duplicate@example.com";
    await registerCreatorViaHttp({ email });
    const { response } = await registerCreatorViaHttp({ email });
    expect(response.status).toBe(409);
  });

  it("rejects invalid registration input (weak password)", async () => {
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post("/api/auth/register")
      .set("X-CSRF-Token", csrfToken)
      .send({
        name: "Test",
        email: "weak@example.com",
        password: "short",
        countryRegion: "Canada",
        xProfileUrl: "https://x.com/test",
      });
    expect(res.status).toBe(400);
  });

  it("rejects invalid registration input (missing required X profile)", async () => {
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post("/api/auth/register")
      .set("X-CSRF-Token", csrfToken)
      .send({
        name: "Test",
        email: "nox@example.com",
        password: DEFAULT_PASSWORD,
        countryRegion: "Canada",
      });
    expect(res.status).toBe(400);
  });

  it("rejects an X profile URL that isn't a valid URL (present but malformed)", async () => {
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post("/api/auth/register")
      .set("X-CSRF-Token", csrfToken)
      .send({
        name: "Test",
        email: "badxurl@example.com",
        password: DEFAULT_PASSWORD,
        countryRegion: "Canada",
        xProfileUrl: "not-a-url",
      });
    expect(res.status).toBe(400);

    const user = await loginViaHttp("badxurl@example.com", DEFAULT_PASSWORD);
    expect(user.response.status).toBe(401); // never created
  });

  it("registers successfully with a valid X profile URL", async () => {
    const { response } = await registerCreatorViaHttp({ xProfileUrl: "https://x.com/avalidhandle" });
    expect(response.status).toBe(201);
  });
});

describe("login / logout / session", () => {
  it("logs in with correct credentials", async () => {
    const { email } = await registerCreatorViaHttp();
    const { response } = await loginViaHttp(email, DEFAULT_PASSWORD);
    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(email);
  });

  it("rejects an incorrect password", async () => {
    const { email } = await registerCreatorViaHttp();
    const { response } = await loginViaHttp(email, "WrongPassword1");
    expect(response.status).toBe(401);
  });

  it("rejects login for an email that was never registered", async () => {
    const { response } = await loginViaHttp("nobody@example.com", DEFAULT_PASSWORD);
    expect(response.status).toBe(401);
  });

  it("persists the session across requests (survives a fresh /me call)", async () => {
    const { agent } = await registerCreatorViaHttp();
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe("CREATOR");
  });

  it("rejects /me without any session", async () => {
    const { agent } = await makeAgent();
    const res = await agent.get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("logs out successfully and denies access to /me afterward", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();

    const logoutRes = await agent.post("/api/auth/logout").set("X-CSRF-Token", csrfToken);
    expect(logoutRes.status).toBe(200);

    const meAfter = await agent.get("/api/auth/me");
    expect(meAfter.status).toBe(401);
  });
});

describe("GET /api/auth/me: onboardingComplete", () => {
  it("is true for a password-registered creator (already has country + X at creation time)", async () => {
    const { agent } = await registerCreatorViaHttp();
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.onboardingComplete).toBe(true);
  });

  it("is null for a brand (the concept doesn't apply)", async () => {
    const brand = await createBrandDirectly();
    const { agent } = await loginViaHttp(brand.email, brand.password);
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.onboardingComplete).toBeNull();
  });

  it("is null for an admin (the concept doesn't apply)", async () => {
    const admin = await createAdminDirectly();
    const { agent } = await loginViaHttp(admin.email, admin.password);
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.onboardingComplete).toBeNull();
  });
});

describe("CSRF protection", () => {
  it("rejects a state-changing request with no CSRF header", async () => {
    const { agent } = await makeAgent();
    const res = await agent.post("/api/auth/login").send({ email: "a@b.com", password: "x" });
    expect(res.status).toBe(403);
  });

  it("rejects a state-changing request with a mismatched CSRF header", async () => {
    const { agent } = await makeAgent();
    const res = await agent
      .post("/api/auth/login")
      .set("X-CSRF-Token", "not-the-real-token")
      .send({ email: "a@b.com", password: "x" });
    expect(res.status).toBe(403);
  });
});

import { describe, expect, it } from "vitest";
import {
  createAdminDirectly,
  createBrandDirectly,
  loginViaHttp,
  makeAgent,
  registerCreatorViaHttp,
} from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

describe("creator social accounts: ownership & validation", () => {
  it("lets a creator add and update their own social account profile links", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();

    const add = await agent
      .put("/api/creators/me/social-accounts/INSTAGRAM")
      .set("X-CSRF-Token", csrfToken)
      .send({ profileUrl: "https://instagram.com/testcreator" });
    expect(add.status).toBe(200);
    expect(add.body.account.platform).toBe("INSTAGRAM");
    expect(add.body.account.status).toBe("PROFILE_SUBMITTED");
    expect(add.body.account.isRequired).toBe(false);

    const update = await agent
      .put("/api/creators/me/social-accounts/INSTAGRAM")
      .set("X-CSRF-Token", csrfToken)
      .send({ profileUrl: "https://instagram.com/updatedhandle" });
    expect(update.status).toBe(200);
    expect(update.body.account.profileUrl).toBe("https://instagram.com/updatedhandle");

    // Upserting the same platform twice never creates a second row.
    const list = await agent.get("/api/creators/me/social-accounts");
    const instagramRows = list.body.accounts.filter((a: { platform: string }) => a.platform === "INSTAGRAM");
    expect(instagramRows).toHaveLength(1);
  });

  it("marks the X account isRequired=true (registration already created it)", async () => {
    const { agent } = await registerCreatorViaHttp();
    const list = await agent.get("/api/creators/me/social-accounts");
    const x = list.body.accounts.find((a: { platform: string }) => a.platform === "X");
    expect(x?.isRequired).toBe(true);
  });

  it("rejects an invalid profile URL", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .put("/api/creators/me/social-accounts/YOUTUBE")
      .set("X-CSRF-Token", csrfToken)
      .send({ profileUrl: "not-a-url" });
    expect(res.status).toBe(400);
  });

  it("rejects an unknown platform in the URL param", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .put("/api/creators/me/social-accounts/TIKTOK")
      .set("X-CSRF-Token", csrfToken)
      .send({ profileUrl: "https://tiktok.com/@someone" });
    expect(res.status).toBe(400);
  });

  it("a creator's own social accounts are never visible to a different creator", async () => {
    const creatorA = await registerCreatorViaHttp();
    await creatorA.agent
      .put("/api/creators/me/social-accounts/YOUTUBE")
      .set("X-CSRF-Token", creatorA.csrfToken)
      .send({ profileUrl: "https://youtube.com/@creatora" });

    const creatorB = await registerCreatorViaHttp();
    const listB = await creatorB.agent.get("/api/creators/me/social-accounts");
    expect(listB.body.accounts.some((a: { profileUrl: string }) => a.profileUrl.includes("creatora"))).toBe(false);
  });

  it("reports onboardingComplete based on countryRegion + X profile presence", async () => {
    const { agent } = await registerCreatorViaHttp();
    const me = await agent.get("/api/creators/me");
    // Password registration already requires both countryRegion and an X profile up front.
    expect(me.body.onboardingComplete).toBe(true);
  });
});

describe("GET/PATCH /api/creators/me: statistics history regression", () => {
  // Confirmed audit finding: GET/PATCH /api/creators/me used a shallow
  // `socialAccounts: true` include, so a returning creator's previously
  // submitted (pending/rejected/approved) statistics never appeared on
  // their Profile page — only whatever they submitted in the *current*
  // browser session did. Fixed by nesting metricSubmissions via the same
  // SOCIAL_ACCOUNT_METRICS_INCLUDE already used by /me/social-accounts.

  it("includes a previously submitted (pending) metric submission when fetching the profile", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 777 });

    const me = await agent.get("/api/creators/me");
    expect(me.status).toBe(200);
    const x = me.body.profile.socialAccounts.find((a: { platform: string }) => a.platform === "X");
    expect(x.metricSubmissions).toHaveLength(1);
    expect(x.metricSubmissions[0].status).toBe("PENDING");
    expect(x.metricSubmissions[0].followerCount).toBe(777);
  });

  it("includes a rejected submission in the profile's history, not just pending/approved ones", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const submit = await agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 1000 });

    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);
    await adminLogin.agent
      .post(`/api/admin/social-metrics/${submit.body.submission.id}/review`)
      .set("X-CSRF-Token", adminLogin.csrfToken)
      .send({ decision: "REJECTED", reviewNote: "Doesn't match" });

    const me = await agent.get("/api/creators/me");
    const x = me.body.profile.socialAccounts.find((a: { platform: string }) => a.platform === "X");
    expect(x.metricSubmissions).toHaveLength(1);
    expect(x.metricSubmissions[0].status).toBe("REJECTED");
    expect(x.metricSubmissions[0].reviewNote).toBe("Doesn't match");
  });

  it("includes an approved submission too, and still reflects it after an unrelated profile edit (PATCH /me)", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const submit = await agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 2000 });

    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);
    await adminLogin.agent
      .post(`/api/admin/social-metrics/${submit.body.submission.id}/review`)
      .set("X-CSRF-Token", adminLogin.csrfToken)
      .send({ decision: "APPROVED" });

    const patched = await agent
      .patch("/api/creators/me")
      .set("X-CSRF-Token", csrfToken)
      .send({ bio: "Updated bio" });
    expect(patched.status).toBe(200);
    const xFromPatch = patched.body.profile.socialAccounts.find((a: { platform: string }) => a.platform === "X");
    expect(xFromPatch.metricSubmissions).toHaveLength(1);
    expect(xFromPatch.metricSubmissions[0].status).toBe("APPROVED");
  });

  it("never includes another creator's submission history on /me", async () => {
    const creatorA = await registerCreatorViaHttp();
    await creatorA.agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", creatorA.csrfToken)
      .send({ followerCount: 42 });

    const creatorB = await registerCreatorViaHttp();
    const meB = await creatorB.agent.get("/api/creators/me");
    const xB = meB.body.profile.socialAccounts.find((a: { platform: string }) => a.platform === "X");
    expect(xB.metricSubmissions).toHaveLength(0);
  });

  it("returns a correct empty array (not null/undefined) for an account with no submissions", async () => {
    const { agent } = await registerCreatorViaHttp();
    const me = await agent.get("/api/creators/me");
    const x = me.body.profile.socialAccounts.find((a: { platform: string }) => a.platform === "X");
    expect(Array.isArray(x.metricSubmissions)).toBe(true);
    expect(x.metricSubmissions).toHaveLength(0);
  });
});

describe("creator manual statistics submission", () => {
  it("requires a social account to exist for the platform before submitting statistics", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/creators/me/social-accounts/YOUTUBE/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 1000 });
    expect(res.status).toBe(404);
  });

  it("creates a PENDING, SELF_REPORTED submission — never auto-approved, never API_VERIFIED", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 1200, followingCount: 300, postCount: 42 });

    expect(res.status).toBe(201);
    expect(res.body.submission.status).toBe("PENDING");
    expect(res.body.submission.source).toBe("SELF_REPORTED");
  });

  it("rejects a submission with no statistics at all", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({});
    expect(res.status).toBe(400);
  });

  it("preserves full submission history, including after rejection", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 100 });
    await agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 200 });

    const history = await agent.get("/api/creators/me/social-accounts/X/metrics");
    expect(history.body.submissions).toHaveLength(2);
  });

  it("never exposes a metrics endpoint that lets a creator see another creator's submissions", async () => {
    const creatorA = await registerCreatorViaHttp();
    await creatorA.agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", creatorA.csrfToken)
      .send({ followerCount: 999 });

    const creatorB = await registerCreatorViaHttp();
    const historyB = await creatorB.agent.get("/api/creators/me/social-accounts/X/metrics");
    expect(historyB.body.submissions).toHaveLength(0);
  });
});

describe("admin review of social metric submissions", () => {
  async function submitAsCreator() {
    const creator = await registerCreatorViaHttp();
    const submit = await creator.agent
      .post("/api/creators/me/social-accounts/X/metrics")
      .set("X-CSRF-Token", creator.csrfToken)
      .send({ followerCount: 5000, evidenceUrl: "https://example.com/screenshot.png" });
    return { creator, submissionId: submit.body.submission.id as string };
  }

  it("lets an admin approve a submission, which marks the social account SELF_REPORTED", async () => {
    const { creator, submissionId } = await submitAsCreator();
    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);

    const review = await adminLogin.agent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", adminLogin.csrfToken)
      .send({ decision: "APPROVED", reviewNote: "Looks right" });

    expect(review.status).toBe(200);
    expect(review.body.submission.status).toBe("APPROVED");
    expect(review.body.submission.source).toBe("SELF_REPORTED"); // approval never promotes source to API_VERIFIED

    const accounts = await creator.agent.get("/api/creators/me/social-accounts");
    const x = accounts.body.accounts.find((a: { platform: string }) => a.platform === "X");
    expect(x.status).toBe("SELF_REPORTED");

    const latest = await creator.agent.get("/api/creators/me/metrics");
    const xMetrics = latest.body.metrics.find((m: { platform: string }) => m.platform === "X");
    expect(xMetrics.latestApproved.id).toBe(submissionId);
  });

  it("lets an admin reject a submission with a note, and the rejection is preserved in history", async () => {
    const { submissionId } = await submitAsCreator();
    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);

    const review = await adminLogin.agent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", adminLogin.csrfToken)
      .send({ decision: "REJECTED", reviewNote: "Numbers don't match the profile" });

    expect(review.status).toBe(200);
    expect(review.body.submission.status).toBe("REJECTED");

    const stored = await prisma.socialMetricSubmission.findUniqueOrThrow({ where: { id: submissionId } });
    expect(stored.reviewNote).toBe("Numbers don't match the profile");
    expect(stored.status).toBe("REJECTED");
  });

  it("rejects reviewing the same submission twice", async () => {
    const { submissionId } = await submitAsCreator();
    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);

    await adminLogin.agent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", adminLogin.csrfToken)
      .send({ decision: "APPROVED" });

    const second = await adminLogin.agent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", adminLogin.csrfToken)
      .send({ decision: "REJECTED" });

    expect(second.status).toBe(409);
  });

  it("rejects a Creator trying to approve/reject submissions (admin-only)", async () => {
    const { creator, submissionId } = await submitAsCreator();
    const res = await creator.agent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", creator.csrfToken)
      .send({ decision: "APPROVED" });
    expect(res.status).toBe(403);
  });

  it("rejects a Brand trying to approve/reject submissions (admin-only)", async () => {
    const { submissionId } = await submitAsCreator();
    const brand = await createBrandDirectly();
    const brandLogin = await loginViaHttp(brand.email, brand.password);

    const res = await brandLogin.agent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", brandLogin.csrfToken)
      .send({ decision: "APPROVED" });
    expect(res.status).toBe(403);
  });

  it("rejects an unauthenticated review attempt", async () => {
    const { submissionId } = await submitAsCreator();
    const { agent, csrfToken } = await makeAgent();
    const res = await agent
      .post(`/api/admin/social-metrics/${submissionId}/review`)
      .set("X-CSRF-Token", csrfToken)
      .send({ decision: "APPROVED" });
    expect(res.status).toBe(401);
  });

  it("lets an admin list and filter submissions by status", async () => {
    await submitAsCreator();
    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);

    const pending = await adminLogin.agent.get("/api/admin/social-metrics?status=PENDING");
    expect(pending.status).toBe(200);
    expect(pending.body.items.length).toBeGreaterThanOrEqual(1);
    expect(pending.body.items[0].socialAccount.creatorProfile.displayName).toBeDefined();
  });
});

describe("GET /api/admin/social-metrics: platform filter (regression — previously silently dropped by the query schema)", () => {
  async function submitMetricsForPlatform(platform: "X" | "INSTAGRAM" | "YOUTUBE") {
    const creator = await registerCreatorViaHttp();
    // X exists automatically from registration (see registerCreatorViaHttp's
    // default xProfileUrl); every other platform needs its account created
    // first, same as "requires a social account to exist... before
    // submitting statistics" above.
    if (platform !== "X") {
      await creator.agent
        .put(`/api/creators/me/social-accounts/${platform}`)
        .set("X-CSRF-Token", creator.csrfToken)
        .send({ profileUrl: `https://example.com/${platform.toLowerCase()}-profile` });
    }
    const submit = await creator.agent
      .post(`/api/creators/me/social-accounts/${platform}/metrics`)
      .set("X-CSRF-Token", creator.csrfToken)
      .send({ followerCount: 1000 });
    return { creator, submissionId: submit.body.submission.id as string };
  }

  it("returns only submissions belonging to the selected platform", async () => {
    const instagram = await submitMetricsForPlatform("INSTAGRAM");
    const youtube = await submitMetricsForPlatform("YOUTUBE");
    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);

    const res = await adminLogin.agent.get("/api/admin/social-metrics?platform=INSTAGRAM&pageSize=50");

    expect(res.status).toBe(200);
    expect(res.body.items.some((i: { id: string }) => i.id === instagram.submissionId)).toBe(true);
    expect(res.body.items.some((i: { id: string }) => i.id === youtube.submissionId)).toBe(false);
    for (const item of res.body.items) {
      expect(item.socialAccount.platform).toBe("INSTAGRAM");
    }
  });

  it("combines the platform filter with the status filter", async () => {
    const instagram = await submitMetricsForPlatform("INSTAGRAM");
    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);

    // Approve it, so it no longer matches status=PENDING.
    await adminLogin.agent
      .post(`/api/admin/social-metrics/${instagram.submissionId}/review`)
      .set("X-CSRF-Token", adminLogin.csrfToken)
      .send({ decision: "APPROVED" });

    const stillPending = await adminLogin.agent.get(
      "/api/admin/social-metrics?platform=INSTAGRAM&status=PENDING&pageSize=50",
    );
    expect(stillPending.status).toBe(200);
    expect(stillPending.body.items.some((i: { id: string }) => i.id === instagram.submissionId)).toBe(false);

    const approved = await adminLogin.agent.get(
      "/api/admin/social-metrics?platform=INSTAGRAM&status=APPROVED&pageSize=50",
    );
    expect(approved.status).toBe(200);
    expect(approved.body.items.some((i: { id: string }) => i.id === instagram.submissionId)).toBe(true);
    for (const item of approved.body.items) {
      expect(item.socialAccount.platform).toBe("INSTAGRAM");
      expect(item.status).toBe("APPROVED");
    }
  });

  it("rejects an invalid platform value with 400 rather than silently ignoring it", async () => {
    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);

    const res = await adminLogin.agent.get("/api/admin/social-metrics?platform=NOT_A_REAL_PLATFORM");
    expect(res.status).toBe(400);
  });

  it("omitting the platform parameter retains prior behavior (every platform included)", async () => {
    const instagram = await submitMetricsForPlatform("INSTAGRAM");
    const youtube = await submitMetricsForPlatform("YOUTUBE");
    const admin = await createAdminDirectly();
    const adminLogin = await loginViaHttp(admin.email, admin.password);

    const res = await adminLogin.agent.get("/api/admin/social-metrics?pageSize=50");

    expect(res.status).toBe(200);
    expect(res.body.items.some((i: { id: string }) => i.id === instagram.submissionId)).toBe(true);
    expect(res.body.items.some((i: { id: string }) => i.id === youtube.submissionId)).toBe(true);
  });
});

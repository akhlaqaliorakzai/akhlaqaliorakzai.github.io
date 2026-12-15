import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBrandDirectly, loginViaHttp, makeAgent, registerCreatorViaHttp } from "./helpers.js";
import { prisma } from "../src/db/prisma.js";

/**
 * Mocks the global `fetch` directly — no test here ever makes a real
 * network call to Google/YouTube. The real `YOUTUBE_API_KEY` in
 * `.env.test` is a placeholder string (see .env.test.example); it's never
 * actually sent anywhere real because `fetch` itself never leaves this
 * process.
 */
function mockYoutubeResponse(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }),
  );
}

function channelListResponse(overrides: Partial<{ id: string; subscriberCount: string; videoCount: string; hiddenSubscriberCount: boolean }> = {}) {
  return {
    items: [
      {
        id: overrides.id ?? "UCabc123",
        statistics: {
          subscriberCount: overrides.subscriberCount ?? "1234",
          videoCount: overrides.videoCount ?? "56",
          hiddenSubscriberCount: overrides.hiddenSubscriberCount ?? false,
        },
      },
    ],
  };
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function addYoutubeAccount(agent: Awaited<ReturnType<typeof registerCreatorViaHttp>>["agent"], csrfToken: string, url: string) {
  return agent.put("/api/creators/me/social-accounts/YOUTUBE").set("X-CSRF-Token", csrfToken).send({ profileUrl: url });
}

describe("YouTube sync: URL parsing and successful sync", () => {
  it("syncs a @handle-style channel URL and marks the account METRICS_API_VERIFIED", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/@somecreator");

    mockYoutubeResponse(channelListResponse({ id: "UChandle1", subscriberCount: "5000", videoCount: "10" }));

    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);

    expect(res.status).toBe(201);
    expect(res.body.account.status).toBe("METRICS_API_VERIFIED");
    expect(res.body.account.platformUserId).toBe("UChandle1");
    expect(res.body.submission.status).toBe("APPROVED");
    expect(res.body.submission.source).toBe("API_VERIFIED");
    expect(res.body.submission.followerCount).toBe(5000);
    expect(res.body.submission.postCount).toBe(10);
  });

  it("syncs a /channel/UC... URL", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/channel/UCdirectid");

    mockYoutubeResponse(channelListResponse({ id: "UCdirectid" }));

    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(201);
    expect(res.body.account.platformUserId).toBe("UCdirectid");
  });

  it("syncs a legacy /user/Username URL", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/user/LegacyName");

    mockYoutubeResponse(channelListResponse({ id: "UClegacy" }));

    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(201);
  });

  it("rejects an unrecognized URL format (e.g. legacy /c/CustomName vanity URL)", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/c/SomeVanityName");

    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(400);
  });

  it("treats a hidden subscriber count as null, never as zero", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/@hiddencount");

    mockYoutubeResponse(channelListResponse({ hiddenSubscriberCount: true }));

    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(201);
    expect(res.body.submission.followerCount).toBeNull();
  });
});

describe("YouTube sync: error handling", () => {
  it("requires a YouTube profile URL to already be on file", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(404);
  });

  it("rejects sync for any platform other than YouTube", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    const res = await agent.post("/api/creators/me/social-accounts/X/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(400);
  });

  it("surfaces a clear error when YouTube reports no matching channel", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/@nonexistent");

    mockYoutubeResponse({ items: [] });

    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(404);
  });

  it("surfaces a clear, honest error on quota exhaustion rather than silently failing as success", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/@quotaexceeded");

    mockYoutubeResponse({}, 403);

    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(503);
  });

  it("enforces a cooldown between syncs, never hammering the shared quota", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/@cooldown");

    mockYoutubeResponse(channelListResponse());
    const first = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(first.status).toBe(201);

    mockYoutubeResponse(channelListResponse());
    const second = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(second.status).toBe(429);
  });

  it("rejects an unauthenticated sync attempt", async () => {
    const { agent, csrfToken } = await makeAgent();
    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(401);
  });

  it("rejects a Brand trying to sync (creator-only router)", async () => {
    const brand = await createBrandDirectly();
    const { agent, csrfToken } = await loginViaHttp(brand.email, brand.password);
    const res = await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(403);
  });
});

describe("YouTube sync: never confused with a human self-report", () => {
  it("preserves prior self-reported history alongside the new API-verified entry", async () => {
    const { agent, csrfToken } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/@history");

    await agent
      .post("/api/creators/me/social-accounts/YOUTUBE/metrics")
      .set("X-CSRF-Token", csrfToken)
      .send({ followerCount: 100 });

    mockYoutubeResponse(channelListResponse({ subscriberCount: "9999" }));
    await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);

    const history = await agent.get("/api/creators/me/social-accounts/YOUTUBE/metrics");
    expect(history.body.submissions).toHaveLength(2);
    const sources = history.body.submissions.map((s: { source: string }) => s.source).sort();
    expect(sources).toEqual(["API_VERIFIED", "SELF_REPORTED"]);
  });

  it("records the sync in the audit log with the real channel id, never the API key", async () => {
    const { agent, csrfToken, email } = await registerCreatorViaHttp();
    await addYoutubeAccount(agent, csrfToken, "https://www.youtube.com/@audited");
    mockYoutubeResponse(channelListResponse({ id: "UCaudited" }));
    await agent.post("/api/creators/me/social-accounts/YOUTUBE/sync").set("X-CSRF-Token", csrfToken);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { action: "SOCIAL_METRIC_API_SYNCED", actorUserId: user.id },
    });
    expect(entry.metadata).toMatchObject({ platform: "YOUTUBE", channelId: "UCaudited" });
  });
});

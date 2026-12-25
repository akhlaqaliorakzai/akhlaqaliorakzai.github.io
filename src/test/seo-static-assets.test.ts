import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const robotsTxt = readFileSync(path.join(ROOT, "public/robots.txt"), "utf-8");
const sitemapXml = readFileSync(path.join(ROOT, "public/sitemap.xml"), "utf-8");

const disallowedPaths = [...robotsTxt.matchAll(/^Disallow:\s*(\S+)/gm)].map((m) => m[1]);

function isBlockedBy(route: string) {
  return disallowedPaths.some((disallowed) => route === disallowed || route.startsWith(disallowed));
}

describe("public/robots.txt", () => {
  it("does not block any of the genuinely indexable public routes", () => {
    for (const route of ["/", "/start-campaign", "/tracking"]) {
      expect(isBlockedBy(route)).toBe(false);
    }
  });

  it("does not block the noindex-but-follow routes either (so 'follow' can actually happen)", () => {
    for (const route of ["/projects", "/creators", "/login", "/join"]) {
      expect(isBlockedBy(route)).toBe(false);
    }
  });

  // Task 44.1 correction: `/app/` and `/accept-invite/` are deliberately no
  // longer disallowed here. Combining `Disallow` with a `noindex` meta tag
  // on the same route is a known SEO pitfall — a disallowed URL can't be
  // crawled at all, so a crawler never even sees the `noindex` directive,
  // and (on some engines) the bare URL can still surface in results with
  // no description instead of being reliably excluded. Keeping the entire
  // site crawlable and relying only on each route's real `noindex,
  // nofollow` meta tag (see route-guard.test.tsx's "AppLayout: SEO
  // metadata" block and accept-invite-page.test.tsx's SEO block) is the
  // correct, single mechanism for actually keeping these out of search
  // results — robots.txt was never a privacy/security boundary for them
  // either way; that's real authentication and a one-time token.
  it("does not disallow /app/ or /accept-invite/ — their exclusion from search results is handled entirely by route-level noindex,nofollow meta tags, not robots.txt", () => {
    for (const route of ["/app/", "/app/admin", "/accept-invite/", "/accept-invite/some-token"]) {
      expect(isBlockedBy(route)).toBe(false);
    }
    expect(robotsTxt).not.toMatch(/Disallow:/);
  });

  it("allows the entire site, with no Disallow directives at all", () => {
    expect(robotsTxt).toMatch(/^Allow:\s*\/\s*$/m);
  });

  it("references the sitemap using the verified production origin", () => {
    expect(robotsTxt).toMatch(/Sitemap:\s*https:\/\/akhlaqaliorakzai\.github\.io\/sitemap\.xml/);
  });
});

describe("public/sitemap.xml", () => {
  it("contains only the intended, genuinely indexable public routes", () => {
    const locs = [...sitemapXml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs.sort()).toEqual(
      [
        "https://akhlaqaliorakzai.github.io/",
        "https://akhlaqaliorakzai.github.io/start-campaign",
        "https://akhlaqaliorakzai.github.io/tracking",
      ].sort(),
    );
  });

  it("excludes empty directories, auth routes, and any tokenized/private route", () => {
    for (const excluded of ["/projects", "/creators", "/login", "/join", "/accept-invite", "/app"]) {
      expect(sitemapXml).not.toContain(excluded);
    }
  });

  it("never invents a <lastmod> date", () => {
    expect(sitemapXml).not.toContain("<lastmod>");
  });
});

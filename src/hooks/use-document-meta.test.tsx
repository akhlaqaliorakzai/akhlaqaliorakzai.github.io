import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useDocumentMeta } from "./use-document-meta";

function getManaged(selector: string) {
  return document.head.querySelectorAll(`${selector}[data-seo-managed]`);
}

function Page({
  title,
  description,
  robots,
  canonicalPath,
  openGraph,
}: Parameters<typeof useDocumentMeta>[0]) {
  useDocumentMeta({ title, description, robots, canonicalPath, openGraph });
  return <div>page content</div>;
}

afterEach(() => {
  // These tags are genuinely global (document.head), so clean up between
  // tests the same way a real navigation away from the app would.
  document.querySelectorAll("[data-seo-managed]").forEach((el) => el.remove());
});

describe("useDocumentMeta: basic fields", () => {
  it("sets document.title, meta description, and meta robots", () => {
    render(<Page title="Example — Creator League" description="An example description." robots="index, follow" />);

    expect(document.title).toBe("Example — Creator League");
    expect(document.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "An example description.",
    );
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("index, follow");
  });

  it("defaults robots to 'index, follow' when not specified", () => {
    render(<Page title="T" description="D" />);
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("index, follow");
  });
});

describe("useDocumentMeta: canonical and Open Graph", () => {
  it("adds a canonical link and Open Graph/Twitter tags when canonicalPath + openGraph are both set", () => {
    render(
      <Page
        title="Start a Campaign — Creator League"
        description="Tell us about your campaign."
        canonicalPath="/start-campaign"
        openGraph={true}
      />,
    );

    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://akhlaqaliorakzai.github.io/start-campaign",
    );
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute("content")).toBe(
      "Start a Campaign — Creator League",
    );
    expect(document.querySelector('meta[property="og:url"]')?.getAttribute("content")).toBe(
      "https://akhlaqaliorakzai.github.io/start-campaign",
    );
    expect(document.querySelector('meta[property="og:type"]')?.getAttribute("content")).toBe("website");
    expect(document.querySelector('meta[name="twitter:card"]')?.getAttribute("content")).toBe("summary_large_image");
  });

  it("renders the Builder banner as og:image/twitter:image with its real dimensions", () => {
    render(
      <Page title="T" description="D" canonicalPath="/" openGraph={true} />,
    );
    const expectedImageUrl = "https://akhlaqaliorakzai.github.io/brand/builder-x-banner.jpeg";
    expect(document.querySelector('meta[property="og:image"]')?.getAttribute("content")).toBe(expectedImageUrl);
    expect(document.querySelector('meta[property="og:image:width"]')?.getAttribute("content")).toBe("1500");
    expect(document.querySelector('meta[property="og:image:height"]')?.getAttribute("content")).toBe("500");
    expect(document.querySelector('meta[name="twitter:image"]')?.getAttribute("content")).toBe(expectedImageUrl);
  });

  it("omits canonical and Open Graph entirely for a noindex page (canonicalPath not provided)", () => {
    render(<Page title="Sign in — Creator League" description="Sign in." robots="noindex, follow" />);

    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:title"]')).toBeNull();
    expect(document.querySelector('meta[name="twitter:card"]')).toBeNull();
  });

  it("omits Open Graph even when a canonicalPath is given but openGraph is false/omitted", () => {
    render(<Page title="Projects" description="D" canonicalPath="/projects" robots="noindex, follow" />);
    // Canonical is present (caller explicitly asked for one)...
    expect(document.querySelector('link[rel="canonical"]')).not.toBeNull();
    // ...but no social-sharing tags, since openGraph wasn't requested.
    expect(document.querySelector('meta[property="og:title"]')).toBeNull();
  });
});

describe("useDocumentMeta: no duplicate tags across navigation", () => {
  function Harness() {
    const [route, setRoute] = useState<"home" | "tracking">("home");
    return (
      <div>
        <button onClick={() => setRoute("tracking")}>go to tracking</button>
        {route === "home" ? (
          <Page title="Home" description="Home description" canonicalPath="/" openGraph={true} />
        ) : (
          <Page title="Tracking" description="Tracking description" canonicalPath="/tracking" openGraph={true} />
        )}
      </div>
    );
  }

  it("updates the same managed tags in place when simulating a route change, never duplicating them", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(document.title).toBe("Home");
    expect(getManaged('meta[name="description"]')).toHaveLength(1);
    expect(getManaged('link[rel="canonical"]')).toHaveLength(1);
    expect(getManaged('meta[property="og:title"]')).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "go to tracking" }));

    expect(document.title).toBe("Tracking");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://akhlaqaliorakzai.github.io/tracking",
    );
    // Still exactly one of each managed tag — not two.
    expect(getManaged('meta[name="description"]')).toHaveLength(1);
    expect(getManaged('meta[name="robots"]')).toHaveLength(1);
    expect(getManaged('link[rel="canonical"]')).toHaveLength(1);
    expect(getManaged('meta[property="og:title"]')).toHaveLength(1);
    expect(getManaged('meta[property="og:description"]')).toHaveLength(1);
    expect(getManaged('meta[property="og:url"]')).toHaveLength(1);
    expect(getManaged('meta[name="twitter:card"]')).toHaveLength(1);
  });

  it("removes the canonical/Open Graph tags (rather than leaving stale ones) when navigating from an indexable page to a noindex one", async () => {
    function ToggleHarness() {
      const [indexable, setIndexable] = useState(true);
      return (
        <div>
          <button onClick={() => setIndexable(false)}>go to noindex page</button>
          {indexable ? (
            <Page title="Home" description="D" canonicalPath="/" openGraph={true} />
          ) : (
            <Page title="Login" description="D" robots="noindex, follow" />
          )}
        </div>
      );
    }

    const user = userEvent.setup();
    render(<ToggleHarness />);
    expect(document.querySelector('link[rel="canonical"]')).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "go to noindex page" }));

    expect(document.title).toBe("Login");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, follow");
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:title"]')).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TrackingPage from "./tracking-page";

function renderPage() {
  return render(
    <MemoryRouter>
      <TrackingPage />
    </MemoryRouter>,
  );
}

describe("TrackingPage: initial-launch data integrity", () => {
  it("renders an explanatory page with no fabricated campaign numbers", () => {
    renderPage();

    expect(screen.getByText("What campaign tracking actually covers")).toBeInTheDocument();
    // None of the fabricated figures from the removed mock dashboard appear.
    expect(screen.queryByText(/\$320,000|\$184,500/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nova Chen|Kai Alvarez|Mira Okafor/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cortex Labs explainer/i)).not.toBeInTheDocument();
  });

  it("never labels the page content as a live dashboard", () => {
    renderPage();

    expect(screen.queryByText(/live campaign scorecard/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/updated as approvals move through the workspace/i)).not.toBeInTheDocument();
  });

  it("explicitly distinguishes what happens in the authenticated portals from what's public today", () => {
    renderPage();

    expect(screen.getByText("What creators see")).toBeInTheDocument();
    expect(screen.getByText("What brands see")).toBeInTheDocument();
    expect(screen.getByText(/no public, campaign-wide live dashboard today/i)).toBeInTheDocument();
  });
});

describe("TrackingPage: SEO metadata (Task 44)", () => {
  it("is indexable, with a canonical URL and a description that doesn't imply a live public dashboard", () => {
    renderPage();

    expect(document.title).toBe("Campaign Tracking — Creator League");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("index, follow");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://akhlaqaliorakzai.github.io/tracking",
    );
    const description = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
    expect(description).toMatch(/no public, campaign-wide live dashboard/i);
  });
});

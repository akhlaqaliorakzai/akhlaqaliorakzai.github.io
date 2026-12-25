import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import HomePage from "./home-page";

function renderPage() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

function renderPageWithRoutes() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/join" element={<div>Join route reached</div>} />
        <Route path="/start-campaign" element={<div>Start-campaign route reached</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HomePage: renders without crashing", () => {
  it("renders every section", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: /run creator campaigns/i })).toBeInTheDocument();
    expect(screen.getByText("The work behind every campaign")).toBeInTheDocument();
    expect(screen.getByText("Great campaigns start with great creators")).toBeInTheDocument();
    expect(screen.getByText("What campaign tracking actually covers")).toBeInTheDocument();
    expect(screen.getByText("Let's find the right approach for your campaign")).toBeInTheDocument();
    expect(screen.getByText("Everything you were about to ask")).toBeInTheDocument();
    expect(screen.getByText("Tell us what you're building")).toBeInTheDocument();
  });
});

describe("HomePage: Task 46 consolidation — Projects, Creators, Pricing sections", () => {
  it("the Projects section explains the campaign-listing process without a duplicate CTA", () => {
    renderPage();

    expect(
      screen.getByText(
        "Creator League brings brands and creators together to coordinate campaign briefs, content creation, submissions, and approvals.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Submit a brief")).toBeInTheDocument();
  });

  it("the Creators section explains real functionality and its 'Join as a Creator' CTA targets /join", () => {
    renderPage();

    expect(
      screen.getByText(
        "Creator League gives creators a place to discover campaign opportunities, apply to participate, submit their work, and follow review and payment-status updates.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /join as a creator/i })).toBeInTheDocument();
  });

  it("the Pricing section makes no commercial commitment and links 'Discuss Your Campaign' to /start-campaign", () => {
    renderPage();

    expect(screen.getByText("Campaign pricing")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Every campaign starts with understanding what the brand wants to achieve. Get in touch with Creator League to discuss your campaign requirements.",
      ),
    ).toBeInTheDocument();
    const cta = screen.getByRole("button", { name: "Discuss Your Campaign" });
    expect(cta).toBeInTheDocument();

    // No reintroduced commercial claims, in either direction.
    expect(screen.queryByText(/commission/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/subscription/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/management fee/i)).not.toBeInTheDocument();
  });

  it("the Creators section's CTA actually navigates to /join", async () => {
    const user = userEvent.setup();
    renderPageWithRoutes();

    await user.click(screen.getByRole("button", { name: /join as a creator/i }));
    expect(await screen.findByText("Join route reached")).toBeInTheDocument();
  });

  it("the Pricing section's CTA actually navigates to /start-campaign", async () => {
    const user = userEvent.setup();
    renderPageWithRoutes();

    await user.click(screen.getByRole("button", { name: "Discuss Your Campaign" }));
    expect(await screen.findByText("Start-campaign route reached")).toBeInTheDocument();
  });

  it("never reintroduces the old fixed pricing tiers", () => {
    renderPage();

    expect(screen.queryByText("Scout")).not.toBeInTheDocument();
    expect(screen.queryByText("Pro")).not.toBeInTheDocument();
    expect(screen.queryByText("Agency")).not.toBeInTheDocument();
    expect(screen.queryByText("$499")).not.toBeInTheDocument();
    expect(screen.queryByText(/\$0\b/)).not.toBeInTheDocument();
  });
});

describe("HomePage: Task 49 Brands section and navigation polish", () => {
  it("renders the new Brands section with its real journey copy, not a duplicate of the Creators section", () => {
    renderPage();

    expect(screen.getByText("Turn your campaign ideas into creator partnerships.")).toBeInTheDocument();
    expect(screen.getByText("Send us your brief")).toBeInTheDocument();
    expect(screen.getByText("We review and talk it through")).toBeInTheDocument();
    expect(screen.getByText("We set up and manage the campaign")).toBeInTheDocument();
    expect(screen.getByText("You review content, when enabled")).toBeInTheDocument();
  });

  it("the Brands section's 'Start a Campaign' CTA navigates to /start-campaign", async () => {
    const user = userEvent.setup();
    renderPageWithRoutes();

    await user.click(screen.getByRole("button", { name: "Start a Campaign" }));
    expect(await screen.findByText("Start-campaign route reached")).toBeInTheDocument();
  });

  it("never implies self-service brand registration or a guaranteed campaign outcome", () => {
    renderPage();

    expect(screen.queryByText(/sign up as a brand/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/register your brand/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/guaranteed/i)).not.toBeInTheDocument();
  });

  it("every homepage section has a unique DOM id (no duplicate anchors)", () => {
    const { container } = renderPage();
    const sectionIds = Array.from(container.querySelectorAll("[data-scroll-section]")).map((el) => el.id);

    expect(sectionIds.length).toBeGreaterThan(0);
    expect(new Set(sectionIds).size).toBe(sectionIds.length);
  });
});

describe("HomePage: initial-launch data integrity", () => {
  it("never shows fabricated platform statistics", () => {
    renderPage();

    expect(screen.queryByText("340+")).not.toBeInTheDocument();
    expect(screen.queryByText("$2.4M")).not.toBeInTheDocument();
    expect(screen.queryByText("180+")).not.toBeInTheDocument();
    expect(screen.queryByText(/vetted creators/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/paid onchain/i)).not.toBeInTheDocument();
  });

  it("never shows the fabricated 'live campaign scorecard' or an unsupported activity-status badge", () => {
    renderPage();

    expect(screen.queryByText(/live campaign scorecard/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/now onboarding q1 campaigns/i)).not.toBeInTheDocument();
  });

  it("never shows fictional brand campaigns or creator profiles", () => {
    renderPage();

    expect(screen.queryByText(/Nexora Protocol|Lumen Finance|Glyph Market/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dario Rossi|Jun Park|Priya Nair/)).not.toBeInTheDocument();
  });

  it("never shows unsupported commission percentages or subscription pricing", () => {
    renderPage();

    expect(screen.queryByText(/10% platform fee|5% platform fee/i)).not.toBeInTheDocument();
    expect(screen.queryByText("$499")).not.toBeInTheDocument();
    expect(screen.queryByText("Most popular")).not.toBeInTheDocument();
  });

  it("never promises instant/automatic onchain payouts or a two-business-day reply", () => {
    renderPage();

    expect(screen.queryByText(/the moment (work is done|deliverables are approved)/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/two business days/i)).not.toBeInTheDocument();
  });

  it("the FAQ no longer claims an automated vetting process, multi-chain settlement, or a reliability score", () => {
    renderPage();

    expect(screen.queryByText(/engagement pods/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/USDC or native assets across Ethereum, Base, Arbitrum, and Solana/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/reliability record/i)).not.toBeInTheDocument();
  });
});

describe("HomePage: SEO metadata (Task 44)", () => {
  it("sets an indexable title/description and a canonical + Open Graph tags for the real production origin", () => {
    renderPage();

    expect(document.title).toBe("Creator League — Creator Marketing & Campaign Management");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("index, follow");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://akhlaqaliorakzai.github.io/",
    );
    expect(document.querySelector('meta[property="og:title"]')).not.toBeNull();
  });
});

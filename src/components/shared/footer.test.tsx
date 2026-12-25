import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Footer } from "./footer";

function renderFooter() {
  return render(
    <MemoryRouter initialEntries={["/projects"]}>
      <Footer />
    </MemoryRouter>,
  );
}

describe("Footer: route targets render as real links (A-1)", () => {
  it("renders the Product column's Tracking route item as a link with the correct destination", () => {
    renderFooter();
    expect(screen.getByRole("link", { name: "Tracking" })).toHaveAttribute("href", "/tracking");
  });

  it("no longer presents Projects/Creators as separate nav-style destinations (Task 46)", () => {
    renderFooter();
    expect(screen.queryByText("Projects")).not.toBeInTheDocument();
    expect(screen.queryByText("Creators")).not.toBeInTheDocument();
  });

  it("renders the Company column's 'Start a campaign' route item as a link", () => {
    renderFooter();
    expect(screen.getByRole("link", { name: "Start a campaign" })).toHaveAttribute("href", "/start-campaign");
  });
});

describe("Footer: same-page scroll targets remain buttons", () => {
  it("keeps section-scroll links (Pricing, How it works, FAQ) as buttons", () => {
    renderFooter();
    expect(screen.getByRole("button", { name: "Pricing" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "How it works" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "FAQ" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Pricing" })).not.toBeInTheDocument();
  });

  it("keeps the footer brand mark (home-top) as a button", () => {
    renderFooter();
    expect(screen.getByRole("button", { name: /creator league/i })).toBeInTheDocument();
  });
});

describe("Footer: payout wording accuracy (Task 45 Priority A)", () => {
  it("never claims an onchain/automated payout — describes payment status tracking instead", () => {
    renderFooter();
    expect(screen.queryByText(/onchain payout/i)).not.toBeInTheDocument();
    expect(screen.getByText(/go from brief to payment status/i)).toBeInTheDocument();
  });
});

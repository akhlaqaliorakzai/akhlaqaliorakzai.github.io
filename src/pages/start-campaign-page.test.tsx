import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import StartCampaignPage from "./start-campaign-page";
import { campaignIntakeService } from "@/services/campaign-intake.service";

vi.mock("@/services/campaign-intake.service", () => ({
  campaignIntakeService: { submit: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(campaignIntakeService);

function renderPage() {
  return render(
    <MemoryRouter>
      <StartCampaignPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.submit.mockReset();
});

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Name"), "Jordan Lee");
  await user.type(screen.getByLabelText("Email"), "jordan@example.com");
  await user.type(screen.getByLabelText("Company or project name"), "Nexora Protocol");
  await user.type(screen.getByLabelText("Campaign objective"), "Grow mainnet liquidity ahead of launch");
  await user.type(screen.getByLabelText("Description and requirements"), "Need creators covering DeFi and NFT audiences");
}

describe("StartCampaignPage: honest disclosure (no longer a preview)", () => {
  it("discloses that the inquiry is stored and reviewed by Admins, with no pre-launch/preview wording", () => {
    renderPage();

    expect(screen.getByText(/stored for.*review by authorized admins/i)).toBeInTheDocument();
    expect(screen.queryByText(/pre-launch/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/preview/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/nothing you submit here is stored/i)).not.toBeInTheDocument();
  });

  it("never promises a response timeframe or implies automatic Brand/Campaign creation", () => {
    renderPage();

    expect(screen.queryByText(/two business days/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/we'll reply/i)).not.toBeInTheDocument();
    expect(screen.getByText(/does not create a brand account or campaign/i)).toBeInTheDocument();
  });
});

describe("StartCampaignPage: genuine submission confirmation", () => {
  it("shows the real success confirmation only after the backend confirms persistence", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockResolvedValueOnce({ inquiry: { id: "CL-INQ-1234", createdAt: "2026-01-01T00:00:00.000Z" } });
    renderPage();

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    expect(await screen.findByText("Inquiry submitted successfully")).toBeInTheDocument();
    expect(screen.getByText(/Reference CL-INQ-1234/)).toBeInTheDocument();
    // Never claims a Campaign/Brand account now exists, and never promises a timeframe.
    expect(screen.queryByText(/campaign.*created/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/two business days/i)).not.toBeInTheDocument();
  });

  it("provides a way back to the public homepage from the confirmation screen", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockResolvedValueOnce({ inquiry: { id: "CL-INQ-1234", createdAt: "2026-01-01T00:00:00.000Z" } });
    renderPage();

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await screen.findByText("Inquiry submitted successfully");
    expect(screen.getByRole("link", { name: /back to homepage/i })).toHaveAttribute("href", "/");
  });

  it("never shows a success confirmation when the submission fails", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await waitFor(() => expect(mockedService.submit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Inquiry submitted successfully")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
  });
});

describe("StartCampaignPage: SEO metadata (Task 44)", () => {
  it("is indexable, with a canonical URL and a description that never claims the inquiry creates a campaign or guarantees a response", () => {
    renderPage();

    expect(document.title).toBe("Start a Campaign — Creator League");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("index, follow");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      "https://akhlaqaliorakzai.github.io/start-campaign",
    );
    const description = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
    expect(description).toMatch(/doesn't create a campaign or guarantee a response/i);
  });
});

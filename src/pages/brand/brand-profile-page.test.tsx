import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BrandProfilePage from "./brand-profile-page";
import { brandProfileService } from "@/services/brand-profile.service";
import { useAuth } from "@/app/providers/auth-provider";
import type { BrandProfile } from "@/services/brand-profile.service";

vi.mock("@/services/brand-profile.service", () => ({
  brandProfileService: {
    getMe: vi.fn(),
    updateMe: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

// ChangePasswordForm (rendered unconditionally once the profile loads) reads
// useAuth() — mocked the same way creator-profile-page.test.tsx does it,
// since this page's own reliability has nothing to do with the auth session.
vi.mock("@/app/providers/auth-provider", () => ({
  useAuth: vi.fn(),
}));

const mockedService = vi.mocked(brandProfileService);
const mockedUseAuth = vi.mocked(useAuth);

function profile(overrides: Partial<BrandProfile> = {}): BrandProfile {
  return {
    id: "brand-1",
    userId: "user-1",
    companyName: "Acme Co",
    contactName: "Jordan Lee",
    websiteUrl: "https://acme.example",
    referredByCreatorId: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockedService.getMe.mockReset();
  mockedService.updateMe.mockReset();
  mockedUseAuth.mockReturnValue({
    session: { id: "user-1", email: "jordan@acme.example", role: "brand", name: "Acme Co", onboardingComplete: null, hasPassword: true },
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    loginWithGoogle: vi.fn(),
    acceptInvitation: vi.fn(),
    changePassword: vi.fn(),
    logout: vi.fn(),
  });
});

describe("BrandProfilePage: loading", () => {
  it("shows a loading spinner (not a blank page) before the request resolves", () => {
    mockedService.getMe.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<BrandProfilePage />);

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Acme Co")).not.toBeInTheDocument();
  });
});

describe("BrandProfilePage: successful loading (unchanged)", () => {
  it("renders the profile form pre-filled with the loaded profile", async () => {
    mockedService.getMe.mockResolvedValueOnce(profile());
    render(<BrandProfilePage />);

    expect(await screen.findByLabelText("Company name")).toHaveValue("Acme Co");
    expect(screen.getByLabelText("Contact name")).toHaveValue("Jordan Lee");
    expect(screen.getByLabelText("Website")).toHaveValue("https://acme.example");
  });

  it("renders the change-password form", async () => {
    mockedService.getMe.mockResolvedValueOnce(profile());
    render(<BrandProfilePage />);

    await screen.findByDisplayValue("Acme Co");
    expect(screen.getByRole("heading", { name: /change password/i })).toBeInTheDocument();
  });
});

describe("BrandProfilePage: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.getMe.mockRejectedValueOnce(new Error("network down"));
    render(<BrandProfilePage />);

    expect(await screen.findByText("Couldn't load your profile")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton/spinner once the failed load settles", async () => {
    mockedService.getMe.mockRejectedValueOnce(new Error("network down"));
    render(<BrandProfilePage />);

    await screen.findByText("Couldn't load your profile");
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("retry re-calls getMe and restores the full profile page on success", async () => {
    const user = userEvent.setup();
    mockedService.getMe.mockRejectedValueOnce(new Error("down"));
    render(<BrandProfilePage />);
    await screen.findByText("Couldn't load your profile");

    mockedService.getMe.mockResolvedValueOnce(profile({ companyName: "Recovered Co" }));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByDisplayValue("Recovered Co")).toBeInTheDocument());
    expect(mockedService.getMe).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.getMe.mockRejectedValueOnce(new Error("first failure"));
    render(<BrandProfilePage />);
    await screen.findByText("Couldn't load your profile");

    mockedService.getMe.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.getMe).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load your profile")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.getMe.mockRejectedValueOnce(new Error("down"));
    render(<BrandProfilePage />);
    await screen.findByText("Couldn't load your profile");

    mockedService.getMe.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.getMe).toHaveBeenCalledTimes(2);
  });
});

describe("BrandProfilePage: profile update functionality (unchanged)", () => {
  it("saves an edited company name through the existing form and reflects it immediately", async () => {
    const user = userEvent.setup();
    mockedService.getMe.mockResolvedValueOnce(profile());
    mockedService.updateMe.mockResolvedValueOnce(profile({ companyName: "Updated Co" }));
    render(<BrandProfilePage />);
    await screen.findByDisplayValue("Acme Co");

    const companyInput = screen.getByLabelText("Company name");
    await user.clear(companyInput);
    await user.type(companyInput, "Updated Co");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(mockedService.updateMe).toHaveBeenCalledWith(expect.objectContaining({ companyName: "Updated Co" })));
    expect(await screen.findByDisplayValue("Updated Co")).toBeInTheDocument();
  });

  it("shows a validation error and never submits when the company name is cleared", async () => {
    const user = userEvent.setup();
    mockedService.getMe.mockResolvedValueOnce(profile());
    render(<BrandProfilePage />);
    await screen.findByDisplayValue("Acme Co");

    await user.clear(screen.getByLabelText("Company name"));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText("Enter a company name")).toBeInTheDocument();
    expect(mockedService.updateMe).not.toHaveBeenCalled();
  });

  it("preserves the entered form data and shows the existing error feedback when saving fails", async () => {
    const user = userEvent.setup();
    const { toast } = await import("sonner");
    mockedService.getMe.mockResolvedValueOnce(profile());
    mockedService.updateMe.mockRejectedValueOnce(new Error("Internal error"));
    render(<BrandProfilePage />);
    await screen.findByDisplayValue("Acme Co");

    const companyInput = screen.getByLabelText("Company name");
    await user.clear(companyInput);
    await user.type(companyInput, "Unsaved Edit");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save your profile", expect.objectContaining({ description: "Couldn't save your profile." })));
    // The entered value is still there — the page never reloaded or reset the form.
    expect(screen.getByLabelText("Company name")).toHaveValue("Unsaved Edit");
  });
});

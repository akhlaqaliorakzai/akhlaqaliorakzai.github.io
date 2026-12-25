import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreatorProfilePage from "./creator-profile-page";
import { creatorProfileService } from "@/services/creator-profile.service";
import { useAuth } from "@/app/providers/auth-provider";
import type { CreatorProfileDetail } from "@/types/social";

vi.mock("@/services/creator-profile.service", () => ({
  creatorProfileService: {
    getMe: vi.fn(),
    updateMe: vi.fn(),
    upsertSocialAccount: vi.fn(),
    syncSocialAccount: vi.fn(),
    listMetricSubmissions: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

// ChangePasswordForm (rendered unconditionally once the profile loads) reads
// useAuth() — mocked here the same way admin-account-page.test.tsx does it,
// since this page's own reliability has nothing to do with the auth session.
vi.mock("@/app/providers/auth-provider", () => ({
  useAuth: vi.fn(),
}));

const mockedService = vi.mocked(creatorProfileService);
const mockedUseAuth = vi.mocked(useAuth);

function profile(overrides: Partial<CreatorProfileDetail> = {}): CreatorProfileDetail {
  return {
    id: "creator-1",
    userId: "user-1",
    displayName: "Jordan Lee",
    countryRegion: "Canada",
    bio: "A short bio.",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    socialAccounts: [
      {
        id: "acct-x",
        creatorProfileId: "creator-1",
        platform: "X",
        profileUrl: "https://x.com/jordanlee",
        isRequired: true,
        status: "SELF_REPORTED",
        platformUserId: null,
        lastSyncedAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

function meResponse(overrides: Partial<CreatorProfileDetail> = {}, profileCompleteness = 80) {
  return { profile: profile(overrides), onboardingComplete: true, profileCompleteness };
}

beforeEach(() => {
  mockedService.getMe.mockReset();
  mockedService.updateMe.mockReset();
  mockedUseAuth.mockReturnValue({
    session: { id: "user-1", email: "jordan@example.com", role: "creator", name: "Jordan Lee", onboardingComplete: true, hasPassword: true },
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    loginWithGoogle: vi.fn(),
    acceptInvitation: vi.fn(),
    changePassword: vi.fn(),
    logout: vi.fn(),
  });
});

describe("CreatorProfilePage: loading", () => {
  it("shows a loading spinner (not a blank page) before the request resolves", () => {
    mockedService.getMe.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<CreatorProfilePage />);

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("Jordan Lee")).not.toBeInTheDocument();
  });
});

describe("CreatorProfilePage: successful loading (unchanged)", () => {
  it("renders the profile form pre-filled with the loaded profile", async () => {
    mockedService.getMe.mockResolvedValueOnce(meResponse());
    render(<CreatorProfilePage />);

    expect(await screen.findByLabelText("Name")).toHaveValue("Jordan Lee");
    expect(screen.getByLabelText("Country / region")).toHaveValue("Canada");
    expect(screen.getByLabelText("Bio")).toHaveValue("A short bio.");
  });

  it("renders the social accounts section and the change-password form", async () => {
    mockedService.getMe.mockResolvedValueOnce(meResponse());
    render(<CreatorProfilePage />);

    await screen.findByDisplayValue("Jordan Lee");
    expect(screen.getByText("Social accounts")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /change password/i })).toBeInTheDocument();
  });
});

describe("CreatorProfilePage: onboarding completion behavior (unchanged)", () => {
  it("shows the onboarding banner when required fields are missing (Google-first signup)", async () => {
    mockedService.getMe.mockResolvedValueOnce(
      meResponse({ countryRegion: null, socialAccounts: [] }, 20),
    );
    render(<CreatorProfilePage />);

    expect(await screen.findByText("Finish setting up your profile")).toBeInTheDocument();
    expect(screen.getByText(/country\/region and x profile url/i)).toBeInTheDocument();
  });

  it("hides the onboarding banner once the profile already has country/region and an X account", async () => {
    mockedService.getMe.mockResolvedValueOnce(meResponse());
    render(<CreatorProfilePage />);

    await screen.findByDisplayValue("Jordan Lee");
    expect(screen.queryByText("Finish setting up your profile")).not.toBeInTheDocument();
  });

  it("never renders the onboarding banner or the profile form while the initial load has failed", async () => {
    mockedService.getMe.mockRejectedValueOnce(new Error("network down"));
    render(<CreatorProfilePage />);

    await screen.findByText("Couldn't load your profile");
    expect(screen.queryByText("Finish setting up your profile")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    // The page never touches the auth/session endpoint that actually drives
    // RouteGuard's onboarding redirect — a failed profile load cannot, even
    // indirectly, mark onboarding complete.
    expect(mockedService.getMe).toHaveBeenCalledTimes(1);
  });
});

describe("CreatorProfilePage: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.getMe.mockRejectedValueOnce(new Error("network down"));
    render(<CreatorProfilePage />);

    expect(await screen.findByText("Couldn't load your profile")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton/spinner once the failed load settles", async () => {
    mockedService.getMe.mockRejectedValueOnce(new Error("network down"));
    render(<CreatorProfilePage />);

    await screen.findByText("Couldn't load your profile");
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("retry re-calls getMe and restores the full profile page on success", async () => {
    const user = userEvent.setup();
    mockedService.getMe.mockRejectedValueOnce(new Error("down"));
    render(<CreatorProfilePage />);
    await screen.findByText("Couldn't load your profile");

    mockedService.getMe.mockResolvedValueOnce(meResponse({ displayName: "Recovered Creator" }));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByDisplayValue("Recovered Creator")).toBeInTheDocument());
    expect(mockedService.getMe).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.getMe.mockRejectedValueOnce(new Error("first failure"));
    render(<CreatorProfilePage />);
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
    render(<CreatorProfilePage />);
    await screen.findByText("Couldn't load your profile");

    mockedService.getMe.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.getMe).toHaveBeenCalledTimes(2);
  });
});

describe("CreatorProfilePage: profile update functionality (unchanged)", () => {
  it("saves an edited name through the existing form and reflects it immediately", async () => {
    const user = userEvent.setup();
    mockedService.getMe.mockResolvedValueOnce(meResponse());
    mockedService.updateMe.mockResolvedValueOnce({
      profile: profile({ displayName: "Updated Name" }),
      onboardingComplete: true,
      profileCompleteness: 100,
    });
    render(<CreatorProfilePage />);
    await screen.findByDisplayValue("Jordan Lee");

    const nameInput = screen.getByLabelText("Name");
    await user.clear(nameInput);
    await user.type(nameInput, "Updated Name");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(mockedService.updateMe).toHaveBeenCalledWith(expect.objectContaining({ displayName: "Updated Name" })));
    expect(await screen.findByDisplayValue("Updated Name")).toBeInTheDocument();
  });
});

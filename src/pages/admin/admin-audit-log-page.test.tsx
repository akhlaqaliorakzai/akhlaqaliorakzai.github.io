import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminAuditLogPage from "./admin-audit-log-page";
import { adminDirectoryService } from "@/services/admin-directory.service";
import type { AuditLogEntry } from "@/types/admin-account";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-directory.service", () => ({
  adminDirectoryService: { listAuditLog: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminDirectoryService);

function entry(overrides: Partial<AuditLogEntry> = {}): AuditLogEntry {
  return {
    id: "entry-1",
    actorUserId: "user-1",
    actor: { id: "user-1", email: "admin@example.com", role: "ADMIN" },
    action: "USER_LOGIN_SUCCESS",
    targetType: null,
    targetId: null,
    metadata: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function page(items: AuditLogEntry[], overrides: Partial<PaginatedResult<AuditLogEntry>> = {}): PaginatedResult<AuditLogEntry> {
  return { items, page: 1, pageSize: 25, total: items.length, totalPages: 1, ...overrides };
}

beforeEach(() => {
  mockedService.listAuditLog.mockReset();
});

describe("AdminAuditLogPage: initial loading and rendering", () => {
  it("shows a loading skeleton before the first response resolves", () => {
    mockedService.listAuditLog.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<AdminAuditLogPage />);

    expect(screen.queryByText(/User Login Success/)).not.toBeInTheDocument();
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("loads with no action filter, page 1, and pageSize 25 on first mount", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    render(<AdminAuditLogPage />);

    await screen.findByText("User Login Success");
    expect(mockedService.listAuditLog).toHaveBeenCalledWith({ action: undefined, page: 1, pageSize: 25 });
  });

  it("renders the humanized action label and formatted date", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ action: "CAMPAIGN_STATUS_CHANGED" })]));
    render(<AdminAuditLogPage />);

    expect(await screen.findByText("Campaign Status Changed")).toBeInTheDocument();
    expect(screen.getByText("Jan 1, 2026")).toBeInTheDocument();
  });

  it("renders the actor's email and lowercased role when an actor is present", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(
      page([entry({ actor: { id: "user-2", email: "brand@example.com", role: "BRAND" } })]),
    );
    render(<AdminAuditLogPage />);

    expect(await screen.findByText("brand@example.com (brand)")).toBeInTheDocument();
  });

  it("renders 'System' when the entry has no actor", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ actor: null, actorUserId: null })]));
    render(<AdminAuditLogPage />);

    expect(await screen.findByText("System")).toBeInTheDocument();
  });

  it("appends the target type and a truncated (8-char) target id when present", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(
      page([entry({ targetType: "Campaign", targetId: "1234567890abcdef" })]),
    );
    render(<AdminAuditLogPage />);

    // Actor and Target are now separate table columns rather than one
    // combined string, so each is checked independently.
    expect(await screen.findByText("admin@example.com (admin)")).toBeInTheDocument();
    expect(screen.getByText("Campaign #12345678")).toBeInTheDocument();
  });

  it("appends only the target type, with no id suffix, when targetId is null", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ targetType: "Campaign", targetId: null })]));
    render(<AdminAuditLogPage />);

    expect(await screen.findByText("admin@example.com (admin)")).toBeInTheDocument();
    expect(screen.getByText("Campaign")).toBeInTheDocument();
  });

  it("renders metadata as inline JSON when non-empty", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ metadata: { reason: "suspicious" } })]));
    render(<AdminAuditLogPage />);

    expect(await screen.findByText('{"reason":"suspicious"}')).toBeInTheDocument();
  });

  it("renders no metadata block when metadata is null", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ metadata: null })]));
    const { container } = render(<AdminAuditLogPage />);

    await screen.findByText("User Login Success");
    expect(container.querySelector("code")).not.toBeInTheDocument();
  });

  it("renders no metadata block when metadata is an empty object", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ metadata: {} })]));
    const { container } = render(<AdminAuditLogPage />);

    await screen.findByText("User Login Success");
    expect(container.querySelector("code")).not.toBeInTheDocument();
  });
});

describe("AdminAuditLogPage: empty state", () => {
  it("shows the empty state when there are no entries", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([]));
    render(<AdminAuditLogPage />);

    expect(await screen.findByText("No entries match that filter")).toBeInTheDocument();
  });
});

describe("AdminAuditLogPage: action filter", () => {
  it("defaults the filter combobox to 'All actions'", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    render(<AdminAuditLogPage />);

    await screen.findByText("User Login Success");
    expect(screen.getByRole("combobox")).toHaveTextContent("All actions");
  });

  it("lists every AUDIT_ACTIONS value as a selectable, humanized option", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    await user.click(screen.getByRole("combobox"));

    expect(await screen.findByRole("option", { name: "All actions" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "User Registered" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Bank Instructions Updated" })).toBeInTheDocument();
  });

  it("re-fetches with the chosen action and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()], { page: 1, totalPages: 3 }));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    mockedService.listAuditLog.mockResolvedValueOnce(
      page([entry({ action: "CAMPAIGN_CREATED" })], { page: 1, totalPages: 1 }),
    );
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "Campaign Created" }));

    await waitFor(() =>
      expect(mockedService.listAuditLog).toHaveBeenLastCalledWith({
        action: "CAMPAIGN_CREATED",
        page: 1,
        pageSize: 25,
      }),
    );
  });

  it("resets pagination to page 1 when the filter changes while on a later page", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()], { page: 1, totalPages: 3 }));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()], { page: 2, totalPages: 3 }));
    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() =>
      expect(mockedService.listAuditLog).toHaveBeenLastCalledWith({ action: undefined, page: 2, pageSize: 25 }),
    );

    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ action: "USER_LOGOUT" })]));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "User Logout" }));

    await waitFor(() =>
      expect(mockedService.listAuditLog).toHaveBeenLastCalledWith({
        action: "USER_LOGOUT",
        page: 1,
        pageSize: 25,
      }),
    );
  });

  it("selecting 'All actions' after a specific action removes the action filter", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ action: "USER_LOGOUT" })]));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "User Logout" }));
    await waitFor(() =>
      expect(mockedService.listAuditLog).toHaveBeenLastCalledWith({ action: "USER_LOGOUT", page: 1, pageSize: 25 }),
    );

    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "All actions" }));

    await waitFor(() =>
      expect(mockedService.listAuditLog).toHaveBeenLastCalledWith({ action: undefined, page: 1, pageSize: 25 }),
    );
  });
});

describe("AdminAuditLogPage: pagination", () => {
  it("renders pagination controls and requests the next page with the current filter preserved", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()], { page: 1, totalPages: 3 }));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    mockedService.listAuditLog.mockResolvedValueOnce(
      page([entry({ id: "entry-2" })], { page: 2, totalPages: 3 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() =>
      expect(mockedService.listAuditLog).toHaveBeenLastCalledWith({ action: undefined, page: 2, pageSize: 25 }),
    );
  });

  it("does not render pagination controls when there is only one page", async () => {
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()], { totalPages: 1 }));
    render(<AdminAuditLogPage />);

    await screen.findByText("User Login Success");
    expect(screen.queryByRole("button", { name: /next/i })).not.toBeInTheDocument();
  });
});

describe("AdminAuditLogPage: subsequent-request behavior", () => {
  it("keeps showing the previously loaded entries while a filter change is in flight (no skeleton on refetch)", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    let resolveSecond!: (value: PaginatedResult<AuditLogEntry>) => void;
    mockedService.listAuditLog.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSecond = resolve;
      }),
    );
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "User Logout" }));

    expect(screen.getByText("User Login Success")).toBeInTheDocument();

    resolveSecond(page([entry({ action: "USER_LOGOUT" })]));
    await waitFor(() => expect(screen.getByText("User Logout")).toBeInTheDocument());
  });
});

describe("AdminAuditLogPage: initial load failure — persistent, retryable error", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.listAuditLog.mockRejectedValueOnce(new Error("network down"));
    render(<AdminAuditLogPage />);

    expect(await screen.findByText("Couldn't load the audit log")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.listAuditLog.mockRejectedValueOnce(new Error("network down"));
    const { container } = render(<AdminAuditLogPage />);

    await screen.findByText("Couldn't load the audit log");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the entries on success", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockRejectedValueOnce(new Error("down"));
    render(<AdminAuditLogPage />);
    await screen.findByText("Couldn't load the audit log");

    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("User Login Success")).toBeInTheDocument());
    expect(mockedService.listAuditLog).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockRejectedValueOnce(new Error("first failure"));
    render(<AdminAuditLogPage />);
    await screen.findByText("Couldn't load the audit log");

    mockedService.listAuditLog.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listAuditLog).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load the audit log")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockRejectedValueOnce(new Error("down"));
    render(<AdminAuditLogPage />);
    await screen.findByText("Couldn't load the audit log");

    mockedService.listAuditLog.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listAuditLog).toHaveBeenCalledTimes(2);
  });
});

describe("AdminAuditLogPage: refresh failure preserves prior results", () => {
  it("keeps showing the last loaded entries (with an inline retry banner) when a filter-triggered refetch fails", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    mockedService.listAuditLog.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "User Logout" }));

    expect(await screen.findByText(/couldn't refresh the audit log/i)).toBeInTheDocument();
    expect(screen.getByText("User Login Success")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load the audit log")).not.toBeInTheDocument();
  });

  it("keeps showing the last loaded entries when a page-change refetch fails", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()], { page: 1, totalPages: 3 }));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    mockedService.listAuditLog.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("button", { name: /next/i }));

    expect(await screen.findByText(/couldn't refresh the audit log/i)).toBeInTheDocument();
    expect(screen.getByText("User Login Success")).toBeInTheDocument();
  });

  it("retrying from the inline banner re-calls the request and clears the banner on success", async () => {
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()]));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    mockedService.listAuditLog.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "User Logout" }));
    await screen.findByText(/couldn't refresh the audit log/i);

    mockedService.listAuditLog.mockResolvedValueOnce(page([entry({ action: "USER_LOGOUT" })]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.queryByText(/couldn't refresh the audit log/i)).not.toBeInTheDocument());
    expect(mockedService.listAuditLog).toHaveBeenCalledTimes(3);
  });
});

describe("AdminAuditLogPage: stale-response protection", () => {
  it("discards a slow page response that resolves after a newer page's response, instead of overwriting it", async () => {
    // Pagination is driven by `result.page` (the last successfully loaded
    // page), not the local `page` state — so while a page change is still
    // in flight, both Next and Previous remain enabled and compute their
    // target from the stale displayed page. This makes a genuine
    // overlapping-request race reachable: Next (→3, left pending), then
    // Previous (→1, computed from the still-displayed page 2).
    const user = userEvent.setup();
    mockedService.listAuditLog.mockResolvedValueOnce(page([entry()], { page: 1, totalPages: 3 }));
    render(<AdminAuditLogPage />);
    await screen.findByText("User Login Success");

    mockedService.listAuditLog.mockResolvedValueOnce(
      page([entry({ id: "entry-p2", action: "USER_LOGOUT" })], { page: 2, totalPages: 3 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByText("User Logout");

    let resolvePage3!: (value: PaginatedResult<AuditLogEntry>) => void;
    mockedService.listAuditLog.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePage3 = resolve;
      }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));

    mockedService.listAuditLog.mockResolvedValueOnce(
      page([entry({ id: "entry-p1", action: "USER_LOGIN_FAILED" })], { page: 1, totalPages: 3 }),
    );
    await user.click(screen.getByRole("button", { name: /previous/i }));

    await waitFor(() => expect(screen.getByText("User Login Failed")).toBeInTheDocument());

    // The slower page-3 request now resolves — it must be discarded, not
    // overwrite the already-rendered page-1 data.
    resolvePage3(page([entry({ id: "entry-p3", action: "USER_REGISTERED" })], { page: 3, totalPages: 3 }));

    await waitFor(() => expect(mockedService.listAuditLog).toHaveBeenCalledTimes(4));
    expect(screen.queryByText("User Registered")).not.toBeInTheDocument();
    expect(screen.getByText("User Login Failed")).toBeInTheDocument();
  });
});

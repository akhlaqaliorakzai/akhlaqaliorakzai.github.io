import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Users } from "lucide-react";
import { StatTile } from "./stat-tile";

describe("StatTile", () => {
  it("renders as a plain, non-interactive card when no href is given", () => {
    render(<StatTile icon={Users} label="Available campaigns" value="7" sublabel="Open for applications" />);

    expect(screen.getByText("Available campaigns")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("Open for applications")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders as a link to the given href when one is provided", () => {
    render(
      <MemoryRouter>
        <StatTile icon={Users} label="Available campaigns" value="7" href="/app/creator/campaigns" />
      </MemoryRouter>,
    );

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/app/creator/campaigns");
    expect(screen.getByText("Available campaigns")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
  });
});

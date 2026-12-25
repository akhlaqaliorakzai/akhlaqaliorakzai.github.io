import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import NotFoundPage from "./not-found-page";

function renderPage() {
  return render(
    <MemoryRouter>
      <NotFoundPage />
    </MemoryRouter>,
  );
}

describe("NotFoundPage: rendering", () => {
  it("renders a working link back to the homepage", () => {
    renderPage();
    expect(screen.getByRole("link", { name: /back to homepage/i })).toHaveAttribute("href", "/");
  });
});

describe("NotFoundPage: SEO metadata (Task 44)", () => {
  it("is noindex, nofollow, with no canonical/Open Graph tags", () => {
    renderPage();

    expect(document.title).toBe("Page not found — Creator League");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:title"]')).toBeNull();
  });
});

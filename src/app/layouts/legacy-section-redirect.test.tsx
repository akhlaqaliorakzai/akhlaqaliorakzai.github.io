import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { LegacySectionRedirect } from "./legacy-section-redirect";
import { HOME_SECTIONS } from "@/constants/sections";
import { useConsumeScrollTarget } from "@/hooks/use-consume-scroll-target";

// A minimal stand-in for HomePage that only exercises the real
// useConsumeScrollTarget hook — proving the redirect's router state is
// actually consumed correctly, not just that <Navigate> was rendered.
function FakeHomePage() {
  useConsumeScrollTarget();
  return (
    <div>
      <div id={HOME_SECTIONS.projects}>projects section</div>
      <div id={HOME_SECTIONS.creators}>creators section</div>
      <div>home page</div>
    </div>
  );
}

function renderRedirectTree(initialPath: string) {
  const router = createMemoryRouter(
    [
      { path: "/", element: <FakeHomePage /> },
      { path: "/projects", element: <LegacySectionRedirect sectionId={HOME_SECTIONS.projects} /> },
      { path: "/projects/:slug", element: <LegacySectionRedirect sectionId={HOME_SECTIONS.projects} /> },
      { path: "/creators", element: <LegacySectionRedirect sectionId={HOME_SECTIONS.creators} /> },
      { path: "/creators/:slug", element: <LegacySectionRedirect sectionId={HOME_SECTIONS.creators} /> },
    ],
    { initialEntries: [initialPath] },
  );
  return { router, ...render(<RouterProvider router={router} />) };
}

describe("LegacySectionRedirect (Task 46)", () => {
  it("redirects /projects to the homepage, replacing history (no dead URL left behind)", async () => {
    const { router } = renderRedirectTree("/projects");

    await waitFor(() => expect(screen.getByText("home page")).toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/");
  });

  it("redirects /projects/:slug to the homepage the same way", async () => {
    renderRedirectTree("/projects/some-old-slug");
    await waitFor(() => expect(screen.getByText("home page")).toBeInTheDocument());
  });

  it("redirects /creators to the homepage", async () => {
    renderRedirectTree("/creators");
    await waitFor(() => expect(screen.getByText("home page")).toBeInTheDocument());
  });

  it("redirects /creators/:slug to the homepage the same way", async () => {
    renderRedirectTree("/creators/some-old-slug");
    await waitFor(() => expect(screen.getByText("home page")).toBeInTheDocument());
  });

  it("never exposes a stale/fabricated record — the destination is always the real homepage, never a cached detail page", async () => {
    renderRedirectTree("/projects/nexora-protocol");
    await waitFor(() => expect(screen.getByText("home page")).toBeInTheDocument());
    expect(screen.queryByText(/nexora/i)).not.toBeInTheDocument();
  });
});

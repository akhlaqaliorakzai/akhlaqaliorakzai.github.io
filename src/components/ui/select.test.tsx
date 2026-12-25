import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

function renderSelect() {
  return render(
    <Select>
      <SelectTrigger aria-label="Budget range">
        <SelectValue placeholder="Select a budget range" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="a">Under $5,000</SelectItem>
        <SelectItem value="b">$5,000 – $15,000</SelectItem>
        <SelectItem value="c">$15,000 – $50,000</SelectItem>
      </SelectContent>
    </Select>,
  );
}

describe("SelectItem: keyboard focus (A-4)", () => {
  it("carries a visible focus-ring utility class, consistent with the rest of the design system", async () => {
    const user = userEvent.setup();
    renderSelect();

    await user.click(screen.getByRole("combobox", { name: "Budget range" }));
    const option = await screen.findByRole("option", { name: "Under $5,000" });

    expect(option.className).toContain("focus-visible:ring-2");
    expect(option.className).toContain("focus-visible:ring-ring");
  });

  it("is reachable via keyboard navigation — opening the list moves real DOM focus onto an option, and arrow keys move it between options", async () => {
    const user = userEvent.setup();
    renderSelect();

    await user.click(screen.getByRole("combobox", { name: "Budget range" }));
    await screen.findByRole("option", { name: "Under $5,000" });

    // Radix focuses an option as soon as the list opens — confirming real
    // focus lands on a role="option" element, not just a hover highlight.
    expect(document.activeElement).toHaveAttribute("role", "option");
    const focusedBefore = document.activeElement;

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toHaveAttribute("role", "option");
    expect(document.activeElement).not.toBe(focusedBefore);
  });
});

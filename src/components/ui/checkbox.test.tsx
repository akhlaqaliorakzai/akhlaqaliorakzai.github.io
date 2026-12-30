import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Checkbox } from "./checkbox";
import { Label } from "./label";

describe("Checkbox: rendering and basic states", () => {
  it("renders as a native checkbox input, unchecked by default", () => {
    render(<Checkbox aria-label="Accept" />);
    const checkbox = screen.getByRole("checkbox", { name: "Accept" });
    expect(checkbox.tagName).toBe("INPUT");
    expect(checkbox).toHaveAttribute("type", "checkbox");
    expect(checkbox).not.toBeChecked();
  });

  it("respects defaultChecked for uncontrolled usage", () => {
    render(<Checkbox aria-label="Accept" defaultChecked />);
    expect(screen.getByRole("checkbox", { name: "Accept" })).toBeChecked();
  });

  it("respects checked for controlled usage and stays in sync with the controlling value", () => {
    function Controlled() {
      const [checked, setChecked] = useState(false);
      return <Checkbox aria-label="Accept" checked={checked} onChange={(e) => setChecked(e.target.checked)} />;
    }
    render(<Controlled />);
    const checkbox = screen.getByRole("checkbox", { name: "Accept" });
    expect(checkbox).not.toBeChecked();
  });

  it("renders disabled and blocks interaction", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Checkbox aria-label="Accept" disabled onChange={onChange} />);
    const checkbox = screen.getByRole("checkbox", { name: "Accept" });

    expect(checkbox).toBeDisabled();
    await user.click(checkbox);
    expect(onChange).not.toHaveBeenCalled();
    expect(checkbox).not.toBeChecked();
  });
});

describe("Checkbox: interaction", () => {
  it("toggles on click, both directions", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [checked, setChecked] = useState(false);
      return <Checkbox aria-label="Accept" checked={checked} onChange={(e) => setChecked(e.target.checked)} />;
    }
    render(<Controlled />);
    const checkbox = screen.getByRole("checkbox", { name: "Accept" });

    await user.click(checkbox);
    expect(checkbox).toBeChecked();

    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
  });

  it("toggles via keyboard (space) once focused", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [checked, setChecked] = useState(false);
      return <Checkbox aria-label="Accept" checked={checked} onChange={(e) => setChecked(e.target.checked)} />;
    }
    render(<Controlled />);
    const checkbox = screen.getByRole("checkbox", { name: "Accept" });

    await user.tab();
    expect(checkbox).toHaveFocus();
    await user.keyboard(" ");
    expect(checkbox).toBeChecked();
  });

  it("is reachable via Tab and shows a visible focus-visible ring class", async () => {
    const user = userEvent.setup();
    render(<Checkbox aria-label="Accept" />);
    const checkbox = screen.getByRole("checkbox", { name: "Accept" });

    await user.tab();
    expect(checkbox).toHaveFocus();
    expect(checkbox.className).toMatch(/focus-visible:ring-ring/);
  });
});

describe("Checkbox: accessible labeling", () => {
  it("is findable by its associated <Label htmlFor>", () => {
    render(
      <>
        <Label htmlFor="terms">Accept terms</Label>
        <Checkbox id="terms" />
      </>,
    );
    expect(screen.getByLabelText("Accept terms")).toBeInTheDocument();
  });

  it("is findable when wrapped directly in a <label> element", () => {
    render(
      <label>
        <Checkbox />
        Accept terms
      </label>,
    );
    expect(screen.getByRole("checkbox", { name: /accept terms/i })).toBeInTheDocument();
  });

  it("forwards standard checkbox attributes such as name and required", () => {
    render(<Checkbox aria-label="Accept" name="accept" required />);
    const checkbox = screen.getByRole("checkbox", { name: "Accept" });
    expect(checkbox).toHaveAttribute("name", "accept");
    expect(checkbox).toBeRequired();
  });

  it("forwards a ref to the underlying input element", () => {
    let ref: HTMLInputElement | null = null;
    function Wrapper() {
      return (
        <Checkbox
          aria-label="Accept"
          ref={(el) => {
            ref = el;
          }}
        />
      );
    }
    render(<Wrapper />);
    expect(ref).toBeInstanceOf(HTMLInputElement);
  });
});

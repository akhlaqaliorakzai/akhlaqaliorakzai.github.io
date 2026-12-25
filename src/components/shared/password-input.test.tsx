import type { FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "./password-input";

function renderField() {
  return render(
    <div>
      <Label htmlFor="pw">Password</Label>
      <PasswordInput id="pw" defaultValue="Sup3rSecret!" />
    </div>,
  );
}

describe("PasswordInput: visibility toggle (Task 45 Priority G)", () => {
  it("starts masked (type=password) with an accessible 'Show password' label", () => {
    renderField();
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Show password" })).toBeInTheDocument();
  });

  it("toggling reveals the value as plain text and flips the label to 'Hide password', without clearing it", async () => {
    const user = userEvent.setup();
    renderField();
    const input = screen.getByLabelText("Password");

    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("Sup3rSecret!");
    expect(screen.getByRole("button", { name: "Hide password" })).toBeInTheDocument();
  });

  it("toggling back re-masks the field", async () => {
    const user = userEvent.setup();
    renderField();

    await user.click(screen.getByRole("button", { name: "Show password" }));
    await user.click(screen.getByRole("button", { name: "Hide password" }));

    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  });

  it("the toggle is a type=button, so it never submits an enclosing form", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((e: FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Label htmlFor="pw2">Password</Label>
        <PasswordInput id="pw2" />
      </form>,
    );

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("the toggle is keyboard-operable", async () => {
    const user = userEvent.setup();
    renderField();

    const toggle = screen.getByRole("button", { name: "Show password" });
    toggle.focus();
    expect(document.activeElement).toBe(toggle);

    await user.keyboard("{Enter}");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
  });
});

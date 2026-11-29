import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

const requestPasswordReset = vi.fn();
const resetPassword = vi.fn();
vi.mock("../services/passwordService", () => ({
  requestPasswordReset: (...args: unknown[]) => requestPasswordReset(...args),
  resetPassword: (...args: unknown[]) => resetPassword(...args),
}));

import ForgotPassword from "../pages/ForgotPassword";
import ResetPassword from "../pages/ResetPassword";
import { isKnownPath } from "../routes";
import { clearPasswordChanged, wasPasswordChanged } from "../utils/passwordChangedNotice";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  clearPasswordChanged();
  window.history.replaceState(null, "", "/");
});

function apiError(status: number, code: string, message: string) {
  const error = new AxiosError(message);
  error.response = { status, data: { error: { code, message } } } as never;
  return error;
}

function open(path: string) {
  window.history.replaceState(null, "", path);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/login" element={<p>Sign-in page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("forgot password (W3)", () => {
  it("checks the address, then gives one answer for every account", async () => {
    open("/forgot-password");
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText("Please enter a valid email.")).toBeInTheDocument();
    expect(requestPasswordReset).not.toHaveBeenCalled();

    requestPasswordReset.mockResolvedValueOnce(undefined);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " ada@gmail.com " } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText(/If that address has a Sentiora account/)).toBeInTheDocument();
    expect(requestPasswordReset).toHaveBeenCalledWith("ada@gmail.com");
  });

  it("says so when email is off, instead of promising a link", async () => {
    requestPasswordReset.mockRejectedValueOnce(
      apiError(503, "EMAIL_UNAVAILABLE", "Password reset by email isn't available right now."),
    );
    open("/forgot-password");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@gmail.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(
      await screen.findByText("Password reset by email isn't available right now."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/on its way/)).toBeNull();
  });
});

describe("reset password (W3)", () => {
  function fill(next: string, confirm = next) {
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  }

  it("needs the link", () => {
    open("/reset-password");
    expect(screen.getByRole("link", { name: "Get a new link" })).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).toBeNull();
    expect(isKnownPath("/reset-password")).toBe(true);
  });

  it("hides the token, checks the password, and goes to sign-in", async () => {
    open("/reset-password#token=secret-token");
    await waitFor(() => expect(window.location.hash).toBe(""));
    fill("short", "other");
    expect(await screen.findByText("Password must be at least 10 characters.")).toBeInTheDocument();
    expect(screen.getByText("The passwords don't match.")).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();

    const signedOut = vi.fn();
    window.addEventListener("auth:logout", signedOut);
    resetPassword.mockResolvedValueOnce(undefined);
    fill("BrandNewPass2");
    expect(await screen.findByText("Sign-in page")).toBeInTheDocument();
    window.removeEventListener("auth:logout", signedOut);
    expect(resetPassword).toHaveBeenCalledWith("secret-token", "BrandNewPass2");
    expect(signedOut).toHaveBeenCalledTimes(1);
    expect(wasPasswordChanged()).toBe(true);
  });

  it("explains a used or expired link and keeps the form", async () => {
    resetPassword.mockRejectedValueOnce(
      apiError(400, "AUTH_RESET_TOKEN_INVALID", "This reset link has expired or was already used."),
    );
    open("/reset-password#token=old");
    fill("BrandNewPass2");
    expect(await screen.findByRole("alert")).toHaveTextContent("expired or was already used");
    expect(wasPasswordChanged()).toBe(false);
  });
});

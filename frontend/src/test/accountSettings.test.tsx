import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const updateProfile = vi.fn();
const changePassword = vi.fn();
let timezone = "Europe/Berlin";
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    updateProfile,
    changePassword,
    login: vi.fn(),
    user: { email: "ada@gmail.com", profile: { display_name: "Ada", timezone } },
  }),
}));

import AccountSettingsView from "../components/views/AccountSettingsView";
import Login from "../pages/Login";
import { markPasswordChanged } from "../utils/passwordChangedNotice";

beforeEach(() => {
  timezone = "Europe/Berlin";
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function renderSettings() {
  render(
    <MemoryRouter initialEntries={["/settings"]}>
      <AccountSettingsView />
    </MemoryRouter>,
  );
}

function fillPasswords(current: string, next: string, confirm = next) {
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: current } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
}

describe("profile settings (W2)", () => {
  it("shows the saved values and saves changes to the account", async () => {
    updateProfile.mockResolvedValue(undefined);
    renderSettings();
    expect(screen.getByLabelText("Time zone")).toHaveValue("Europe/Berlin");
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: " Countess " } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(updateProfile).toHaveBeenCalledWith({
        display_name: "Countess",
        timezone: "Europe/Berlin",
      }),
    );
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });

  it("refuses an empty name and reports a failed save", async () => {
    renderSettings();
    const name = screen.getByLabelText("Display name");
    fireEvent.change(name, { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Enter a name of 1 to 80 characters.")).toBeInTheDocument();
    expect(updateProfile).not.toHaveBeenCalled();

    updateProfile.mockRejectedValueOnce(new Error("Nope"));
    fireEvent.change(name, { target: { value: "Ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
    expect(screen.queryByText("Saved.")).toBeNull();
  });

  it("has no settings that do nothing", () => {
    renderSettings();
    expect(screen.queryByText(/Answer style|Sync extension saves/)).toBeNull();
  });
});

describe("change password (W2)", () => {
  it("checks the new password before sending anything", async () => {
    renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    fillPasswords("", "short", "other");
    expect(await screen.findByText("Enter your current password.")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 10 characters.")).toBeInTheDocument();
    expect(screen.getByText("The passwords don't match.")).toBeInTheDocument();

    fillPasswords("SamePassword1", "SamePassword1");
    expect(
      await screen.findByText("Choose a password different from your current one."),
    ).toBeInTheDocument();
    fillPasswords("OldPassword1", `A1${"x".repeat(71)}`);
    expect(await screen.findByText("Password must be at most 72 characters.")).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("keeps the form on a wrong current password, then sends the right one", async () => {
    renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    const wrong = new AxiosError("wrong");
    wrong.response = { status: 401, data: { error: { code: "AUTH_INVALID_CREDENTIALS" } } } as never;
    changePassword.mockRejectedValueOnce(wrong);
    fillPasswords("WrongPassword1", "BrandNewPass2");
    expect(
      await screen.findByText("That password is not right, so nothing was changed."),
    ).toBeInTheDocument();

    changePassword.mockResolvedValueOnce(undefined);
    fillPasswords("OldPassword1", "BrandNewPass2");
    await waitFor(() =>
      expect(changePassword).toHaveBeenLastCalledWith("OldPassword1", "BrandNewPass2"),
    );
  });

  it("confirms the change once on the sign-in page", () => {
    const notice = "Your password was changed. Sign in with the new one.";
    const login = <MemoryRouter><Login /></MemoryRouter>;
    markPasswordChanged();
    render(login);
    expect(screen.getByText(notice)).toBeInTheDocument();
    cleanup();
    render(login);
    expect(screen.queryByText(notice)).toBeNull();
  });
});

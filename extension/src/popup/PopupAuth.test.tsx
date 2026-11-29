import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  extApiFetch: vi.fn(),
  ExtApiError: class ExtApiError extends Error {
    constructor(
      message: string,
      public readonly code: string,
    ) {
      super(message);
    }
  },
}));
vi.mock("../services/extApiClient", () => ({ ...api, API_DISPLAY_URL: "http://localhost:8000" }));
const storage = vi.hoisted(() => ({
  setAccessToken: vi.fn(),
  setRefreshToken: vi.fn(),
  setCachedUser: vi.fn(),
}));
vi.mock("../services/storage", () => storage);

import PopupAuth from "./PopupAuth";

const TOKENS = {
  data: { access_token: "a", refresh_token: "r", user: { id: "u", email: "ada@acme.in" } },
};

beforeEach(() => {
  vi.stubGlobal("chrome", { runtime: { sendMessage: vi.fn() }, tabs: { create: vi.fn() } });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("email verification in the popup (W8)", () => {
  it("asks for the code, keeps no tokens before it, and signs in after it", async () => {
    const onAuthChange = vi.fn();
    api.extApiFetch.mockRejectedValueOnce(
      new api.ExtApiError("Enter the code", "AUTH_EMAIL_NOT_VERIFIED"),
    );
    const { container } = render(<PopupAuth onAuthChange={onAuthChange} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@acme.in" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Analytical1Engine" } });
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    expect(await screen.findByRole("heading", { name: "Confirm your email" })).toBeInTheDocument();
    expect(storage.setAccessToken).not.toHaveBeenCalled();

    api.extApiFetch.mockResolvedValueOnce({ data: {} }).mockResolvedValueOnce(TOKENS);
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm email" }));
    await waitFor(() => expect(onAuthChange).toHaveBeenCalledWith(true));
    const calls = api.extApiFetch.mock.calls.map(([path]) => path);
    expect(calls).toEqual(["/auth/login", "/auth/verify-email", "/auth/login"]);
    expect(storage.setAccessToken).toHaveBeenCalledWith("a");
  });

  it("shows a wrong code and stays on the step", async () => {
    api.extApiFetch.mockRejectedValueOnce(
      new api.ExtApiError("Enter the code", "AUTH_EMAIL_NOT_VERIFIED"),
    );
    const { container } = render(<PopupAuth onAuthChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@acme.in" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Analytical1Engine" } });
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    await screen.findByLabelText("Code");
    api.extApiFetch.mockRejectedValueOnce(new api.ExtApiError("That code is wrong.", "AUTH_CODE_INVALID"));
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm email" }));
    expect(await screen.findByText("That code is wrong.")).toBeInTheDocument();
    expect(storage.setAccessToken).not.toHaveBeenCalled();
  });
});

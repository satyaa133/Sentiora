import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

const register = vi.fn();
const login = vi.fn();
const verifyEmail = vi.fn();
const resendVerification = vi.fn();
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ register, login }) }));
vi.mock("../services/verificationService", () => ({
  verifyEmail: (...args: unknown[]) => verifyEmail(...args),
  resendVerification: (...args: unknown[]) => resendVerification(...args),
}));

import Login from "../pages/Login";
import SignUp from "../pages/SignUp";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

function apiError(status: number, code: string, message: string) {
  const error = new AxiosError(message);
  error.response = { status, data: { error: { code, message } } } as never;
  return error;
}

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/signup" element={<SignUp />} />
        <Route path="/login" element={<Login />} />
        <Route path="/onboarding" element={<p>Onboarding</p>} />
        <Route path="/dashboard" element={<p>Dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function signUp() {
  open("/signup");
  fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Ada Lovelace" } });
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "ada@acme.in" } });
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "Analytical1Engine" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

function enter(code: string) {
  fireEvent.change(screen.getByLabelText("Code"), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm email" }));
}

describe("email verification (W8)", () => {
  it("is skipped when the server doesn't ask for it", async () => {
    register.mockResolvedValue(false);
    login.mockResolvedValue({});
    await signUp();
    expect(await screen.findByText("Onboarding")).toBeInTheDocument();
    expect(verifyEmail).not.toHaveBeenCalled();
  });

  it("asks for the code after sign-up and signs in only once it is right", async () => {
    register.mockResolvedValue(true);
    login.mockResolvedValue({});
    await signUp();
    expect(await screen.findByText("ada@acme.in")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();

    enter("12");
    expect(await screen.findByText("Enter the 6 digits from the email.")).toBeInTheDocument();
    expect(verifyEmail).not.toHaveBeenCalled();

    verifyEmail.mockRejectedValueOnce(apiError(400, "AUTH_CODE_INVALID", "That code is wrong or has expired."));
    enter("111111");
    expect(await screen.findByText("That code is wrong or has expired.")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();

    verifyEmail.mockResolvedValueOnce(undefined);
    enter("12 34-56");
    await waitFor(() => expect(verifyEmail).toHaveBeenLastCalledWith("ada@acme.in", "123456"));
    expect(await screen.findByText("Onboarding")).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith("ada@acme.in", "Analytical1Engine");
  });

  it("picks up an unfinished sign-up at sign-in", async () => {
    login.mockRejectedValueOnce(apiError(403, "AUTH_EMAIL_NOT_VERIFIED", "Enter the code"));
    open("/login");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@acme.in" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Analytical1Engine" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Confirm your email" })).toBeInTheDocument();
    verifyEmail.mockResolvedValueOnce(undefined);
    login.mockResolvedValueOnce({ onboarding_completed: true });
    enter("123456");
    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
  });

  it("makes people wait a minute between codes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    register.mockResolvedValue(true);
    await signUp();
    await screen.findByText("ada@acme.in");
    const button = () => screen.getByRole("button", { name: /New code in|Send a new code/ });
    expect(button()).toBeDisabled();
    for (let second = 0; second < 61; second += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }
    expect(button()).toBeEnabled();
    resendVerification.mockResolvedValueOnce(undefined);
    fireEvent.click(button());
    expect(await screen.findByText(/A new code is on its way/)).toBeInTheDocument();
    expect(resendVerification).toHaveBeenCalledWith("ada@acme.in");
    expect(button()).toBeDisabled();
  });
});

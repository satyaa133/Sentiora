import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const joinWaitlist = vi.fn();
let isAuthenticated = false;
vi.mock("../services/planService", () => ({
  joinWaitlist: (...args: unknown[]) => joinWaitlist(...args),
}));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ isAuthenticated }) }));

import { PLANS, rupees, yearlySaving } from "../content/plans";
import Pricing from "../pages/Pricing";
import { isKnownPath } from "../routes";

beforeEach(() => {
  isAuthenticated = false;
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

function open() {
  return render(
    <MemoryRouter>
      <Pricing />
    </MemoryRouter>,
  );
}

function card(name: string): HTMLElement {
  return screen.getByRole("heading", { level: 2, name }).closest("li") as HTMLElement;
}

describe("plans (D19)", () => {
  it("are the approved beta prices and limits", () => {
    expect(
      PLANS.map((p) => [p.id, p.price?.monthly, p.price?.yearly, p.aiAnswers, p.aiSummaries, p.saves]),
    ).toEqual([
      ["free", undefined, undefined, "10 a day", "15 a day", "500"],
      ["student", 99, 999, "60 a day", "100 a day", "Unlimited"],
      ["plus", 249, 2499, "100 a day", "150 a day", "Unlimited"],
      ["pro", 599, 5999, "300 a day, fair use", "Fair use", "Unlimited"],
    ]);
    expect(rupees(2499)).toBe("₹2,499");
    expect(yearlySaving({ monthly: 249, yearly: 2499 })).toBe(489);
  });
});

describe("pricing page (W5)", () => {
  it("shows monthly prices, then yearly ones with the saving", () => {
    open();
    expect(isKnownPath("/pricing")).toBe(true);
    expect(card("Plus")).toHaveTextContent("₹249 / month");
    fireEvent.click(screen.getByRole("radio", { name: "Yearly" }));
    expect(card("Plus")).toHaveTextContent("₹2,499 / year");
    expect(card("Plus")).toHaveTextContent("Saves ₹489 a year");
    expect(card("Free")).not.toHaveTextContent(/Saves ₹/);
  });

  it("says prices are beta, nothing is charged and limits haven't started", () => {
    const { container } = open();
    expect(container.textContent).toMatch(/beta prices and may change/);
    expect(container.textContent).toMatch(/Nothing is charged today/);
    expect(container.textContent).not.toMatch(/most popular|limited time|best model|buy now|TODO/i);
  });

  it("sends signed-out visitors to sign up and never calls the API", () => {
    open();
    expect(within(card("Free")).getByRole("link", { name: "Start free" })).toHaveAttribute("href", "/signup");
    const join = within(card("Pro")).getByRole("link", { name: "Sign up to join the Pro waitlist" });
    expect(join).toHaveAttribute("href", "/signup");
    expect(screen.queryByRole("button", { name: /waitlist/ })).toBeNull();
    expect(joinWaitlist).not.toHaveBeenCalled();
  });

  it("joins once, confirms it, and lets the choice change", async () => {
    isAuthenticated = true;
    joinWaitlist.mockResolvedValue(undefined);
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Yearly" }));
    fireEvent.click(within(card("Student")).getByRole("button"));
    expect(
      await screen.findByText("You're on the Student (yearly) waitlist. Nothing is charged."),
    ).toBeInTheDocument();
    expect(joinWaitlist).toHaveBeenCalledWith("student", "yearly");
    expect(within(card("Student")).getByRole("button")).toBeDisabled();

    fireEvent.click(within(card("Pro")).getByRole("button"));
    await waitFor(() => expect(joinWaitlist).toHaveBeenLastCalledWith("pro", "yearly"));
    await waitFor(() => expect(within(card("Student")).getByRole("button")).toBeEnabled());
  });

  it("reports a failure and stays usable", async () => {
    isAuthenticated = true;
    const error = new AxiosError("limit");
    error.response = { status: 429, data: { error: { code: "RATE_LIMITED", message: "Too many requests." } } } as never;
    joinWaitlist.mockRejectedValueOnce(error);
    open();
    fireEvent.click(within(card("Plus")).getByRole("button"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests.");
    expect(within(card("Plus")).getByRole("button")).toBeEnabled();
  });
});

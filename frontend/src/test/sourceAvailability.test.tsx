import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import ConnectedSourcesView from "../components/views/ConnectedSourcesView";
import Onboarding from "../pages/Onboarding";
import type * as MemoryService from "../services/memoryService";
import { AVAILABLE_SOURCES } from "../types/sourcePreferences";

const completeOnboardingMock = vi.fn();
const updateSourcePreference = vi.fn();
let chatgpt = "not_connected";

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    completeOnboarding: completeOnboardingMock,
    updateSourcePreference,
    user: { source_preferences: { webpages: "paused", notion: "active", chatgpt } },
  }),
}));

vi.mock("../services/memoryService", async (importOriginal) => {
  const actual = await importOriginal<typeof MemoryService>();
  return { ...actual, createMemoryItem: vi.fn().mockResolvedValue({}) };
});

afterEach(() => {
  cleanup();
  completeOnboardingMock.mockReset();
  updateSourcePreference.mockReset();
  chatgpt = "not_connected";
});

const PLANNED = /Notion|Twitter|LinkedIn|Coming soon/;

describe("available sources", () => {
  it("lists only what can be saved today", () => {
    expect(AVAILABLE_SOURCES.map((s) => s.id).sort()).toEqual(["pdf", "webpages", "youtube"]);
  });
});

describe("Onboarding sources step", () => {
  function renderOnboarding() {
    render(
      <MemoryRouter>
        <Onboarding />
      </MemoryRouter>,
    );
  }

  function next(times: number) {
    for (let i = 0; i < times; i += 1) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    }
  }

  it("starts a new account at step 1 and goes through every step in order", () => {
    renderOnboarding();
    for (const step of ["1 of 4", "2 of 4", "3 of 4", "4 of 4"]) {
      expect(screen.getAllByText(new RegExp(`Step ${step}`)).length).toBeGreaterThan(0);
      if (step !== "4 of 4") next(1);
    }
    expect(completeOnboardingMock).not.toHaveBeenCalled();
  });

  it("explains saving without switches or planned sources", async () => {
    renderOnboarding();
    next(2);
    expect(await screen.findByText("Web pages")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText(PLANNED)).toBeNull();
  });

  it("finishes setup with the available sources", async () => {
    completeOnboardingMock.mockResolvedValue(undefined);
    renderOnboarding();
    next(3);
    fireEvent.click(screen.getByRole("button", { name: /Go to Home/ }));

    await waitFor(() => expect(completeOnboardingMock).toHaveBeenCalledTimes(1));
    const submitted = completeOnboardingMock.mock.calls[0]?.[0] as string[];
    expect([...submitted].sort()).toEqual(["pdf", "webpages", "youtube"]);
  });
});

describe("ConnectedSourcesView", () => {
  it("shows every available source, whatever old preferences say", () => {
    render(<ConnectedSourcesView />);
    for (const source of AVAILABLE_SOURCES) {
      expect(screen.getByRole("heading", { name: source.name })).toBeInTheDocument();
    }
    expect(screen.queryByText(PLANNED)).toBeNull();
  });

  it("has no pause, connect or add controls, because saving is always a click", () => {
    render(<ConnectedSourcesView />);
    expect(screen.queryByRole("button", { name: /Pause|Resume|Connect|Add a source/ })).toBeNull();
    expect(screen.getByText(/Nothing is saved on its own/)).toBeInTheDocument();
  });
});

describe("AI chats opt-in (D20)", () => {
  const toggle = () =>
    screen.getByRole("switch", { name: "Let me save ChatGPT, Claude and Gemini chats" });

  it.each(["not_connected", "paused", ""])("is off when the preference is %j", (value) => {
    chatgpt = value;
    render(<ConnectedSourcesView />);
    expect(toggle()).not.toBeChecked();
  });

  it("turns on and off through the account's preference", async () => {
    updateSourcePreference.mockResolvedValue(undefined);
    render(<ConnectedSourcesView />);
    fireEvent.click(toggle());
    await waitFor(() => expect(updateSourcePreference).toHaveBeenCalledWith("chatgpt", "active"));
    cleanup();
    chatgpt = "active";
    render(<ConnectedSourcesView />);
    expect(toggle()).toBeChecked();
    fireEvent.click(toggle());
    await waitFor(() =>
      expect(updateSourcePreference).toHaveBeenLastCalledWith("chatgpt", "not_connected"),
    );
  });

  it("says when it could not be changed", async () => {
    updateSourcePreference.mockRejectedValueOnce(new Error("Nope"));
    render(<ConnectedSourcesView />);
    fireEvent.click(toggle());
    expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
  });
});

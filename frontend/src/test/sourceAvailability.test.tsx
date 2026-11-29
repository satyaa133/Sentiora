import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import ConnectedSourcesView from "../components/views/ConnectedSourcesView";
import Onboarding from "../pages/Onboarding";
import type * as MemoryService from "../services/memoryService";
import { AVAILABLE_SOURCES } from "../types/sourcePreferences";

const completeOnboardingMock = vi.fn();

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    completeOnboarding: completeOnboardingMock,
    user: { source_preferences: { webpages: "paused", notion: "active" } },
  }),
}));

vi.mock("../services/memoryService", async (importOriginal) => {
  const actual = await importOriginal<typeof MemoryService>();
  return { ...actual, createMemoryItem: vi.fn().mockResolvedValue({}) };
});

afterEach(() => {
  cleanup();
  completeOnboardingMock.mockReset();
});

const PLANNED = /Notion|GitHub|Twitter|LinkedIn|Substack|ChatGPT|Coming soon/;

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

  it("explains saving without switches or planned sources", async () => {
    renderOnboarding();
    expect(await screen.findByText("Web pages")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText(PLANNED)).toBeNull();
  });

  it("finishes setup with the available sources", async () => {
    completeOnboardingMock.mockResolvedValue(undefined);
    renderOnboarding();
    fireEvent.click(await screen.findByRole("button", { name: /Continue/ }));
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

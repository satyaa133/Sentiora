import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reportError = vi.fn();
vi.mock("../errorTracking", () => ({ reportError: (error: unknown) => reportError(error) }));

import ErrorBoundary from "../components/ErrorBoundary";

function Broken({ message = "boom" }: { message?: string }): never {
  throw new Error(message);
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  reportError.mockReset();
});

describe("crash screens (W7)", () => {
  it("shows a way out instead of a blank page, hides the error text, and reports it", () => {
    render(
      <ErrorBoundary>
        <Broken message="secret page text" />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Something broke here.");
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
    expect(document.body.textContent).not.toContain("secret page text");
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it("explains a page that could not be downloaded", () => {
    render(
      <ErrorBoundary>
        <Broken message="Failed to fetch dynamically imported module: /assets/x.js" />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("This page didn't load.");
  });

  it("recovers when the user moves on, and keeps the rest of the app", () => {
    const { rerender } = render(
      <>
        <p>Sidebar</p>
        <ErrorBoundary scope="view" resetKey="timeline">
          <Broken />
        </ErrorBoundary>
      </>,
    );
    expect(screen.getByText("Sidebar")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    rerender(
      <>
        <p>Sidebar</p>
        <ErrorBoundary scope="view" resetKey="sources">
          <p>Sources</p>
        </ErrorBoundary>
      </>,
    );
    expect(screen.getByText("Sources")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a broken mascot disappears quietly", () => {
    const { container } = render(
      <ErrorBoundary scope="silent">
        <Broken />
      </ErrorBoundary>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

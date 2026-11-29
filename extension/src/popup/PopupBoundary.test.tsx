import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PopupBoundary from "./PopupBoundary";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("a crashed popup explains itself and can try again", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  let broken = true;
  function Maybe() {
    if (broken) throw new Error("secret page text");
    return <p>Popup</p>;
  }
  render(
    <PopupBoundary>
      <Maybe />
    </PopupBoundary>,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("Nothing was saved.");
  expect(document.body.textContent).not.toContain("secret");
  broken = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(screen.getByText("Popup")).toBeInTheDocument();
});

describe("content script", () => {
  it("never loads error tracking: it runs inside the pages people read", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    for (const file of readdirSync("src/content").filter((name) => !name.includes(".test."))) {
      expect(readFileSync(`src/content/${file}`, "utf8"), file).not.toMatch(/errorTracking|sentry/i);
    }
  });
});

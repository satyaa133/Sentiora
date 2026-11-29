import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import PageMeta from "../components/PageMeta";
import { PUBLIC_PAGES } from "../content/legal/pages";
import { pageMetaFor, sitemapPaths } from "../pageMeta";
import { DASHBOARD_PATHS, isKnownPath } from "../routes";

afterEach(cleanup);

function visit(path: string) {
  cleanup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <PageMeta />
    </MemoryRouter>,
  );
}

const robots = () => document.head.querySelector('meta[name="robots"]')?.getAttribute("content");

describe("page titles and search visibility (W7)", () => {
  it("gives every public page its own title and description", () => {
    const paths = sitemapPaths();
    const titles = paths.map((path) => pageMetaFor(path).title);
    expect(new Set(titles).size).toBe(paths.length);
    for (const path of paths) {
      const meta = pageMetaFor(path);
      expect(meta.description?.length, path).toBeGreaterThan(20);
      expect(meta.noindex, path).toBe(false);
      expect(isKnownPath(path), path).toBe(true);
    }
    for (const page of PUBLIC_PAGES) expect(paths).toContain(page.path);
  });

  it("keeps app, reset and unknown pages out of search", () => {
    for (const path of [...DASHBOARD_PATHS, "onboarding", "forgot-password", "reset-password", "nope"]) {
      expect(pageMetaFor(`/${path}`).noindex, path).toBe(true);
      expect(sitemapPaths()).not.toContain(`/${path}`);
    }
    expect(pageMetaFor("/nope").title).toBe("Page not found · Sentiora");
  });

  it("follows the route and leaves nothing behind", () => {
    visit("/settings");
    expect(document.title).toBe("Settings · Sentiora");
    expect(robots()).toBe("noindex");
    expect(document.head.querySelector('meta[name="description"]')).toBeNull();
    visit("/pricing/");
    expect(document.title).toBe("Pricing · Sentiora");
    expect(robots()).toBeUndefined();
    expect(document.head.querySelector('meta[name="description"]')).not.toBeNull();
  });
});

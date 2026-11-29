import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { assertReadyForLaunch, isPublicAppUrl } from "../../../scripts/launch-check.mjs";
import { FOOTER_COLUMNS } from "../components/landing/links";
import { COMPANY_LABELS } from "../content/company";
import { PUBLIC_PAGES } from "../content/legal/pages";
import PublicInfoPage from "../pages/PublicInfoPage";
import { INFO_PATHS, isKnownPath } from "../routes";

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function open(path: string) {
  return render(
    <MemoryRouter>
      <PublicInfoPage path={path} />
    </MemoryRouter>,
  );
}

const source = JSON.stringify(PUBLIC_PAGES);

describe("company and legal pages (W4)", () => {
  it("has a route for every page and a page for every route", () => {
    expect(PUBLIC_PAGES.map((page) => page.path.slice(1)).sort()).toEqual([...INFO_PATHS].sort());
  });

  it.each(PUBLIC_PAGES.map((page) => page.path))("%s renders with one title and no dead links", (path) => {
    const { container } = open(path);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    for (const link of container.querySelectorAll("a")) {
      const href = link.getAttribute("href") ?? "";
      expect(href).not.toBe("#");
      if (href.startsWith("/")) expect(isKnownPath(href.split("#")[0] || "/"), href).toBe(true);
    }
    expect(container.textContent).not.toMatch(/TODO|coming soon|lorem|\{\{/i);
  });

  it("marks unknown company details instead of inventing them, and says it is a draft", () => {
    const { container } = open("/privacy-policy");
    expect(screen.getByRole("note")).toHaveTextContent("Draft, not yet in force");
    expect(container.querySelector("mark")).toHaveTextContent("to be confirmed");
  });

  it("uses only known company fields", () => {
    for (const [, field] of source.matchAll(/\{\{(\w+)\}\}/g)) {
      expect(Object.keys(COMPANY_LABELS)).toContain(field);
    }
  });

  it("claims no certification, customers or automatic saving", () => {
    expect(source).not.toMatch(/ISO ?27001|SOC ?2|GDPR.compliant|trusted by|bank.grade|military/i);
    expect(source).not.toMatch(/saves? (pages )?automatically|end-to-end encrypt/i);
  });
});

describe("contact page", () => {
  it("gives one mail address, once, while every topic shares it", () => {
    const { container } = open("/contact");
    const mails = [...container.querySelectorAll('a[href^="mailto:"]')];
    expect(mails.map((mail) => mail.getAttribute("href"))).toEqual(["mailto:support@sentiora.space"]);
    for (const topic of [/account/, /privacy/, /complaints/, /security/]) {
      expect(container.querySelector("main")?.textContent).toMatch(topic);
    }
  });

  it("shows the address on the pages that promise one", () => {
    for (const path of ["/privacy-policy", "/terms", "/refunds", "/security"]) {
      const { container } = open(path);
      expect(container.querySelector('a[href="mailto:support@sentiora.space"]'), path).not.toBeNull();
      cleanup();
    }
  });
});

describe("footer", () => {
  it("links every company and legal page", () => {
    const hrefs = FOOTER_COLUMNS.flatMap((column) => column.links.map((link) => link.href));
    for (const page of PUBLIC_PAGES) expect(hrefs).toContain(page.path);
    open("/terms");
    const legal = screen.getByRole("navigation", { name: "Legal" });
    expect(within(legal).getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
      "href",
      "/privacy-policy",
    );
  });
});

describe("launch check", () => {
  it("stops a build for a public address while details are missing", () => {
    expect(() => assertReadyForLaunch("https://sentiora.space", ["address"])).toThrow(/address/);
    expect(() => assertReadyForLaunch("https://sentiora.space", [])).not.toThrow();
  });

  it("leaves local, test and unset builds alone", () => {
    for (const url of ["", "http://localhost:5173", "http://127.0.0.1:8080", "http://app.test"]) {
      expect(isPublicAppUrl(url), url).toBe(false);
      expect(() => assertReadyForLaunch(url, ["address"])).not.toThrow();
    }
  });
});

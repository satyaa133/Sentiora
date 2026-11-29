import { expect, test } from "@playwright/test";

// W4: every public page opens, fits a phone, and has no dead link.

const PATHS = ["/", "/privacy-policy", "/terms", "/refunds", "/cookies", "/security", "/subprocessors", "/about", "/contact"];

for (const path of PATHS) {
  test(`Public page ${path} fits a phone and its links work`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    const hrefs = await page.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(hrefs.filter((href) => !href || href === "#")).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("Footer links open their page at the top, and back to a landing section", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Terms" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { level: 1, name: "Terms of service" })).toBeInViewport();
  await page.getByRole("contentinfo").getByRole("link", { name: "Questions" }).click();
  await expect(page).toHaveURL(/\/#faq$/);
  await expect(page.getByRole("heading", { name: "Questions" })).toBeInViewport();
});

import { expect, test } from "@playwright/test";

// W4: every public page opens, fits a phone, and has no dead link.

const PATHS = ["/", "/pricing", "/privacy-policy", "/terms", "/refunds", "/cookies", "/security", "/subprocessors", "/about", "/contact"];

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

test("Header fits a tablet", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await page.goto("/");
  const button = page.getByRole("banner").getByRole("link", { name: "Get started free" });
  const box = await button.boundingBox();
  expect((box?.x ?? 999) + (box?.width ?? 0)).toBeLessThanOrEqual(800);
});

test("Pricing: a signed-in user joins the waitlist", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("E2E Waitlist");
  await page.getByLabel("Email").fill(`e2e_wait_${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("MemoryPassword123!");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding/);

  await page.goto("/pricing");
  await page.getByText("Yearly", { exact: true }).click();
  await expect(page.getByText("₹2,499")).toBeVisible();
  await page.getByRole("button", { name: "Join the Plus waitlist" }).click();
  await expect(page.getByText("You're on the Plus (yearly) waitlist.")).toBeVisible();
});

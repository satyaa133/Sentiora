import { expect, test } from "@playwright/test";

// W2: settings survive a reload, and a changed password replaces the old one.

test("UI: profile persists and the password can be changed", async ({ page }) => {
  const email = `e2e_account_${Date.now()}@example.com`;
  const oldPassword = "MemoryPassword123!";
  const newPassword = "ChangedPassword456!";

  await page.goto("/signup");
  await page.getByLabel("Full name").fill("E2E Account");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(oldPassword);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  for (let step = 0; step < 6 && !/\/dashboard/.test(page.url()); step += 1) {
    await page.getByRole("button", { name: /^(Continue|Go to Home)/ }).first().click();
    await page.waitForTimeout(300);
  }
  await expect(page).toHaveURL(/\/dashboard/);

  await page.goto("/settings");
  await page.getByLabel("Display name").fill("Renamed User");
  await page.getByLabel("Time zone").selectOption("Europe/Berlin");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Display name")).toHaveValue("Renamed User");
  await expect(page.getByLabel("Time zone")).toHaveValue("Europe/Berlin");

  // A wrong current password is sent once and keeps the user signed in.
  let attempts = 0;
  page.on("request", (request) => {
    if (request.method() === "PUT" && request.url().endsWith("/auth/change-password")) attempts += 1;
  });
  await page.getByRole("button", { name: "Change password" }).click();
  const form = page.getByRole("form", { name: "Change password" });
  await form.getByLabel("Current password").fill("NotMyPassword1");
  await form.getByLabel("New password", { exact: true }).fill(newPassword);
  await form.getByLabel("Confirm new password").fill(newPassword);
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That password is not right, so nothing was changed.")).toBeVisible();
  expect(attempts).toBe(1);

  await form.getByLabel("Current password").fill(oldPassword);
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText("Your password was changed.")).toBeVisible();

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(oldPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
});

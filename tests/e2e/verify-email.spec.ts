import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

// W8, with verification switched on: `npm run test:e2e:verify`. Skipped in the
// normal run, where sign-up needs no code.
test.skip(process.env.E2E_VERIFY_EMAIL !== "true", "needs E2E_VERIFY_EMAIL=true");

const OUTBOX = join(tmpdir(), `sentiora-e2e-outbox-${process.env.E2E_API_PORT ?? 8100}.jsonl`);

async function codeFor(address: string): Promise<string> {
  let code = "";
  await expect
    .poll(
      () => {
        try {
          const mails = readFileSync(OUTBOX, "utf8").trim().split("\n").map((line) => JSON.parse(line));
          code = /^(\d{6})$/m.exec(mails.filter((m) => m.to === address).pop()?.text ?? "")?.[1] ?? "";
        } catch {
          code = "";
        }
        return code;
      },
      { timeout: 15_000 },
    )
    .not.toBe("");
  return code;
}

test("UI: sign-up needs the emailed code, also when finished later at sign-in", async ({ page }) => {
  const email = `e2e_verify_${Date.now()}@example.com`;
  const password = "MemoryPassword123!";
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("E2E Verify");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  const code = await codeFor(email);

  // Nothing is open before the code is entered.
  expect(await page.evaluate(() => localStorage.getItem("refresh_token"))).toBeNull();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await page.getByLabel("Code").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByText(/wrong or has expired/)).toBeVisible();
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
});

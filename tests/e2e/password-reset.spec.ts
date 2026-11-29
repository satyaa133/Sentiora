import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

// W3: forgot password → emailed link → new password → old session is refused.
// Emails go to a file (backend/tests/e2e_email.py), never to a provider.

const OUTBOX = join(tmpdir(), `sentiora-e2e-outbox-${process.env.E2E_API_PORT ?? 8100}.jsonl`);

async function emailTo(address: string, subject: RegExp): Promise<string> {
  let text = "";
  await expect
    .poll(
      () => {
        try {
          const mails = readFileSync(OUTBOX, "utf8").trim().split("\n").map((line) => JSON.parse(line));
          text = mails.find((m) => m.to === address && subject.test(m.subject))?.text ?? "";
        } catch {
          text = "";
        }
        return text;
      },
      { timeout: 15_000 },
    )
    .not.toBe("");
  return text;
}

test("UI: a forgotten password is reset from the emailed link, once", async ({ page, request }) => {
  const email = `e2e_reset_${Date.now()}@example.com`;
  const oldPassword = "MemoryPassword123!";
  const newPassword = "ResetPassword456!";

  await page.goto("/signup");
  await page.getByLabel("Full name").fill("E2E Reset");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(oldPassword);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  const oldRefresh = await page.evaluate(() => localStorage.getItem("refresh_token"));

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/If that address has a Sentiora account/)).toBeVisible();

  const link = /http\S+#token=\S+/.exec(await emailTo(email, /^Reset/))?.[0] ?? "";
  const requested: string[] = [];
  page.on("request", (r) => requested.push(r.url()));
  await page.goto(link);
  // The token leaves the address bar and never travels in a URL.
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText("Your password was changed.")).toBeVisible();
  expect(requested.filter((url) => url.includes("token="))).toEqual([]);
  await emailTo(email, /was changed$/);

  const api = process.env.E2E_API_BASE_URL;
  const refresh = await request.post(`${api}/api/v1/auth/refresh-token`, {
    data: { refresh_token: oldRefresh },
  });
  expect(refresh.status()).toBe(401);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);

  // Used links are refused.
  await page.goto("about:blank");
  await page.goto(link);
  await page.getByLabel("New password", { exact: true }).fill("AnotherPassword789!");
  await page.getByLabel("Confirm new password").fill("AnotherPassword789!");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText(/expired or was already used/)).toBeVisible();
});

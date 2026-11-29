// Playwright run with email verification switched on (REBUILD_PLAN W8).
import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["playwright", "test", "verify-email"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, E2E_VERIFY_EMAIL: "true" },
});
process.exit(result.status ?? 1);

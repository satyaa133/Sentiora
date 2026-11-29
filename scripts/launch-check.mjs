// Stops a build for a public address while the company and legal pages are drafts
// (REBUILD_PLAN W4). Run by the web build (frontend/vite.config.ts) and by
// `npm run check:launch`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Company fields still unknown, including the legal review date. */
export function missingCompanyDetails(
  file = path.join(root, "frontend/src/content/company.json"),
) {
  const details = JSON.parse(fs.readFileSync(file, "utf8"));
  return Object.keys(details).filter((key) => !String(details[key] ?? "").trim());
}

/** True for an address real users could open. */
export function isPublicAppUrl(url) {
  try {
    const { hostname } = new URL(url);
    return !(
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".test")
    );
  } catch {
    return false; // unset
  }
}

export function assertReadyForLaunch(appUrl, missing = missingCompanyDetails()) {
  if (isPublicAppUrl(appUrl) && missing.length > 0) {
    throw new Error(
      `Not ready for ${appUrl}: the legal pages are drafts. ` +
        `Fill in frontend/src/content/company.json: ${missing.join(", ")}`,
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const missing = missingCompanyDetails();
  if (missing.length > 0) {
    console.error(`Not ready to launch. Missing in company.json: ${missing.join(", ")}`);
    process.exit(1);
  }
  console.log("Company and legal details are complete.");
}

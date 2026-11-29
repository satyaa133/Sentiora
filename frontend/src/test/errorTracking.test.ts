import * as Sentry from "@sentry/browser";
import { afterEach, describe, expect, it, vi } from "vitest";

import { safeFilename, safeReport } from "@shared/errors/report";
import { initErrorTracking, reportError, sentryOptions } from "../errorTracking";

const SECRET = "zebracorn";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("error reports (D25)", () => {
  it("are off, and safe to call, without a DSN", async () => {
    vi.stubEnv("VITE_SENTRY_DSN", "");
    expect(await initErrorTracking()).toBe(false);
    expect(() => reportError(new Error("x"))).not.toThrow();
  });

  it("keeps only our own code's paths", () => {
    expect(safeFilename("https://sentiora.space/assets/index-a1B2.js?x=1")).toBe("/assets/index-a1B2.js");
    expect(safeFilename("chrome-extension://abc/background.js")).toBe("/background.js");
    expect(safeFilename(`https://bank.example/${SECRET}`)).toBe("[hidden]");
    expect(safeFilename(undefined)).toBe("[hidden]");
  });

  it("rebuilds a report without messages, requests, users or extra fields", () => {
    const report = safeReport(
      {
        event_id: "1",
        platform: "javascript",
        exception: {
          values: [
            {
              type: `Not a class ${SECRET}`,
              value: `Question: ${SECRET}`,
              stacktrace: { frames: [{ filename: `https://x/${SECRET}`, function: `at ${SECRET}?q=`, lineno: 3, vars: { SECRET } }] },
            },
          ],
        },
        message: SECRET,
        request: { url: `https://x/${SECRET}` },
        user: { email: `${SECRET}@example.com` },
        breadcrumbs: [{ message: SECRET }],
        extra: { SECRET },
      } as never,
      "web",
    );
    expect(JSON.stringify(report)).not.toContain(SECRET);
    expect(report.exception.values[0]?.type).toBe("Error");
  });

  it("sends nothing private: the exact bytes Sentry would receive", async () => {
    const sent: string[] = [];
    const client = Sentry.init({
      ...sentryOptions("https://key@o1.ingest.sentry.io/1", "web"),
      integrations: [],
      transport: () => ({
        send: async (envelope) => {
          sent.push(JSON.stringify(envelope));
          return {};
        },
        flush: async () => true,
      }),
    });
    window.history.replaceState(null, "", `/ask?q=${SECRET}`);
    Sentry.setUser({ id: SECRET, email: `${SECRET}@example.com` });
    Sentry.setTag("note", SECRET);
    Sentry.addBreadcrumb({ message: SECRET });
    Sentry.captureException(new TypeError(`Could not save ${SECRET} https://x/${SECRET}`));
    await client?.flush(1000);
    window.history.replaceState(null, "", "/");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("TypeError");
    expect(sent[0]).not.toContain(SECRET);
    expect(sent[0]).not.toMatch(/user_agent|"cookies"|"headers"|"user"/i);
  });
});

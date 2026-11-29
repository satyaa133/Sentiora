import type { BrowserOptions } from "@sentry/browser";

import { safeReport } from "@shared/errors/report";

/**
 * Error reports to Sentry, off unless VITE_SENTRY_DSN was set at build time
 * (REBUILD_PLAN W7). Every report is rebuilt by safeReport.
 */
export function sentryOptions(dsn: string, component: string): BrowserOptions {
  return {
    dsn,
    environment: import.meta.env.MODE,
    // Only uncaught errors: no breadcrumbs, sessions, request or page context.
    defaultIntegrations: false,
    maxBreadcrumbs: 0,
    tracesSampleRate: 0,
    sendClientReports: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: (event) => safeReport(event, component) as unknown as typeof event,
  };
}

let capture: ((error: unknown) => void) | null = null;

/** Loaded on demand, so a build without a DSN ships none of Sentry. */
export async function initErrorTracking(): Promise<boolean> {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return false;
  // Named imports, so the rest of the SDK is left out of the chunk.
  const { captureException, globalHandlersIntegration, init } = await import("@sentry/browser");
  init({
    ...sentryOptions(dsn, "web"),
    integrations: [globalHandlersIntegration({ onerror: true, onunhandledrejection: true })],
  });
  capture = (error) => captureException(error);
  return true;
}

/** Report an error a boundary caught; nothing happens when tracking is off. */
export function reportError(error: unknown): void {
  try {
    capture?.(error);
  } catch {
    // Reporting must never break the crash screen.
  }
}

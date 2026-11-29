import * as Sentry from "@sentry/browser";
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

/**
 * For the popup and the background worker only. Never the content script, which
 * runs inside the pages people read. Without a DSN the bundler drops Sentry.
 */
export function initErrorTracking(component: "popup" | "background"): void {
  if (!import.meta.env.VITE_SENTRY_DSN) return;
  Sentry.init({
    ...sentryOptions(import.meta.env.VITE_SENTRY_DSN, component),
    // Sentry refuses extensions by default, because scripts injected into pages would
    // pick up those pages' errors. The popup and background are our own pages.
    skipBrowserExtensionCheck: true,
    integrations: [Sentry.globalHandlersIntegration({ onerror: true, onunhandledrejection: true })],
  });
}

export function reportError(error: unknown): void {
  if (!import.meta.env.VITE_SENTRY_DSN) return;
  Sentry.captureException(error);
}

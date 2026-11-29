import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button, Echo, buttonClasses } from "@shared/ui";

import { reportError } from "../errorTracking";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** "page" fills the window, "view" only its place; "silent" shows nothing. */
  scope?: "page" | "view" | "silent";
  /** A change (a new route or tab) clears the crash and tries again. */
  resetKey?: string;
}

interface ErrorBoundaryState {
  error: Error | null;
  resetKey?: string;
}

/** A page's code failed to load: offline, or Sentiora was updated meanwhile. */
function isLoadError(error: Error): boolean {
  return /dynamically imported module|importing a module script failed|unable to preload/i.test(
    error.message,
  );
}

/** Shows a calm screen instead of a blank page when something crashes (W7). */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { error: error instanceof Error ? error : new Error("Unknown error") };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null;
  }

  override componentDidCatch(error: unknown, _info: ErrorInfo): void {
    reportError(error);
  }

  override render(): ReactNode {
    const { error } = this.state;
    const { scope = "page", children } = this.props;
    if (!error) return children;
    if (scope === "silent") return null;
    const loadError = isLoadError(error);
    const Wrapper = scope === "page" ? "main" : "section";
    return (
      <Wrapper
        role="alert"
        className={
          scope === "page"
            ? "flex min-h-screen flex-col items-center justify-center bg-bg px-4 text-center text-fg"
            : "flex flex-col items-center px-4 py-16 text-center text-fg"
        }
      >
        <Echo state="faded" size={scope === "page" ? 140 : 96} still />
        <h1 className="mt-5 font-display text-[28px] font-bold tracking-tight">
          {loadError ? "This page didn't load." : "Something broke here."}
        </h1>
        <p className="mt-2 max-w-md text-[17px] text-muted">
          {loadError
            ? "You may be offline, or Sentiora was just updated. Reloading usually fixes it."
            : "Your saves are safe. Reload the page, and if it keeps happening, tell us from the contact page."}
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button onClick={() => window.location.reload()}>Reload</Button>
          {/* A real navigation, so the app starts fresh. */}
          <a href="/" className={buttonClasses("secondary", "md")}>
            Go to the home page
          </a>
        </div>
      </Wrapper>
    );
  }
}

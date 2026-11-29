import { Component, type ReactNode } from "react";

import { Button, Echo } from "@shared/ui";

import { reportError } from "../shared/errorTracking";

/** A crashed popup says so instead of opening blank (W7). */
export default class PopupBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    reportError(error);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main
        role="alert"
        className="flex min-h-[320px] w-[360px] flex-col items-center justify-center gap-3 bg-surface px-5 text-center text-fg"
      >
        <Echo state="faded" size={72} />
        <h1 className="font-display text-[22px] font-bold tracking-tight">Something broke here.</h1>
        <p className="text-[15px] text-muted">Nothing was saved. Your earlier saves are safe.</p>
        <Button onClick={() => this.setState({ failed: false })}>Try again</Button>
      </main>
    );
  }
}

import { useId, useState } from "react";

import { Button, Echo, IconChevronDown, Tag, cx } from "@shared/ui";

import type { UrlBlockReason } from "../../shared/blocklist";

const REASON: Record<UrlBlockReason | "page" | "internal", string> = {
  internal: "Browser pages, local files and Sentiora itself are never saved.",
  built_in:
    "This looks like a banking, payment, health, ID or sign-in page. Pages like this are always skipped.",
  user: "You blocked this site in Privacy, so Echo skips it.",
  page: "This page looks private, like a sign-in form or a page that asks not to be indexed. Echo skips pages like this.",
};

const SITE_REASON = {
  ai_chats_off:
    "Chats can hold private things, so saving them is off. Turn it on in Sources, then save the ones you want.",
  github_private:
    "On GitHub, Echo saves only READMEs, files, issues, pull requests and discussions of public repositories. This page isn't one, or Echo can't tell.",
};

interface ProtectedViewProps {
  /** Hostname of the blocked page, if known. */
  host: string;
  /** Which blocklist matched the URL; null for page-level checks (password field, noindex). */
  rule: UrlBlockReason | null;
  /** A browser page, local file or Sentiora page rather than a sensitive site. */
  internal?: boolean;
  /** A site's own rule (AI chats, GitHub) refused the page. */
  site?: keyof typeof SITE_REASON | null;
  onOpenSources?: () => void;
  onReviewBlockedSites: () => void;
}

export default function ProtectedView({
  host,
  rule,
  internal = false,
  site = null,
  onOpenSources,
  onReviewBlockedSites,
}: ProtectedViewProps) {
  const [showWhy, setShowWhy] = useState(false);
  const whyId = useId();

  return (
    <section className="flex flex-col items-center px-5 pb-5 pt-7 text-center">
      <Echo state="guarding" size={84} />
      <h1 className="mt-4 font-display text-[22px] font-bold tracking-tight">
        Echo won&apos;t save this page
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        {site && !rule ? SITE_REASON[site] : REASON[internal ? "internal" : (rule ?? "page")]}
      </p>

      {host ? (
        <div className="mt-5 flex w-full items-center justify-between gap-3 rounded-btn bg-raised px-4 py-3">
          <span className="truncate font-mono text-sm text-fg">{host}</span>
          {rule ? (
            <Tag className="shrink-0">{rule === "user" ? "Your rule" : "Built-in rule"}</Tag>
          ) : null}
        </div>
      ) : null}

      {site === "ai_chats_off" && !rule && onOpenSources ? (
        <Button variant="primary" fullWidth onClick={onOpenSources} className="mt-3">
          Open Sources
        </Button>
      ) : null}
      <Button
        variant="secondary"
        fullWidth
        onClick={onReviewBlockedSites}
        className="mt-3"
      >
        Review blocked sites
      </Button>

      <button
        type="button"
        aria-expanded={showWhy}
        aria-controls={whyId}
        onClick={() => setShowWhy((open) => !open)}
        className="mt-2 inline-flex min-h-touch items-center gap-1 text-[15px] font-medium text-link hover:underline"
      >
        Why was this blocked?
        <IconChevronDown
          size={16}
          className={cx("transition-transform", showWhy && "rotate-180")}
        />
      </button>
      <div
        id={whyId}
        hidden={!showWhy}
        className="text-left text-[15px] leading-relaxed text-muted"
      >
        Sentiora skips banking, payment, health, insurance, tax and ID sites it
        recognises, sign-in pages, pages with a visible password field, pages marked
        noindex, private GitHub pages, AI chats unless you turn them on, and any site you
        block in Privacy. This check runs on your device
        before anything is sent.
      </div>
    </section>
  );
}

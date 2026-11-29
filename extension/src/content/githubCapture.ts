import type { WebpageCapturePayload } from "../shared/types";
import { githubRepoPage } from "../shared/siteRules";
import { nodesFrom, payloadFromParts, type PagePart } from "./sitePayload";

/**
 * Rendered text of a public repository page: README, document, issue, pull
 * request, discussion, wiki or release. Never unsent drafts, previews or menus.
 */
function writtenBlocks(): Element[] {
  return [...document.querySelectorAll(".markdown-body")].filter(
    (block) =>
      // The outermost block only: GitHub nests them.
      !block.parentElement?.closest(".markdown-body") &&
      !block.closest(".js-preview-body, [data-testid*='preview'], [role='dialog'], template, [hidden]"),
  );
}

/** A code file's text; GitHub keeps it in a read-only text area. */
function codeFile(): PagePart | null {
  const area = document.querySelector<HTMLTextAreaElement>("#read-only-cursor-text-area");
  const text = area?.value.trim() || area?.textContent?.trim();
  if (!text) return null;
  return { nodes: [{ id: "node-0", type: "code_block", text, order: 0, parent_id: null }] };
}

export function captureGitHub(): WebpageCapturePayload | null {
  const started = performance.now();
  const name = githubRepoPage(window.location.href);
  if (!name) return null;
  const kind = window.location.pathname.split("/").filter(Boolean)[2];
  const thread = kind === "issues" || kind === "pull" || kind === "discussions";
  const parts: PagePart[] = writtenBlocks()
    .map((block) => nodesFrom(block))
    .filter((nodes) => nodes.length > 0)
    .map((nodes, index) => ({
      heading: thread ? (index === 0 ? "Description" : `Comment ${index}`) : undefined,
      nodes,
    }));
  if (parts.length === 0) {
    const file = codeFile();
    if (file) parts.push(file);
  }
  const title = document.title.replace(/^\(\d+\)\s*/, "").replace(/ · GitHub$/, "").trim();
  return payloadFromParts(title || name, parts, started, name.split("/")[0]);
}

import {
  buildPlainTextFromNodes,
  capExtractedContent,
  scoreExtractionQuality,
} from "../shared/captureUtils";
import type { StructuredNode, WebpageCapturePayload } from "../shared/types";
import { extractStructuredNodes } from "./webpageCapture";

const MIN_CONTENT_LENGTH = 50;

/** A titled part of a page: one comment, one chat message, one document. */
export interface PagePart {
  heading?: string;
  nodes: StructuredNode[];
}

/** An element's structured text; its plain text when it has no block markup. */
export function nodesFrom(element: Element): StructuredNode[] {
  // A wrapper, so block elements that are the element itself are read too.
  const wrapper = document.createElement("div");
  wrapper.append(element.cloneNode(true));
  wrapper
    .querySelectorAll("script, style, noscript, template, svg, button, form, textarea, input, [role='dialog'], [hidden], [aria-hidden='true']")
    .forEach((node) => node.remove());
  const nodes = extractStructuredNodes(wrapper);
  if (nodes.length > 0) return nodes;
  const text = wrapper.textContent?.replace(/[ \t]+/g, " ").trim() ?? "";
  return text ? [{ id: "node-0", type: "paragraph", text, order: 0, parent_id: null }] : [];
}

/** One save from a page's parts, or null when there is too little to keep. */
export function payloadFromParts(
  title: string,
  parts: PagePart[],
  started: number,
  author?: string,
): WebpageCapturePayload | null {
  const nodes: StructuredNode[] = [];
  const add = (node: Omit<StructuredNode, "id" | "order" | "parent_id">, parent: string | null) => {
    const id = `node-${nodes.length}`;
    nodes.push({ ...node, id, order: nodes.length, parent_id: parent });
    return id;
  };
  for (const part of parts) {
    if (part.nodes.length === 0) continue;
    const parent = part.heading
      ? add({ type: "heading", text: part.heading, metadata: { level: 2 } }, null)
      : null;
    for (const { type, text, metadata } of part.nodes) add({ type, text, metadata }, parent);
  }
  const content = capExtractedContent(buildPlainTextFromNodes(nodes));
  if (content.length < MIN_CONTENT_LENGTH) return null;
  const method = "fallback_scraper" as const;
  return {
    source_type: "webpage",
    url: window.location.href,
    title,
    content,
    author,
    captured_at: new Date().toISOString(),
    structured_content: nodes,
    extraction: {
      method,
      duration_ms: Math.round(performance.now() - started),
      status: "success",
      ...scoreExtractionQuality(nodes, method, "success"),
    },
  };
}

import type { WebpageCapturePayload } from "../shared/types";
import { aiChatName } from "../shared/siteRules";
import { nodesFrom, payloadFromParts, type PagePart } from "./sitePayload";

/**
 * The messages of the open conversation, in order. There is no fallback to the
 * whole page: it would also save the titles of every other chat in the sidebar.
 */
const MESSAGES: Record<string, { user: string; assistant: string }> = {
  ChatGPT: {
    user: "[data-message-author-role='user']",
    assistant: "[data-message-author-role='assistant']",
  },
  Claude: {
    user: "[data-testid='user-message']",
    assistant: ".font-claude-response, .font-claude-message",
  },
  Gemini: { user: "user-query", assistant: "model-response" },
};

export function captureAiChat(): WebpageCapturePayload | null {
  const started = performance.now();
  const site = aiChatName(window.location.href);
  const selectors = site ? MESSAGES[site] : undefined;
  if (!site || !selectors) return null;
  const either = `${selectors.user}, ${selectors.assistant}`;
  const parts: PagePart[] = [...document.querySelectorAll(either)]
    .filter((element) => !element.parentElement?.closest(either))
    .map((element) => ({
      heading: element.matches(selectors.user) ? "You" : site,
      nodes: nodesFrom(element),
    }));
  // Without a reply there is nothing to keep (an empty or unsent chat).
  if (!parts.some((part) => part.heading === site && part.nodes.length > 0)) return null;
  const title = document.title.replace(/\s*[-|–]\s*(ChatGPT|Claude|Gemini|Google Gemini)\s*$/i, "").trim();
  const name = title && !/^(chatgpt|claude|gemini|google gemini)$/i.test(title) ? title : "Conversation";
  return payloadFromParts(`${site}: ${name}`, parts, started);
}

import { getUrlBlockReason, isPdfUrl } from "../shared/blocklist";
import { aiChatName } from "../shared/siteRules";
import { getSiteReason, type SiteReason } from "./siteGuard";

export type SensitivityReason =
  | "blocked_url"
  | "user_blocked"
  | "noindex"
  | "password_field"
  | SiteReason;

function isVisiblePasswordField(): boolean {
  const passwordInputs = document.querySelectorAll<HTMLInputElement>('input[type="password"]');
  for (const input of passwordInputs) {
    const rect = input.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return true;
    }
  }
  return false;
}

/**
 * Runs in the page before any extraction or message, so a sensitive page never
 * leaves the browser. `userDomains` are the sites blocked in the Privacy Center.
 * `aiChatsAllowed` is the user's opt-in for AI chats (off by default).
 */
export function getPageSensitivityReason(
  userDomains: readonly string[] = [],
  aiChatsAllowed = false,
): SensitivityReason | null {
  const url = window.location.href;
  const blockReason = getUrlBlockReason(url, { allowLocalPdf: isPdfUrl(url), userDomains });

  if (blockReason === "built_in") {
    return "blocked_url";
  }
  if (blockReason === "user") {
    return "user_blocked";
  }

  const siteReason = getSiteReason(url, aiChatsAllowed);
  if (siteReason) return siteReason;

  // Chat sites mark every conversation noindex; here the user turned chats on.
  const noindexMeta = document.querySelector('meta[name="robots"][content*="noindex"]');
  if (noindexMeta && !aiChatName(url)) {
    return "noindex";
  }

  // Manual capture must not bypass password-field protection.
  if (isVisiblePasswordField()) {
    return "password_field";
  }

  return null;
}

export function isCurrentPageSensitive(
  userDomains: readonly string[] = [],
  aiChatsAllowed = false,
): boolean {
  return getPageSensitivityReason(userDomains, aiChatsAllowed) !== null;
}

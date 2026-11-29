import { getPageSensitivityReason, type SensitivityReason } from "./sensitiveGuard";
import { isYoutubeHost, isYoutubeVideoPage, captureYoutube, parseYoutubeVideoUrl } from "./youtubeCapture";
import { isPdfDocument, capturePdf } from "./pdfCapture";
import { captureWebpageTimed } from "./webpageCapture";
import { captureAiChat } from "./aiChatCapture";
import { captureGitHub } from "./githubCapture";
import { isPaywalledPreview } from "./paywall";
import { aiChatName, isGitHubUrl } from "../shared/siteRules";
import { isTrustedAppUrl } from "../shared/appUrl";
import { getAiChatsAllowed, getUserBlockedDomains } from "../services/storage";
import type { CapturePayload, ExtensionMessage, CaptureErrorCode } from "../shared/types";

export type CapturePipelineResult =
  | { status: "saved"; deduplicated?: boolean }
  | { status: "skipped"; reason: "sensitive" | "insufficient_content" | "no_payload" | "signed_out" }
  | { status: "failed"; error: string; errorCode?: CaptureErrorCode };

export type ExtractCaptureResult =
  | { status: "ok"; payload: CapturePayload; extractionMs?: number }
  | {
      status: "skipped";
      reason: "sensitive" | "insufficient_content" | "no_payload" | "paywalled";
      /** Which check refused it, for a "sensitive" skip. */
      detail?: SensitivityReason;
    }
  | { status: "failed"; error: string; errorCode?: CaptureErrorCode };

declare global {
  interface Window {
    __sentioraContentLoaded?: boolean;
  }
}

export async function extractCapturePayload(manualCapture = false): Promise<ExtractCaptureResult> {
  const started = performance.now();
  const userDomains = await getUserBlockedDomains();

  const sensitivity = getPageSensitivityReason(userDomains, await getAiChatsAllowed());
  if (sensitivity) {
    console.info("[Sentiora] Page capture skipped: page flagged as sensitive or blocked.");
    return { status: "skipped", reason: "sensitive", detail: sensitivity };
  }

  if (isYoutubeVideoPage()) {
    try {
      const payload = await captureYoutube(manualCapture);
      if (!payload) {
        return { status: "skipped", reason: "insufficient_content" };
      }
      return { status: "ok", payload, extractionMs: Math.round(performance.now() - started) };
    } catch (err: any) {
      return { status: "failed", errorCode: err.code || "UNKNOWN_ERROR", error: err.message || String(err) };
    }
  }

  if (isPdfDocument()) {
    try {
      const payload = await capturePdf(manualCapture);
      if (!payload) {
        return { status: "skipped", reason: "insufficient_content" };
      }
      return { status: "ok", payload, extractionMs: Math.round(performance.now() - started) };
    } catch (err: any) {
      return { status: "failed", errorCode: err.code || "UNKNOWN_ERROR", error: err.message || String(err) };
    }
  }

  try {
    const url = window.location.href;
    if (aiChatName(url) || isGitHubUrl(url)) {
      const payload = aiChatName(url) ? captureAiChat() : captureGitHub();
      if (!payload) return { status: "skipped", reason: "insufficient_content" };
      return { status: "ok", payload, extractionMs: Math.round(performance.now() - started) };
    }
    if (isPaywalledPreview()) return { status: "skipped", reason: "paywalled" };
    const extracted = captureWebpageTimed();
    if (!extracted) {
      return { status: "skipped", reason: "insufficient_content" };
    }
    return { status: "ok", payload: extracted.payload, extractionMs: extracted.extractionMs };
  } catch (err) {
    return {
      status: "failed",
      error: err instanceof Error ? err.message : "Webpage capture failed.",
    };
  }
}

function initContentScript(): void {
  if (window.__sentioraContentLoaded) {
    return;
  }
  window.__sentioraContentLoaded = true;

  let extractInFlight = false;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "REFRESH_MEMORY_FEED") {
      try {
        window.postMessage({ type: "SENTIORA_MEMORY_REFRESH" }, window.location.origin);
        window.dispatchEvent(new CustomEvent("sentiora_memory_refresh"));
      } catch {
        /* ignore */
      }
      sendResponse({ success: true });
      return true;
    }

    if (message?.type === "SYNC_AUTH_TOKENS") {
      const payload = message.payload;
      if (payload) {
        try {
          localStorage.setItem("sentiora_auth_session", JSON.stringify(payload));
          if (payload.accessToken) sessionStorage.setItem("access_token", payload.accessToken);
          if (payload.refreshToken) localStorage.setItem("refresh_token", payload.refreshToken);
        } catch {
          /* ignore */
        }
        try {
          window.postMessage({ type: "SENTIORA_AUTH_SYNC", ...payload }, window.location.origin);
          window.dispatchEvent(new CustomEvent("sentiora_auth_sync", { detail: payload }));
        } catch {
          /* ignore */
        }
      }
      sendResponse({ success: true });
      return true;
    }

    if (message?.type === "CLEAR_AUTH_TOKENS") {
      try {
        localStorage.removeItem("sentiora_auth_session");
        localStorage.removeItem("refresh_token");
        sessionStorage.removeItem("access_token");
      } catch {
        /* ignore */
      }
      try {
        window.postMessage({ type: "SENTIORA_AUTH_LOGOUT" }, window.location.origin);
        window.dispatchEvent(new Event("auth:logout"));
      } catch {
        /* ignore */
      }
      sendResponse({ success: true });
      return true;
    }

    if (message?.type === "FORCE_CAPTURE") {
      if (extractInFlight) {
        sendResponse({ success: false, error: "Extraction already in progress." });
        return true;
      }
      extractInFlight = true;
      extractCapturePayload(true)
        .then((result) => {
          if (result.status === "ok") {
            sendResponse({
              success: true,
              payload: result.payload,
              extractionMs: result.extractionMs,
            });
            return;
          }

          if (result.status === "skipped") {
            sendResponse({
              success: false,
              skipped: true,
              reason: result.reason,
              detail: result.detail,
            });
            return;
          }

          sendResponse({
            success: false,
            error: result.error,
            errorCode: result.errorCode,
          });
        })
        .catch((err) => {
          sendResponse({
            success: false,
            error: err instanceof Error ? err.message : String(err),
          });
        })
        .finally(() => {
          extractInFlight = false;
        });
      return true;
    }

    if (message?.type === "PING") {
      sendResponse({ success: true });
      return true;
    }

    // Read-only check for the popup's page status; nothing is extracted or sent.
    if (message?.type === "GET_SENSITIVITY") {
      Promise.all([getUserBlockedDomains(), getAiChatsAllowed()])
        .then(([userDomains, aiChats]) =>
          sendResponse({ reason: getPageSensitivityReason(userDomains, aiChats) }),
        )
        .catch(() => sendResponse({ reason: null }));
      return true;
    }
  });

  // YouTube is a SPA: track navigation between videos without automatic background captures.
  if (isYoutubeHost()) {
    let lastVideoId = parseYoutubeVideoUrl(window.location.href)?.videoId ?? null;
    const onYoutubeNavigation = () => {
      const videoId = parseYoutubeVideoUrl(window.location.href)?.videoId ?? null;
      if (!videoId || videoId === lastVideoId) return;
      lastVideoId = videoId;
    };
    window.addEventListener("yt-navigate-finish", onYoutubeNavigation);
    window.addEventListener("popstate", onYoutubeNavigation);
  }

  // Exact origin match: any other page could otherwise plant its own tokens and
  // redirect this user's captures into a foreign account.
  if (!isTrustedAppUrl(window.location.href)) {
    return;
  }

  const syncAuth = (session: { accessToken?: string; refreshToken?: string; user?: unknown }) => {
    try {
      if (typeof chrome === "undefined" || !chrome.runtime?.id) return;
      if (session?.accessToken && session?.refreshToken && session?.user) {
        chrome.runtime.sendMessage(
          {
            type: "SYNC_AUTH_TOKENS",
            payload: {
              accessToken: session.accessToken,
              refreshToken: session.refreshToken,
              user: session.user,
            },
          },
          () => {
            if (chrome.runtime.lastError) {
              /* ignore */
            }
          },
        );
      }
    } catch {
      /* ignore context invalidated */
    }
  };

  const syncFromStorage = () => {
    try {
      const rawSession = localStorage.getItem("sentiora_auth_session");
      if (!rawSession) return;
      const parsed = JSON.parse(rawSession);
      syncAuth(parsed);
    } catch {
      // Ignore storage parse errors
    }
  };

  // The Privacy Center keeps the user's blocked sites in this origin's
  // localStorage; mirror them into the extension so every capture honours them.
  const syncBlocklist = () => {
    try {
      if (typeof chrome === "undefined" || !chrome.runtime?.id) return;
      const raw = localStorage.getItem("sentiora_blocked_domains");
      const domains: unknown = raw ? JSON.parse(raw) : [];
      chrome.runtime.sendMessage({ type: "SYNC_BLOCKLIST", domains } satisfies ExtensionMessage, () => {
        if (chrome.runtime.lastError) {
          /* ignore */
        }
      });
    } catch {
      // Ignore storage parse errors and invalidated contexts
    }
  };

  // 1. Listen for real-time postMessage & custom DOM auth events from Dashboard
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) {
      return;
    }
    if (event.data?.type === "SENTIORA_AUTH_SYNC") {
      syncAuth(event.data);
    } else if (event.data?.type === "SENTIORA_BLOCKLIST_SYNC") {
      syncBlocklist();
    } else if (event.data?.type === "SENTIORA_AUTH_LOGOUT") {
      try {
        if (typeof chrome !== "undefined" && chrome.runtime?.id) {
          chrome.runtime.sendMessage({ type: "CLEAR_AUTH_TOKENS" }, () => {
            if (chrome.runtime.lastError) {
              /* ignore */
            }
          });
        }
      } catch {
        /* ignore */
      }
    }
  });

  window.addEventListener("sentiora_auth_sync", (event: Event) => {
    const detail = (event as CustomEvent).detail;
    if (detail) {
      syncAuth(detail);
    }
  });

  syncFromStorage();
  syncBlocklist();
  window.addEventListener("focus", () => {
    syncFromStorage();
    syncBlocklist();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      syncFromStorage();
      syncBlocklist();
    }
  });
}

initContentScript();

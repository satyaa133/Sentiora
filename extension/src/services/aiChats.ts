import { extApiFetch } from "./extApiClient";
import { setAiChatsAllowed } from "./storage";

/**
 * The account's AI-chat opt-in, read from the API now and remembered for the
 * content script. Anything but a clear yes counts as no.
 */
export async function refreshAiChatsAllowed(): Promise<boolean> {
  let allowed = false;
  try {
    const resp = await extApiFetch<{ sources?: Record<string, string> }>(
      "/users/me/source-preferences",
    );
    allowed = resp.data?.sources?.chatgpt === "active";
  } catch {
    allowed = false;
  }
  await setAiChatsAllowed(allowed);
  return allowed;
}

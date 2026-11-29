import { aiChatName, githubRepoPage, isGitHubUrl } from "../shared/siteRules";

export type SiteReason = "ai_chats_off" | "github_private";

function meta(name: string): string {
  return (
    document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content.trim().toLowerCase() ??
    ""
  );
}

/**
 * Whether GitHub itself marks this exact repository as public. GitHub changes
 * pages without reloading, so the marked name must be the one in the address: a
 * marker left over from a public repository must not unlock a private one.
 */
function isPublicRepository(name: string): boolean {
  return (
    meta("octolytics-dimension-repository_public") === "true" &&
    meta("octolytics-dimension-repository_nwo") === name
  );
}

/** Why a site's own rule forbids saving this page, or null. If unsure, it's forbidden. */
export function getSiteReason(url: string, aiChatsAllowed: boolean): SiteReason | null {
  if (aiChatName(url)) return aiChatsAllowed ? null : "ai_chats_off";
  if (isGitHubUrl(url)) {
    const name = githubRepoPage(url);
    return name && isPublicRepository(name) ? null : "github_private";
  }
  return null;
}

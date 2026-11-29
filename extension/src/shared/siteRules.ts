/**
 * Sites with their own saving rules (REBUILD_PLAN D20, W6). Pure, so the popup,
 * the content script and the background all apply the same ones.
 */

const AI_CHAT_HOSTS: Record<string, string> = {
  "chatgpt.com": "ChatGPT",
  "chat.openai.com": "ChatGPT",
  "claude.ai": "Claude",
  "gemini.google.com": "Gemini",
};

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** The AI chat's name for any page of a chat site, or null. */
export function aiChatName(url: string): string | null {
  const host = parse(url)?.hostname.toLowerCase().replace(/^www\./, "");
  return (host && AI_CHAT_HOSTS[host]) || null;
}

const GITHUB_HOSTS = new Set([
  "github.com",
  "www.github.com",
  "gist.github.com",
  "raw.githubusercontent.com",
]);

/** Any GitHub page, whether or not it may be saved. */
export function isGitHubUrl(url: string): boolean {
  const host = parse(url)?.hostname.toLowerCase();
  return host !== undefined && GITHUB_HOSTS.has(host);
}

/** First path segments that are GitHub's own pages, not an owner. */
const RESERVED = new Set([
  "account", "apps", "codespaces", "collections", "dashboard", "enterprise", "events", "explore",
  "features", "issues", "join", "login", "logout", "marketplace", "new", "notifications", "orgs",
  "organizations", "pulls", "search", "sessions", "settings", "site", "sponsors", "stars", "team",
  "topics", "trending", "users", "watching",
]);

const NUMBERED = new Set(["issues", "pull", "discussions"]);
const FILES = new Set(["blob", "tree", "wiki", "releases"]);

/**
 * "owner/repo" when the address is a repository page that may be saved if the
 * repository is public: its front page, files, wiki, releases, or one issue,
 * pull request or discussion. Null for settings, security, actions, lists,
 * gists, raw files and everything that isn't a repository.
 */
export function githubRepoPage(url: string): string | null {
  const parsed = parse(url);
  if (!parsed || !/^(www\.)?github\.com$/i.test(parsed.hostname)) return null;
  const [owner, repo, kind, id, ...rest] = parsed.pathname.split("/").filter(Boolean);
  if (!owner || !repo || RESERVED.has(owner.toLowerCase())) return null;
  const name = `${owner}/${repo}`.toLowerCase();
  if (kind === undefined) return name;
  if (NUMBERED.has(kind)) return id && /^\d+$/.test(id) && rest.length === 0 ? name : null;
  if (kind === "releases" && (id === "new" || id === "edit")) return null;
  if (kind === "wiki" && (id === "_new" || rest.includes("_edit"))) return null;
  return FILES.has(kind) ? name : null;
}

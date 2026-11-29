import { describe, expect, it } from "vitest";

import { aiChatName, githubRepoPage, isGitHubUrl } from "./siteRules";

describe("AI chat sites", () => {
  it.each([
    ["https://chatgpt.com/c/123", "ChatGPT"],
    ["https://www.chatgpt.com/", "ChatGPT"],
    ["https://chat.openai.com/c/1", "ChatGPT"],
    ["https://claude.ai/chat/abc", "Claude"],
    ["https://gemini.google.com/app/1", "Gemini"],
  ])("%s is %s", (url, name) => expect(aiChatName(url)).toBe(name));

  it.each(["https://openai.com/blog", "https://notclaude.ai/x", "https://google.com", "nonsense"])(
    "%s is not a chat",
    (url) => expect(aiChatName(url)).toBeNull(),
  );
});

describe("GitHub pages", () => {
  it.each([
    "https://github.com/psf/requests",
    "https://github.com/PSF/Requests/blob/main/README.md",
    "https://github.com/psf/requests/issues/1",
    "https://github.com/psf/requests/pull/12",
    "https://github.com/psf/requests/discussions/3",
    "https://github.com/psf/requests/wiki/Home",
    "https://github.com/psf/requests/releases/tag/v1",
  ])("%s may be saved if public", (url) => expect(githubRepoPage(url)).toBe("psf/requests"));

  it.each([
    "https://github.com/",
    "https://github.com/settings",
    "https://github.com/settings/tokens",
    "https://github.com/notifications",
    "https://github.com/psf/requests/settings",
    "https://github.com/psf/requests/settings/secrets/actions",
    "https://github.com/psf/requests/security/advisories/1",
    "https://github.com/psf/requests/actions/runs/1",
    "https://github.com/psf/requests/issues",
    "https://github.com/psf/requests/issues/new",
    "https://github.com/psf/requests/edit/main/README.md",
    "https://github.com/psf/requests/compare/a...b",
    "https://github.com/psf/requests/releases/new",
    "https://github.com/psf/requests/wiki/Home/_edit",
    "https://gist.github.com/someone/abc",
    "https://raw.githubusercontent.com/psf/requests/main/README.md?token=x",
    "https://github.com.evil.example/psf/requests",
  ])("%s may not", (url) => expect(githubRepoPage(url)).toBeNull());

  it("knows GitHub's own hosts only", () => {
    expect(isGitHubUrl("https://gist.github.com/x")).toBe(true);
    expect(isGitHubUrl("https://docs.github.com/en")).toBe(false);
    expect(isGitHubUrl("https://someone.github.io/")).toBe(false);
  });
});

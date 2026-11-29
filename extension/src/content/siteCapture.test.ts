import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { captureAiChat } from "./aiChatCapture";
import { captureGitHub } from "./githubCapture";
import { isPaywalledPreview } from "./paywall";
import { getPageSensitivityReason } from "./sensitiveGuard";

// jsdom can't leave its origin, so the page's address is stubbed.
function visit(url: string): void {
  const parsed = new URL(url);
  vi.stubGlobal("location", {
    href: parsed.href,
    hostname: parsed.hostname,
    pathname: parsed.pathname,
    origin: parsed.origin,
  });
}

function repo(nwo: string, isPublic: string | null): void {
  document.head.innerHTML =
    `<meta name="octolytics-dimension-repository_nwo" content="${nwo}">` +
    (isPublic === null
      ? ""
      : `<meta name="octolytics-dimension-repository_public" content="${isPublic}">`);
}

const LONG = "A careful explanation of how the connection pool works. ".repeat(3);

beforeEach(() => {
  document.title = "Page";
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("GitHub visibility", () => {
  const URL_ = "https://github.com/psf/requests";

  it("allows a page only when GitHub marks that repository public", () => {
    visit(URL_);
    repo("psf/requests", "true");
    expect(getPageSensitivityReason()).toBeNull();
    repo("PSF/Requests", "true");
    expect(getPageSensitivityReason()).toBeNull();
  });

  it.each([
    ["private", "psf/requests", "false"],
    ["unmarked", "psf/requests", null],
    ["a marker left from another repository", "someone/public-repo", "true"],
  ])("refuses when %s", (_, nwo, isPublic) => {
    visit(URL_);
    repo(nwo, isPublic);
    expect(getPageSensitivityReason()).toBe("github_private");
  });

  it("refuses settings and gists even of a public repository", () => {
    repo("psf/requests", "true");
    for (const url of [`${URL_}/settings`, "https://gist.github.com/a/b", "https://github.com/settings"]) {
      visit(url);
      expect(getPageSensitivityReason(), url).toBe("github_private");
    }
  });
});

describe("GitHub extraction", () => {
  it("keeps each comment once and leaves out drafts, previews and menus", () => {
    visit("https://github.com/psf/requests/issues/7");
    document.title = "(2) Pool leaks · Issue #7 · psf/requests · GitHub";
    document.body.innerHTML = `
      <nav>SIDEBAR MENU</nav>
      <div class="markdown-body"><div class="markdown-body"><p>${LONG}</p><pre><code>pool.close()</code></pre></div></div>
      <div class="markdown-body"><p>A reply with the fix that worked for me in production.</p></div>
      <div class="js-preview-body"><div class="markdown-body"><p>UNSENT DRAFT</p></div></div>
      <form><textarea>MY PRIVATE DRAFT</textarea></form>`;
    const payload = captureGitHub();
    expect(payload?.title).toBe("Pool leaks · Issue #7 · psf/requests");
    expect(payload?.content).toContain("## Description");
    expect(payload?.content).toContain("## Comment 1");
    expect(payload?.content).toContain("pool.close()");
    expect(payload?.content.split("A careful explanation").length).toBe(4); // 3 times, once each
    expect(JSON.stringify(payload)).not.toMatch(/DRAFT|SIDEBAR/);
    const ids = payload?.structured_content?.map((node) => node.id) ?? [];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("reads a code file, and nothing when there is nothing to read", () => {
    visit("https://github.com/psf/requests/blob/main/setup.py");
    document.body.innerHTML = `<textarea id="read-only-cursor-text-area"></textarea>`;
    (document.querySelector("textarea") as HTMLTextAreaElement).value =
      "def setup():\n    return 'a long enough file to be worth keeping in memory'";
    expect(captureGitHub()?.content).toContain("    return 'a long enough file");
    document.body.innerHTML = "<p>Loading</p>";
    expect(captureGitHub()).toBeNull();
  });
});

describe("AI chats", () => {
  const CHATS = [
    {
      url: "https://chatgpt.com/c/1",
      html: `<div data-message-author-role="user"><div>How do pools work?</div></div>
             <div data-message-author-role="assistant"><p>${LONG}</p></div>`,
      name: "ChatGPT",
    },
    {
      url: "https://claude.ai/chat/1",
      html: `<div data-testid="user-message"><p>How do pools work?</p></div>
             <div class="font-claude-response"><p>${LONG}</p></div>`,
      name: "Claude",
    },
    {
      url: "https://gemini.google.com/app/1",
      html: `<user-query><div>How do pools work?</div></user-query>
             <model-response><p>${LONG}</p></model-response>`,
      name: "Gemini",
    },
  ];

  it.each(CHATS)("$name is refused unless turned on, even for its noindex pages", ({ url }) => {
    visit(url);
    document.head.innerHTML = `<meta name="robots" content="noindex">`;
    expect(getPageSensitivityReason()).toBe("ai_chats_off");
    expect(getPageSensitivityReason([], true)).toBeNull();
  });

  it("the user's own block and a password field still win", () => {
    visit("https://claude.ai/chat/1");
    expect(getPageSensitivityReason(["claude.ai"], true)).toBe("user_blocked");
    document.body.innerHTML = `<input type="password">`;
    const input = document.querySelector("input") as HTMLInputElement;
    input.getBoundingClientRect = () => ({ width: 10, height: 10 }) as DOMRect;
    expect(getPageSensitivityReason([], true)).toBe("password_field");
  });

  it.each(CHATS)("$name: saves only the open conversation, in order", ({ url, html, name }) => {
    visit(url);
    document.title = `Connection pools - ${name}`;
    document.body.innerHTML = `<aside>OTHER CHAT TITLE</aside><main>${html}</main>
      <textarea>UNSENT QUESTION</textarea>`;
    const payload = captureAiChat();
    expect(payload?.title).toBe(`${name}: Connection pools`);
    expect(payload?.content.indexOf("## You")).toBeLessThan(payload?.content.indexOf(`## ${name}`) ?? -1);
    expect(payload?.content).toContain("How do pools work?");
    expect(JSON.stringify(payload)).not.toMatch(/OTHER CHAT|UNSENT/);
  });

  it("saves nothing when no reply is found, instead of the whole page", () => {
    visit("https://chatgpt.com/");
    document.body.innerHTML = `<aside>OTHER CHAT TITLE</aside><main><p>${LONG}</p></main>`;
    expect(captureAiChat()).toBeNull();
  });
});

describe("paywalled previews", () => {
  function wall(visible: boolean): void {
    document.body.innerHTML = `<article><p>${LONG}</p></article><div class="paywall">Subscribe</div>`;
    const box = visible ? { width: 300, height: 200 } : { width: 0, height: 0 };
    (document.querySelector(".paywall") as HTMLElement).getBoundingClientRect = () => box as DOMRect;
  }

  it("spots a visible paywall on Substack and Medium, including own domains", () => {
    for (const url of ["https://writer.substack.com/p/x", "https://medium.com/@a/x"]) {
      visit(url);
      wall(true);
      expect(isPaywalledPreview(), url).toBe(true);
    }
    visit("https://www.writer.example/p/x");
    document.head.innerHTML = `<link rel="stylesheet" href="https://substackcdn.com/a.css">`;
    expect(isPaywalledPreview()).toBe(true);
  });

  it("leaves readable articles and other sites alone", () => {
    visit("https://writer.substack.com/p/x");
    wall(false);
    expect(isPaywalledPreview()).toBe(false);
    visit("https://news.example/x");
    wall(true);
    expect(isPaywalledPreview()).toBe(false);
  });
});

import { PUBLIC_PAGES } from "./content/legal/pages";
import { isDashboardPath, isKnownPath } from "./routes";

export interface PageMetaInfo {
  title: string;
  description?: string;
  /** Kept out of search engines: private, or nothing to find. */
  noindex: boolean;
}

const SITE = "Sentiora";
const HOME_DESCRIPTION =
  "Sentiora keeps the articles, PDFs and videos you save, then answers your questions from them, with the sources linked.";

const PAGES: Record<string, Omit<PageMetaInfo, "noindex">> = {
  "": { title: "Sentiora: remember everything you read", description: HOME_DESCRIPTION },
  pricing: {
    title: "Pricing",
    description:
      "Start free with unlimited search and instant answers. Beta prices for Student, Plus and Pro.",
  },
  login: { title: "Sign in", description: "Sign in to your Sentiora memory." },
  signup: { title: "Create your account", description: "Create a free Sentiora account." },
};

const PRIVATE: Record<string, string> = {
  "forgot-password": "Reset your password",
  "reset-password": "Choose a new password",
  onboarding: "Set up Sentiora",
  dashboard: "Home",
  intelligence: "Intelligence",
  timeline: "Timeline",
  search: "Search",
  ask: "Ask Sentiora",
  sources: "Sources",
  privacy: "Privacy",
  settings: "Settings",
};

/** The title, description and search visibility of a path. */
export function pageMetaFor(pathname: string): PageMetaInfo {
  const segment = pathname.replace(/^\/+|\/+$/g, "");
  const listed = PAGES[segment];
  if (listed) {
    const title = segment ? `${listed.title} · ${SITE}` : listed.title;
    return { ...listed, title, noindex: false };
  }
  const info = PUBLIC_PAGES.find((page) => page.path === `/${segment}`);
  if (info) return { title: `${info.title} · ${SITE}`, description: info.intro, noindex: false };
  const privateTitle = PRIVATE[segment];
  if (privateTitle) return { title: `${privateTitle} · ${SITE}`, noindex: true };
  const known = isKnownPath(pathname) || isDashboardPath(pathname);
  return { title: known ? SITE : `Page not found · ${SITE}`, noindex: true };
}

/** Public pages a search engine may list, for sitemap.xml. */
export function sitemapPaths(): string[] {
  return [...Object.keys(PAGES).map((path) => `/${path}`), ...PUBLIC_PAGES.map((page) => page.path)];
}

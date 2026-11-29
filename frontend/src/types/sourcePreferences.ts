import type { SourceKind } from "@shared/ui";

export type SourceId =
  | "webpages"
  | "youtube"
  | "pdf"
  | "chatgpt"
  | "notion"
  | "github"
  | "twitter"
  | "substack";

export type SourceStatus = "active" | "paused" | "not_connected";

export type SourcePreferencesMap = Record<SourceId, SourceStatus>;

export interface SourcePreferencesResponse {
  sources: SourcePreferencesMap;
  onboarding_completed: boolean;
}

export interface SourceInfo {
  id: SourceId;
  name: string;
  /** How the user saves it; nothing is ever saved on its own (D21). */
  howToSave: string;
  badge: SourceKind;
}

/** What can be saved today. Planned sources are not listed (D20). */
export const AVAILABLE_SOURCES: SourceInfo[] = [
  {
    id: "webpages",
    name: "Web pages",
    howToSave:
      "Articles, newsletters and public GitHub pages. Open one, click the Sentiora extension and choose Save now.",
    badge: "web",
  },
  {
    id: "youtube",
    name: "YouTube videos",
    howToSave: "Open a video and choose Save now to keep its transcript.",
    badge: "video",
  },
  {
    id: "pdf",
    name: "PDFs and files",
    howToSave: "Save a PDF open in Chrome, or upload a PDF, text or Markdown file in Sources.",
    badge: "pdf",
  },
];

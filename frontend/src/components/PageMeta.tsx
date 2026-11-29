import { useEffect } from "react";
import { useLocation } from "react-router-dom";

import { pageMetaFor } from "../pageMeta";

function setTag(selector: string, create: () => HTMLElement, apply: (element: HTMLElement) => void) {
  let element = document.head.querySelector<HTMLElement>(selector);
  if (!element) {
    element = create();
    document.head.append(element);
  }
  apply(element);
}

function setMeta(name: string, content: string | undefined): void {
  if (content === undefined) {
    document.head.querySelector(`meta[name="${name}"]`)?.remove();
    return;
  }
  setTag(
    `meta[name="${name}"]`,
    () => Object.assign(document.createElement("meta"), { name }),
    (element) => element.setAttribute("content", content),
  );
}

/** Keeps the tab title, description, canonical link and noindex in step with the route. */
export default function PageMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = pageMetaFor(pathname);
    document.title = meta.title;
    setMeta("description", meta.description);
    setMeta("robots", meta.noindex ? "noindex" : undefined);
    const base = (import.meta.env.VITE_APP_URL ?? "").replace(/\/$/, "");
    if (meta.noindex || !base) {
      document.head.querySelector('link[rel="canonical"]')?.remove();
    } else {
      const path = pathname.replace(/\/+$/, "");
      setTag(
        'link[rel="canonical"]',
        () => Object.assign(document.createElement("link"), { rel: "canonical" }),
        (element) => element.setAttribute("href", `${base}${path || "/"}`),
      );
    }
  }, [pathname]);

  return null;
}

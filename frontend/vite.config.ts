/// <reference types="vitest/config" />
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

import { assertReadyForLaunch, isPublicAppUrl } from "../scripts/launch-check.mjs";
import { sitemapPaths } from "./src/pageMeta";

const rootDirectory = dirname(fileURLToPath(import.meta.url));

/** A build for a public address fails while the legal pages are drafts (W4). */
function launchCheck(): Plugin {
  return {
    name: "sentiora-launch-check",
    apply: "build",
    configResolved(config) {
      const env = loadEnv(config.mode, resolve(rootDirectory, ".."), "VITE_");
      assertReadyForLaunch(process.env.VITE_APP_URL || env.VITE_APP_URL || "");
    },
  };
}

/** robots.txt and sitemap.xml: only a public address may be listed by search engines. */
function seoFiles(): Plugin {
  let appUrl = "";
  return {
    name: "sentiora-seo-files",
    apply: "build",
    configResolved(config) {
      const env = loadEnv(config.mode, resolve(rootDirectory, ".."), "VITE_");
      appUrl = (process.env.VITE_APP_URL || env.VITE_APP_URL || "").replace(/\/$/, "");
    },
    generateBundle() {
      const listed = isPublicAppUrl(appUrl);
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: listed
          ? `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${appUrl}/sitemap.xml\n`
          : "User-agent: *\nDisallow: /\n",
      });
      if (!listed) return;
      const urls = sitemapPaths().map((path) => `  <url><loc>${appUrl}${path}</loc></url>`);
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source:
          '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          `${urls.join("\n")}\n</urlset>\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), launchCheck(), seoFiles()],
  envDir: resolve(rootDirectory, ".."),
  test: {
    environment: "jsdom",
    setupFiles: [resolve(rootDirectory, "src/test/setup.ts")],
    // Testing Library, React Router and react-markdown are hoisted next to React 19. Load them through Vite
    // and pin React so tests (and components from shared/) render with React 18.
    server: { deps: { inline: [/@testing-library/, /react-router/, /react-markdown/] } },
    alias: [
      {
        find: /^@testing-library\/react$/,
        replacement: resolve(
          rootDirectory,
          "../node_modules/@testing-library/react/dist/@testing-library/react.esm.js",
        ),
      },
      {
        find: /^react-router-dom$/,
        replacement: resolve(
          rootDirectory,
          "../node_modules/react-router-dom/dist/index.mjs",
        ),
      },
      {
        find: /^react-router$/,
        replacement: resolve(
          rootDirectory,
          "../node_modules/react-router/dist/development/index.mjs",
        ),
      },
      {
        find: /^react-router\/dom$/,
        replacement: resolve(
          rootDirectory,
          "../node_modules/react-router/dist/development/dom-export.mjs",
        ),
      },
      {
        find: /^react(\/.*)?$/,
        replacement: resolve(rootDirectory, "node_modules/react") + "$1",
      },
      {
        find: /^react-dom(\/.*)?$/,
        replacement: resolve(rootDirectory, "node_modules/react-dom") + "$1",
      },
    ],
  },
  resolve: {
    // npm hoists React 19 to the repo root (peer of @testing-library/react) while
    // this app uses React 18; dedupe so hoisted libraries (react-router) share
    // the app's single React copy instead of loading a second one.
    dedupe: ["react", "react-dom"],
    alias: {
      "@": resolve(rootDirectory, "src"),
      "@shared": resolve(rootDirectory, "../shared/src"),
    },
  },
});

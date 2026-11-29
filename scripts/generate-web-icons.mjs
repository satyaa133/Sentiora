// Render the home-screen icons from frontend/public/favicon.svg:
//   node scripts/generate-web-icons.mjs
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../frontend/public");
const svg = fs.readFileSync(path.join(publicDir, "favicon.svg"), "utf8").replace(/<!--[\s\S]*?-->/, "");
const sizes = { "apple-touch-icon.png": 180, "icon-192.png": 192, "icon-512.png": 512 };

const browser = await chromium.launch();
try {
  for (const [file, size] of Object.entries(sizes)) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    // Phones round the corners themselves: fill them with the icon's own colour.
    await page.setContent(
      `<style>*{margin:0}body{background:#111111}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({ path: path.join(publicDir, file) });
    await page.close();
    console.log(file);
  }
} finally {
  await browser.close();
}

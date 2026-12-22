// Renders public/icons/favicon.svg to the PNG icons the PWA manifest needs.
// Usage: npm run icons   (uses the Playwright Chromium available in the environment)
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

// Playwright is preinstalled globally in the dev environment rather than a project dependency.
const { chromium } = createRequire(import.meta.url)("playwright");

const dir = fileURLToPath(new URL("../public/icons/", import.meta.url));
const svg = await readFile(dir + "favicon.svg", "utf8");
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function render(file, size, maskable) {
  // Maskable icons are cropped to a circle by Android: full-bleed background,
  // artwork shrunk into the central safe zone.
  const inner = maskable ? Math.round(size * 0.88) : size;
  const html = `<body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${maskable ? "#ffffff" : "transparent"}">
    <div style="width:${inner}px;height:${inner}px">${svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</div></body>`;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html);
  await page.screenshot({ path: dir + file, omitBackground: !maskable });
  console.log("wrote", file);
}

await render("icon-192.png", 192, false);
await render("icon-512.png", 512, false);
await render("maskable-512.png", 512, true);
await browser.close();

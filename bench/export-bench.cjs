// Export benchmark (PLAN.md §7.7): a 10-slide project with 20 large photos.
//
//   npm run build && npx vite preview --port 4173 &
//   node bench/export-bench.cjs [baseUrl] [--photo-mp=48]
//
// Generated photos are cached in bench/.cache. Prints timings for import,
// opening the editor and exporting at 2× and 1×.
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");

const base = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:4173/").replace(/\/?$/, "/");
const mp = Number((process.argv.find((a) => a.startsWith("--photo-mp=")) || "--photo-mp=48").split("=")[1]);
const W = Math.round(Math.sqrt((mp * 1e6 * 4) / 3));
const H = Math.round((W * 3) / 4);
const cache = path.join(__dirname, ".cache", `${W}x${H}`);
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixture-10-slides.json"), "utf8"));

async function makePhotos(browser) {
  fs.mkdirSync(cache, { recursive: true });
  const page = await browser.newPage();
  const files = [];
  for (let i = 0; i < 20; i++) {
    const f = path.join(cache, `photo${String(i + 1).padStart(2, "0")}.jpg`);
    files.push(f);
    if (fs.existsSync(f)) continue;
    const b64 = await page.evaluate(async ([w, h, i]) => {
      const c = new OffscreenCanvas(w, h); const x = c.getContext("2d");
      const g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, `hsl(${i * 37} 70% 55%)`); g.addColorStop(1, `hsl(${i * 37 + 90} 60% 30%)`);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 400; k++) { // detail so JPEGs are realistically large
        x.fillStyle = `hsla(${(k * 53) % 360} 80% 60% / .35)`;
        x.beginPath(); x.arc((k * 7919) % w, (k * 104729) % h, (k % 40) * w / 900 + 20, 0, 7); x.fill();
      }
      x.fillStyle = "#fff"; x.font = `bold ${h / 4}px sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(String(i + 1), w / 2, h / 2);
      const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 });
      const buf = new Uint8Array(await blob.arrayBuffer()); let s = "";
      for (let k = 0; k < buf.length; k += 0x8000) s += String.fromCharCode(...buf.subarray(k, k + 0x8000));
      return btoa(s);
    }, [W, H, i]);
    fs.writeFileSync(f, Buffer.from(b64, "base64"));
  }
  await page.close();
  return files;
}

(async () => {
  const browser = await chromium.launch();
  console.log(`Photos: 20 × ${W}×${H} (${mp} MP)`);
  const photos = await makePhotos(browser);
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("pageerror:", e.message));

  await page.goto(base + "?debug");
  await page.waitForFunction(() => window.__collage);
  const id = await page.evaluate((t) => window.__collage.createFromTemplate(t), fixture);
  await page.goto(base + "?debug#/p/" + id);
  await page.waitForSelector("canvas");
  await page.waitForFunction(() => window.__collage);

  let t = Date.now();
  await page.setInputFiles('[data-testid="photo-input"]', photos);
  await page.waitForFunction(() => Object.keys(window.__collage.store.getState().fills).length === 20, null, { timeout: 300000 });
  const importMs = Date.now() - t;
  const perPhoto = await page.evaluate(() => performance.getEntriesByName("photo:import").map((m) => Math.round(m.duration)));

  // Wait for autosave, then reopen (time to open is measured on the reopened project).
  await page.waitForFunction(() => document.querySelector(".save-badge")?.textContent === "Saved", null, { timeout: 10000 });
  await page.reload();
  await page.waitForFunction(() => window.__collage && performance.getEntriesByName("editor:open", "measure").length);
  const openMs = await page.evaluate(() => Math.round(performance.getEntriesByName("editor:open", "measure")[0].duration));
  const fillsAfterReload = await page.evaluate(() => Object.keys(window.__collage.store.getState().fills).length);
  if (fillsAfterReload !== 20) throw new Error(`Expected 20 photos after reload, got ${fillsAfterReload}`);

  const exp = async (px) => page.evaluate(async (px) => {
    const { store, exportSlides } = window.__collage;
    const { doc, fills } = store.getState();
    const heap = () => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
    let peak = heap();
    const t0 = performance.now();
    const { slides } = await exportSlides({ doc, fills, slideWidthPx: px, onProgress: () => { const h = heap(); if (h > peak) peak = h; } });
    const ms = Math.round(performance.now() - t0);
    // Sanity check: return slide 1 so it can be looked at.
    const buf = new Uint8Array(await slides[0].blob.arrayBuffer()); let first = "";
    for (let k = 0; k < buf.length; k += 0x8000) first += String.fromCharCode(...buf.subarray(k, k + 0x8000));
    return { ms, slides: slides.length, kbPerSlide: slides.map((s) => Math.round(s.blob.size / 1024)), peakHeapMb: peak, first: btoa(first) };
  }, px);

  const x2 = await exp(2160);
  const x1 = await exp(1080);
  for (const [name, r] of [["2x", x2], ["1x", x1]]) {
    fs.writeFileSync(path.join(cache, `slide-01-${name}.jpg`), Buffer.from(r.first, "base64"));
    delete r.first;
  }
  console.log(JSON.stringify({ importMs, perPhotoMedianMs: perPhoto.sort((a, b) => a - b)[10], openMs, export2x: x2, export1x: x1 }, null, 1));
  console.log("Budgets (PLAN.md §7.1): export 10 slides at 2× < 10 s; open < 1 s; preview < 500 ms per photo.");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

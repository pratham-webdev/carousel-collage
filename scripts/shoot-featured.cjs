// Redraws the template previews on the home screen, src/app/featured/. Run it when
// one of those templates changes (src/app/featured.test.ts says when).
//   npm run build && npm run preview   (in another terminal)
//   node scripts/shoot-featured.cjs    (needs Playwright with Chromium)
const { chromium } = require('playwright');
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const root = path.join(__dirname, '..');
const IDS = ['that-was-3', 'film-reel-3', 'prints-on-a-view-3'];
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ deviceScaleFactor: 2, serviceWorkers: 'block' })).newPage();
  await page.goto(new URL('?debug#/templates', BASE).href);
  await page.waitForFunction(() => window.__collage);
  const list = [];
  for (const id of IDS) {
    const file = readFileSync(path.join(root, `templates/${id}.json`), 'utf8');
    const t = JSON.parse(file);
    const data = await page.evaluate(async (json) => {
      // Drawn large, then saved small: these load with the first screen.
      const big = await createImageBitmap(await (await fetch(await window.__collage.templateThumbnail(json, 400))).blob());
      const c = new OffscreenCanvas(Math.round((big.width / big.height) * 400), 400), x = c.getContext('2d');
      x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, c.width, c.height);
      const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.68 });
      return new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(blob); });
    }, t);
    writeFileSync(path.join(root, `src/app/featured/${id}.webp`), Buffer.from(data, 'base64'));
    list.push({ id, name: t.name, slides: t.slideCount, aspect: t.aspect, from: createHash('sha256').update(file).digest('hex').slice(0, 12) });
  }
  writeFileSync(path.join(root, 'src/app/featured/featured.json'), `${JSON.stringify(list, null, 2)}\n`);
  await browser.close();
})();

// Browser check for the film look and the template previews (PLAN.md §5.7), on
// a Pixel 7 screen and on a narrow one.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-film.cjs        (needs Playwright with Chromium)
// BASE sets the app URL; SHOTS=dir saves a screenshot of each state.
const { chromium, devices } = require('playwright');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
const SAMPLES = path.join(__dirname, '../templates/samples');
let failed = 0;
const ok = (c, m) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };
const at = (p) => new URL(p, BASE).href;
const shot = (page, name) => (OUT ? page.screenshot({ path: `${OUT}/${name}.png` }) : Promise.resolve());
const photos = (n) => readdirSync(SAMPLES).filter((f) => f.endsWith('.webp')).slice(0, n)
  .map((name) => ({ name, mimeType: 'image/webp', buffer: readFileSync(path.join(SAMPLES, name)) }));
(async () => {
  const browser = await chromium.launch();
  const open = async (o = {}) => {
    const page = await (await browser.newContext({ ...devices['Pixel 7'], colorScheme: 'light', serviceWorkers: 'block', ...o })).newPage();
    page.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && ok(false, `console: ${m.text()}`));
    return page;
  };
  const S = (page) => page.evaluate(() => {
    const g = window.__collage.store.getState();
    return { photos: g.doc.elements.filter((e) => e.kind === 'photo' || g.fills[e.id]).map((e) => e.look ?? 'plain'), past: window.__collage.store.temporal.getState().pastStates.length };
  });
  const fill = async (page, template, n) => {
    await page.goto(at(`?debug#/new/${template}`)); await page.waitForURL(/#\/p\//); await page.waitForSelector('canvas');
    await page.setInputFiles('[data-testid="photo-input"]', photos(n));
    await page.waitForFunction((k) => Object.keys(window.__collage.store.getState().fills).length === k, n);
    await page.waitForTimeout(1200);
  };
  const selectFirst = (page) => page.evaluate(() => { const g = window.__collage.store.getState(); g.select(g.doc.elements.find((e) => e.kind === 'photo' || g.fills[e.id]).id); });
  /** Average colour of the middle of the first photo, from the editor's canvas. */
  const colour = (page) => page.evaluate(() => {
    const g = window.__collage.store.getState(), st = window.Konva.stages.at(-1);
    const { box } = g.doc.elements.find((e) => e.kind === 'photo' || g.fills[e.id]);
    const c = st.toCanvas({ pixelRatio: 1, x: st.x() + (box.x + box.w * 0.3) * st.scaleX(), y: st.y() + (box.y + box.h * 0.3) * st.scaleX(), width: 40, height: 40 });
    const d = c.getContext('2d').getImageData(0, 0, 40, 40).data; const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4] += d[i] / 1600;
    return sum;
  });
  const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

  // The switch, in a template
  let page = await open();
  await fill(page, 'good-things-3', 4); await selectFirst(page); await page.waitForTimeout(300);
  const film = page.getByRole('button', { name: 'Film', exact: true }), all = page.getByRole('button', { name: /^Film on all/ });
  const plain = await colour(page), s0 = await S(page);
  ok((await film.textContent()) === 'Film: Off' && await film.getAttribute('aria-pressed') === 'false' && await all.count() === 0, 'starts off, with no "Film on all"');
  await film.tap(); await page.waitForTimeout(1200);
  const filmed = await colour(page);
  ok((await film.textContent()) === 'Film: On' && far(plain, filmed) > 6, `one tap changes the photo (${plain.map(Math.round)} → ${filmed.map(Math.round)})`);
  ok((await all.textContent()).trim() === 'Film on all 4', 'then offers the other photos');
  await shot(page, 'film-on');
  await all.tap(); await page.waitForTimeout(1500);
  let s = await S(page);
  ok(s.photos.every((l) => l === 'film') && s.past === s0.past + 2 && await all.count() === 0, 'Film on all is one undo step, then goes away');
  await shot(page, 'film-all');
  await page.getByRole('button', { name: 'Undo' }).tap(); s = await S(page);
  ok(s.photos.filter((l) => l === 'film').length === 1, 'undo takes it off the others');
  await film.tap(); await page.waitForTimeout(500);
  ok(far(plain, await colour(page)) < 1, 'a second tap brings the original back exactly');
  await page.getByRole('button', { name: 'Adjust photo' }).tap(); await page.getByRole('button', { name: 'Reset crop' }).tap(); await page.keyboard.press('Escape'); await page.waitForTimeout(100); await film.tap(); await page.getByRole('button', { name: 'Adjust photo' }).tap(); await page.getByRole('button', { name: 'Reset crop' }).tap(); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok((await S(page)).photos[0] === 'film', 'Reset keeps the film look');
  await page.waitForTimeout(1500); await page.reload(); await page.waitForSelector('canvas'); await page.waitForTimeout(1500);
  ok((await S(page)).photos[0] === 'film' && far(filmed, await colour(page)) < 1, 'it is still there after reopening');
  await page.context().close();

  // Make your own
  page = await open({ colorScheme: 'dark' });
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  await page.setInputFiles('[data-testid="photo-input"]', photos(2)); await page.waitForTimeout(1500); await selectFirst(page); await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Film', exact: true }).tap();
  await page.waitForTimeout(900);
  ok((await S(page)).photos.filter((l) => l === 'film').length === 1 && await page.locator('.dock .tool').count() === 5, 'works in Make your own, with five tools');
  await shot(page, 'film-make');
  await page.context().close();

  // Film templates: on from the start, same in the export, and seamless
  page = await open();
  await fill(page, 'film-reel-3', 4);
  ok((await S(page)).photos.every((l) => l === 'film'), 'film templates start with the look on');
  await shot(page, 'film-reel');
  const cmp = await page.evaluate(async () => {
    const c = window.__collage, { doc, fills } = c.store.getState();
    const t0 = performance.now(); const two = await c.exportSlides({ doc, fills, slideWidthPx: 2160 }); const ms = performance.now() - t0;
    const only = await c.exportSlides({ doc, fills, slideWidthPx: 1080, slides: [1] }); const one = await c.exportSlides({ doc, fills, slideWidthPx: 1080 });
    const read = async (blob, w = 108, h = 135) => { const b = await createImageBitmap(blob); const k = new OffscreenCanvas(w, h), x = k.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
    const mean = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
    const [a, b, d, solo, same] = await Promise.all([read(two.slides[0].blob), read(two.slides[1].blob), read(one.slides[0].blob), read(only.slides[0].blob), read(one.slides[1].blob)]);
    // Across the seam, the last column of slide 1 should run into the first of slide 2.
    let seam = 0, inside = 0; for (let y = 25; y < 110; y++) for (let ch = 0; ch < 3; ch++) { const i = (y * 108 + 107) * 4 + ch; seam += Math.abs(a[i] - b[y * 108 * 4 + ch]); inside += Math.abs(a[i] - a[i - 4]); }
    return { ms, missing: two.slidesMissingPhotos.length, sizes: mean(a, d), solo: mean(solo, same), seam: seam / 255, inside: inside / 255 };
  });
  ok(cmp.missing === 0 && cmp.sizes < 4, `2160 and 1080 px exports look the same (differ by ${cmp.sizes.toFixed(1)} of 255)`);
  ok(cmp.solo < 0.5, `one slide on its own matches the full export (${cmp.solo.toFixed(2)})`);
  ok(cmp.seam < cmp.inside * 2.5 + 3, `no step at the seam (${cmp.seam.toFixed(1)} across, ${cmp.inside.toFixed(1)} beside it)`);
  console.log(`     exported 3 slides at 2160 px in ${Math.round(cmp.ms)} ms`);
  await page.context().close();

  // Narrow phone: the tray row still fits
  page = await open({ viewport: { width: 360, height: 740 } });
  await fill(page, 'that-was-3', 12); await selectFirst(page); await page.getByRole('button', { name: 'Film', exact: true }).tap(); await page.waitForTimeout(300);
  await page.locator('.tray-zoom').first().tap(); await page.waitForTimeout(500);
  const row = await page.evaluate(() => { const r = document.querySelector('.tray-row'); return { fits: r.scrollWidth <= r.clientWidth, wrapped: [...r.querySelectorAll('.tray-zoom, .tray-done')].filter((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().height > 26 || e.scrollWidth > e.clientWidth; }).map((e) => e.textContent), right: Math.round(r.lastElementChild.getBoundingClientRect().right), cut: [...document.querySelectorAll('.dock .tool span')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent) }; });
  ok(row.fits && row.wrapped.length === 0 && row.right <= 360 && row.cut.length === 0, `360 px screen: nothing wraps or gets cut (${JSON.stringify(row)})`);
  await shot(page, 'film-narrow');
  await page.context().close();

  // The picker
  page = await open();
  await page.goto(at('#/templates')); await page.waitForSelector('.template-card');
  const cards = await page.locator('.template-card').count();
  for (let i = 0; i < cards; i++) { await page.locator('.template-card').nth(i).scrollIntoViewIfNeeded(); await page.locator('.template-card').nth(i).locator('img').waitFor({ timeout: 15000 }); }
  ok(cards === 12, `${cards} templates, each with a preview`);
  const grey = await page.evaluate(async () => {
    const out = [];
    for (const card of document.querySelectorAll('.template-card')) {
      const img = card.querySelector('img'); await img.decode(); const c = new OffscreenCanvas(img.naturalWidth, img.naturalHeight), x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 216) < 3 && Math.abs(d[i + 1] - 210) < 3 && Math.abs(d[i + 2] - 198) < 3) n++;
      if (n / (d.length / 4) > 0.05) out.push(card.querySelector('strong').textContent);
    }
    return out;
  });
  ok(grey.length === 0, `no empty frames in the previews ${grey.join(', ')}`);
  if (OUT) await page.screenshot({ path: `${OUT}/picker.png`, fullPage: true });
  await page.getByRole('link', { name: /Who took the photos/ }).tap(); await page.waitForURL(/docs\/guide\?at=photo-credits/); await page.getByRole('heading', { name: 'Photo credits' }).first().waitFor();
  await page.waitForTimeout(400);
  const top = await page.getByRole('heading', { name: 'Photo credits' }).last().evaluate((h) => h.getBoundingClientRect().top);
  ok(top >= 0 && top < 300 && await page.getByText('Kevin Gessner').count() === 1, 'the credits open from the picker');
  await page.waitForTimeout(500); await shot(page, 'credits');
  await browser.close();
  console.log(failed ? `${failed} FAILED` : 'All good'); process.exitCode = failed ? 1 : 0;
})();

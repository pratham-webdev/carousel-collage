// Browser check for the film looks, the date stamp and the template previews
// (PLAN.md §5.7), on a Pixel 7 screen and on a narrow one.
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

  // The drop-up, in a template
  const LOOKS = ['Off', 'Reel', 'Flash', 'Sunburn', 'Home movie', 'Strip'];
  const tool = (page) => page.getByRole('button', { name: 'Film', exact: true });
  const look = (page, name) => page.locator('.dropup').getByRole('radio', { name, exact: true });
  const stamp = (page) => page.locator('.dropup').getByRole('button', { name: 'Date stamp' });
  const pick = async (page, name) => { await look(page, name).tap(); await page.waitForTimeout(900); };
  const first = (page) => page.evaluate(() => { const g = window.__collage.store.getState(); const e = g.doc.elements.find((x) => x.kind === 'photo' || g.fills[x.id]); return { look: e.look, stamp: e.stamp, leak: e.leak, takenAt: (g.fills[e.id] ?? e).takenAt }; });
  /** Every thumbnail as it is drawn now. */
  const thumbs = (page) => page.locator('.look canvas').evaluateAll((all) => all.map((c) => c.toDataURL()));

  let page = await open();
  await fill(page, 'good-things-3', 4); await selectFirst(page); await page.waitForTimeout(300);
  const plain = await colour(page), s0 = await S(page);
  ok(await page.locator('.tray-row button', { hasText: /^Film/ }).count() === 0, 'no "Film on all" beside Done');
  await tool(page).tap(); await page.locator('.look-row').waitFor(); await page.waitForTimeout(1500);
  ok((await page.locator('.look').allTextContents()).join() === LOOKS.join() && await look(page, 'Off').getAttribute('aria-checked') === 'true', 'Film opens the six looks, Off chosen');
  const small = await thumbs(page);
  ok(new Set(small).size === 6, `six different thumbnails of this photo (${new Set(small).size})`);
  ok(await page.getByText('Tap Sunburn again').count() === 0, 'no leak hint yet');
  await shot(page, 'film-menu');
  await pick(page, 'Reel');
  const filmed = await colour(page);
  ok((await first(page)).look === 'film' && far(plain, filmed) > 6, `one tap changes the photo (${plain.map(Math.round)} → ${filmed.map(Math.round)})`);
  const all = page.locator('.look-all');
  ok((await all.textContent()).trim() === 'Use on all 4', 'then offers the other photos');
  await all.tap(); await page.waitForTimeout(1500);
  let s = await S(page);
  ok(s.photos.every((l) => l === 'film') && s.past === s0.past + 2 && (await all.textContent()).trim() === 'On all 4 photos' && await all.isDisabled(), 'Use on all is one undo step, and says it is done');
  await shot(page, 'film-all');
  await page.getByRole('button', { name: 'Undo' }).tap(); s = await S(page);
  ok(s.photos.filter((l) => l === 'film').length === 1, 'undo takes it off the others');
  await pick(page, 'Off');
  ok(far(plain, await colour(page)) < 1, 'Off brings the original back exactly');

  // Sunburn, and another leak
  await pick(page, 'Sunburn');
  ok(await page.getByText('Tap Sunburn again for a new leak').count() === 1, 'the leak hint shows while Sunburn is on');
  const picture = () => page.evaluate(() => { const c = window.Konva.stages.at(-1).getLayers()[1].getCanvas()._canvas; return c.toDataURL(); });
  const leak0 = await picture(), thumb0 = (await thumbs(page))[3], steps = (await S(page)).past;
  await pick(page, 'Sunburn');
  ok((await first(page)).leak === 1 && (await S(page)).past === steps + 1 && (await picture()) !== leak0 && (await thumbs(page))[3] !== thumb0, 'tapping it again gives another leak, one undo step');
  await shot(page, 'film-sunburn');
  await page.getByRole('button', { name: 'Undo' }).tap(); await page.waitForTimeout(600);
  ok(!(await first(page)).leak && (await picture()) === leak0, 'undo brings the first leak back');

  // The date stamp
  const orange = () => page.evaluate(() => { const c = window.Konva.stages.at(-1).getLayers()[1].getCanvas()._canvas; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] > 120 && d[i + 1] < 185 && d[i + 2] < 90) n++; return n; });
  await pick(page, 'Off');
  const before = await orange();
  await stamp(page).tap(); await page.waitForTimeout(600);
  ok((await first(page)).stamp === true && (await stamp(page).textContent()) === 'Date stamp on' && await stamp(page).getAttribute('aria-pressed') === 'true' && (await orange()) > before + 100, 'Date stamp works with no look');
  await shot(page, 'film-stamp');
  await pick(page, 'Flash'); await all.tap(); await page.waitForTimeout(1200);
  const state = await page.evaluate(() => { const g = window.__collage.store.getState(); return g.doc.elements.filter((e) => g.fills[e.id]).map((e) => `${e.look} ${e.stamp}`); });
  ok(state.every((x) => x === 'flash true'), `Use on all takes the look and the stamp (${state})`);
  await page.getByRole('button', { name: 'Undo' }).tap(); await stamp(page).tap(); await page.waitForTimeout(400);
  // A finished frame is kept as one bitmap: it must still take a tap.
  await page.evaluate(() => window.__collage.store.getState().select(null)); await page.waitForTimeout(600);
  const spot = await page.evaluate(() => { const st = window.Konva.stages.at(-1), g = window.__collage.store.getState(), b = g.doc.elements.find((e) => g.fills[e.id]).box, r = st.container().getBoundingClientRect(); return [r.x + st.x() + (b.x + b.w / 2) * st.scaleX(), r.y + st.y() + (b.y + b.h / 4) * st.scaleX()]; });
  const cached = await page.evaluate(() => window.Konva.stages.at(-1).find((n) => n.getClassName() === 'Group' && n.isCached()).length);
  await page.touchscreen.tap(...spot); await page.waitForTimeout(400);
  ok(cached > 0 && await tool(page).count() === 1, `frames with a new look are cached (${cached}) and still take a tap`);
  if (await page.locator('.look-row').count() === 0) await tool(page).tap(); // reselecting brings its menu back
  await page.locator('.look-row').waitFor();

  // Reset and reopening keep the look
  await pick(page, 'Reel'); await tool(page).tap();
  const reset = async () => { await page.getByRole('button', { name: 'Adjust photo' }).tap(); await page.getByRole('button', { name: 'Reset crop' }).tap(); await page.keyboard.press('Escape'); await page.waitForTimeout(100); };
  await reset();
  ok((await first(page)).look === 'film' && !!(await first(page)).takenAt, 'Reset keeps the look and the photo\'s date');
  await page.waitForTimeout(1500); await page.reload(); await page.waitForSelector('canvas'); await page.waitForTimeout(1500);
  ok((await first(page)).look === 'film' && far(filmed, await colour(page)) < 1, 'it is still there after reopening');
  await page.context().close();

  // The date comes from the photo itself; a project from before the stamp gets one too
  page = await open();
  await page.goto(at('?debug#/new/good-things-3')); await page.waitForURL(/#\/p\//); await page.waitForSelector('canvas');
  const jpeg = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 1000; const g = c.getContext('2d'); g.fillStyle = '#456'; g.fillRect(0, 0, 800, 1000);
    const t = new DataView(new ArrayBuffer(64)); const u16 = (a, v) => t.setUint16(a, v, true), u32 = (a, v) => t.setUint32(a, v, true);
    u16(0, 0x4949); u16(2, 42); u32(4, 8); u16(8, 1); u16(10, 0x8769); u16(12, 4); u32(14, 1); u32(18, 26); u16(26, 1); u16(28, 0x9003); u16(30, 2); u32(32, 20); u32(36, 44);
    [...'2019:07:04 10:00:00'].forEach((ch, i) => t.setUint8(44 + i, ch.charCodeAt(0)));
    const app1 = [0xff, 0xe1, 0, 72, 69, 120, 105, 102, 0, 0, ...new Uint8Array(t.buffer)];
    const bytes = [...atob(c.toDataURL('image/jpeg').split(',')[1])].map((ch) => ch.charCodeAt(0));
    return btoa(String.fromCharCode(...bytes.slice(0, 2), ...app1, ...bytes.slice(2)));
  });
  await page.setInputFiles('[data-testid="photo-input"]', [{ name: 'dated.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') }]);
  await page.waitForFunction(() => Object.keys(window.__collage.store.getState().fills).length === 1);
  const day = () => page.evaluate(() => new Date(Object.values(window.__collage.store.getState().fills)[0].takenAt).toLocaleDateString('en-CA'));
  ok((await day()) === '2019-07-04', `the capture date is read from the photo (${await day()})`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open('carousel-collage');
    open.onsuccess = () => {
      const tx = open.result.transaction(['projects', 'photos'], 'readwrite');
      tx.objectStore('projects').openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; for (const f of Object.values(c.value.fills)) delete f.takenAt; c.update(c.value); c.continue(); };
      tx.objectStore('photos').openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; delete c.value.takenAt; c.update(c.value); c.continue(); };
      tx.oncomplete = () => done();
    };
  }));
  await page.reload(); await page.waitForSelector('canvas'); await page.waitForTimeout(1200);
  ok((await day()) === '2019-07-04', 'a project from before the stamp takes the date from the stored original');
  await page.context().close();

  // Make your own
  page = await open({ colorScheme: 'dark' });
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  await page.setInputFiles('[data-testid="photo-input"]', photos(2)); await page.waitForTimeout(1500); await selectFirst(page); await page.waitForTimeout(200);
  await tool(page).tap(); await pick(page, 'Home movie');
  ok((await S(page)).photos.filter((l) => l === 'movie').length === 1 && await page.locator('.dock .tool').count() === 5, 'works in Make your own, with five tools');
  await shot(page, 'film-make');
  // One photo left: nothing to give the look to
  await page.evaluate(() => { const g = window.__collage.store.getState(); g.removeElement(g.doc.elements.filter((e) => e.kind === 'photo')[1].id); });
  ok(await page.locator('.look-all').count() === 0, 'with one photo there is no "Use on all"');
  await page.context().close();

  // The panel at two widths, in both themes: in thumb reach, nothing cut
  for (const colorScheme of ['light', 'dark']) {
    page = await open({ colorScheme });
    await fill(page, 'good-things-3', 4); await selectFirst(page); await tool(page).tap(); await pick(page, 'Sunburn');
    for (const width of [412, 384]) {
      await page.setViewportSize({ width, height: 839 }); await page.waitForTimeout(700);
      const fit = await page.evaluate(() => {
        const panel = document.querySelector('.dropup'), body = panel.querySelector('.dropup-body');
        const controls = [...panel.querySelectorAll('button')];
        return { top: Math.round(panel.getBoundingClientRect().top / innerHeight * 100), scrolls: body.scrollHeight > body.clientHeight + 1,
          low: Math.min(...controls.map((b) => b.getBoundingClientRect().top)) > innerHeight * 0.55,
          small: controls.filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.textContent),
          cut: [...panel.querySelectorAll('.look span, .look-acts button')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent) };
      });
      ok(fit.low && !fit.scrolls && !fit.small.length && !fit.cut.length, `${colorScheme} ${width} px: the panel fits in thumb reach (${JSON.stringify(fit)})`);
      await shot(page, `film-panel-${colorScheme}-${width}`);
    }
    await page.context().close();
  }

  // What you see is what you export, on a photo turned and lying across two slides
  page = await open();
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  await page.evaluate(() => { const g = window.__collage.store.getState(); if (g.doc.slideCount < 2) g.addSlide(); });
  await page.setInputFiles('[data-testid="photo-input"]', photos(1)); await page.waitForTimeout(1500);
  await page.evaluate(() => { const g = window.__collage.store.getState(); const p = g.doc.elements[0]; g.commitBox(p.id, { x: 580, y: 150, w: 920, h: 1000, rotation: 6 }); g.select(null); });
  await page.evaluate(() => { const el = window.Konva.stages.at(-1).container().querySelector('canvas').parentElement; const st = window.Konva.stages.at(-1); el.dispatchEvent(new WheelEvent('wheel', { deltaY: 550 * st.scaleX(), bubbles: true, cancelable: true })); });
  for (const [name, set] of [['none'], ['film'], ['flash'], ['sunburn'], ['movie'], ['strip'], ['film', true], ['movie', true]]) {
    await page.evaluate(([name, on]) => { const g = window.__collage.store.getState(); const id = g.doc.elements[0].id; g.setLook([id], name === 'none' ? undefined : name); g.setStamp(id, on); }, [name, !!set]);
    await page.waitForTimeout(1500);
    const diff = await page.evaluate(async () => {
      const c = window.__collage, { doc, fills } = c.store.getState(), st = window.Konva.stages.at(-1), screen = st.getLayers()[1].getCanvas();
      const ratio = screen.getPixelRatio(), k = st.scaleX() * ratio;
      const out = await c.exportSlides({ doc, fills, slideWidthPx: Math.round(1080 * k), slides: [0, 1] });
      const slides = await Promise.all(out.slides.map((x) => createImageBitmap(x.blob)));
      const both = new OffscreenCanvas(slides[0].width * 2, slides[0].height), bg = both.getContext('2d');
      slides.forEach((b, i) => bg.drawImage(b, i * slides[0].width, 0));
      // The middle of the frame, across the cut between the slides, on screen and in the export.
      const area = { x: 700, y: 280, w: 700, h: 740 };
      const at = [st.x() * ratio + area.x * k, st.y() * ratio + area.y * k, area.w * k, area.h * k];
      const read = (source, from) => { const s = new OffscreenCanvas(175, 185), g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(source, ...from, 0, 0, 175, 185); return g.getImageData(0, 0, 175, 185).data; };
      const a = read(screen._canvas, at), b = read(both, [area.x * k, area.y * k, area.w * k, area.h * k]);
      // The stamp, low on the right of the frame and left of the cut.
      let worst = 0, sum = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) { const d = Math.abs(a[i] - b[i]); sum += d; worst = Math.max(worst, d); }
      return { mean: sum / (a.length * 0.75), worst, visible: at[0] >= 0 && at[0] + at[2] <= screen._canvas.width };
    });
    ok(diff.visible && diff.mean < 4, `${name}${set ? ' + stamp' : ''}: editor and export match across the seam (mean ${diff.mean.toFixed(2)}, worst ${diff.worst} of 255)`);
    if (name === 'movie' && set) await shot(page, 'film-seam');
  }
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
  await fill(page, 'that-was-3', 12); await selectFirst(page); await tool(page).tap(); await pick(page, 'Reel'); await tool(page).tap(); await page.waitForTimeout(300);
  await page.locator('.zoom-btn').tap(); await page.waitForTimeout(500);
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

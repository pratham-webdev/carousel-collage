// Browser check for the film looks, the date stamp and the template previews
// (PLAN.md §5.7), on a Pixel 7 screen and on a narrow one.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-film.cjs        (needs Playwright with Chromium)
//   node scripts/check-film.cjs 1/3    (only the first third: run 1/3, 2/3 and 3/3 side by side)
// BASE sets the app URL; SHOTS=dir saves a screenshot of each state.
const { chromium, devices } = require('playwright');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
const SAMPLES = path.join(__dirname, '../templates/samples');
let failed = 0;
// Each section opens its own page, so the parts can take turns: 1, 4, 7... then 2, 5, 8...
const [part, parts] = (process.argv[2] ?? '1/1').split('/').map(Number);
if (!(part >= 1 && part <= parts)) throw new Error('Give the part as 1/3');
let section = 0;
const mine = () => section++ % parts === part - 1;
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
  /** A colour table that changes no colour, laid out as the app's: 17 points a side, red fastest. */
  const IDENTITY = Buffer.from(Uint8Array.from({ length: 17 ** 3 * 3 }, (_, i) => {
    const n = (i / 3) | 0;
    return Math.round(([n % 17, ((n / 17) | 0) % 17, (n / 289) | 0][i % 3] * 255) / 16);
  }));
  const asBytes = { contentType: 'application/octet-stream' };
  /** The same patch, every pixel: film colour is quiet, so its average alone says little. */
  const patch = (page) => page.evaluate(() => {
    const g = window.__collage.store.getState(), st = window.Konva.stages.at(-1);
    const { box } = g.doc.elements.find((e) => e.kind === 'photo' || g.fills[e.id]);
    const c = st.toCanvas({ pixelRatio: 1, x: st.x() + (box.x + box.w * 0.3) * st.scaleX(), y: st.y() + (box.y + box.h * 0.3) * st.scaleX(), width: 40, height: 40 });
    return Array.from(c.getContext('2d').getImageData(0, 0, 40, 40).data);
  });
  const apart = (a, b) => a.reduce((n, v, i) => n + (i % 4 < 3 ? Math.abs(v - b[i]) : 0), 0) / 4800;

  // The drop-up, in a template
  const LOOKS = ['Off', 'Reel', 'Flash', 'Sunburn', 'Home movie'];
  const tool = (page) => page.getByRole('button', { name: 'Film', exact: true });
  const look = (page, name) => page.locator('.dropup').getByRole('radio', { name, exact: true });
  const stamp = (page) => page.locator('.dropup').getByRole('button', { name: 'Date stamp' });
  const pick = async (page, name) => { await look(page, name).tap(); await page.waitForTimeout(900); };
  const first = (page) => page.evaluate(() => { const g = window.__collage.store.getState(); const e = g.doc.elements.find((x) => x.kind === 'photo' || g.fills[x.id]); return { look: e.look, stamp: e.stamp, leak: e.leak, takenAt: (g.fills[e.id] ?? e).takenAt }; });
  /** Every thumbnail as it is drawn now. */
  const thumbs = (page) => page.locator('.look canvas').evaluateAll((all) => all.map((c) => c.toDataURL()));
  let page;
  if (mine()) {

  page = await open();
  await fill(page, 'good-things-3', 4); await selectFirst(page); await page.waitForTimeout(300);
  const plain = await colour(page), s0 = await S(page);
  ok(await page.locator('.tray-row button', { hasText: /^Film/ }).count() === 0, 'no "Film on all" beside Done');
  await tool(page).tap(); await page.locator('.look-row').waitFor(); await page.waitForTimeout(1500);
  ok((await page.locator('.look').allTextContents()).join() === LOOKS.join() && await look(page, 'Off').getAttribute('aria-checked') === 'true', 'Film opens Off and the four looks, Off chosen');
  const small = await thumbs(page);
  ok(new Set(small).size === 5, `five different thumbnails of this photo (${new Set(small).size})`);
  ok(await page.getByText('Tap Sunburn again').count() === 0, 'no leak hint yet');
  await shot(page, 'film-menu');
  await pick(page, 'Reel');
  const filmed = await colour(page);
  // Grain alone would change the pixels too, so compare with the same tap on a table that changes no colour.
  const bare = await open();
  await bare.context().route(/\.bin$/, (route) => route.fulfill({ body: IDENTITY, ...asBytes }));
  await fill(bare, 'good-things-3', 4); await selectFirst(bare); await bare.waitForTimeout(300);
  await tool(bare).tap(); await bare.locator('.look-row').waitFor(); await bare.waitForTimeout(1500); await pick(bare, 'Reel');
  const changed = apart(await patch(bare), await patch(page));
  await bare.context().close();
  ok((await first(page)).look === 'reel' && changed > 0.5, `one tap gives the photo the film's colour (${changed.toFixed(1)} of 255 a pixel from the same grain without it)`);
  const all = page.locator('.look-all');
  ok((await all.textContent()).trim() === 'Use on all 4', 'then offers the other photos');
  ok(await page.locator('.look.busy').count() === 0, 'no waiting sign once it is made');
  await all.tap(); await page.waitForTimeout(1500);
  let s = await S(page);
  ok(s.photos.every((l) => l === 'reel') && s.past === s0.past + 2 && await all.count() === 0, 'Use on all is one undo step, then goes: nothing left to copy');
  await shot(page, 'film-all');
  await page.getByRole('button', { name: 'Undo' }).tap(); s = await S(page);
  ok(s.photos.filter((l) => l === 'reel').length === 1, 'undo takes it off the others');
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
  ok(state.every((x) => x === 'flash2 true'), `Use on all takes the look and the stamp (${state})`);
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
  ok((await first(page)).look === 'reel' && !!(await first(page)).takenAt, 'Reset keeps the look and the photo\'s date');
  await page.waitForTimeout(1500); await page.reload(); await page.waitForSelector('canvas'); await page.waitForTimeout(1500);
  ok((await first(page)).look === 'reel' && far(filmed, await colour(page)) < 1, 'it is still there after reopening');
  await page.context().close();
  }

  if (mine()) {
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
  }

  if (mine()) {
  // Make your own
  page = await open({ colorScheme: 'dark' });
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  await page.setInputFiles('[data-testid="photo-input"]', photos(2)); await page.waitForTimeout(1500); await selectFirst(page); await page.waitForTimeout(200);
  await tool(page).tap(); await pick(page, 'Home movie');
  ok((await S(page)).photos.filter((l) => l === 'movie2').length === 1 && await page.locator('.dock .tool').count() === 5, 'works in Make your own, with five tools');
  await shot(page, 'film-make');
  // One photo left: nothing to give the look to
  await page.evaluate(() => { const g = window.__collage.store.getState(); g.removeElement(g.doc.elements.filter((e) => e.kind === 'photo')[1].id); });
  ok(await page.locator('.look-all').count() === 0, 'with one photo there is no "Use on all"');
  await page.context().close();
  }

  if (mine()) {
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
  }

  if (mine()) {
  // What you see is what you export, on a photo turned and lying across two slides
  page = await open();
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  await page.evaluate(() => { const g = window.__collage.store.getState(); if (g.doc.slideCount < 2) g.addSlide(); });
  await page.setInputFiles('[data-testid="photo-input"]', photos(1)); await page.waitForTimeout(1500);
  await page.evaluate(() => { const g = window.__collage.store.getState(); const p = g.doc.elements[0]; g.commitBox(p.id, { x: 580, y: 150, w: 920, h: 1000, rotation: 6 }); g.select(null); });
  await page.evaluate(() => { const el = window.Konva.stages.at(-1).container().querySelector('canvas').parentElement; const st = window.Konva.stages.at(-1); el.dispatchEvent(new WheelEvent('wheel', { deltaY: 550 * st.scaleX(), bubbles: true, cancelable: true })); });
  for (const [name, set] of [['none'], ['film'], ['flash'], ['sunburn'], ['movie'], ['strip'], ['reel'], ['flash2'], ['sunburn2'], ['movie2'], ['film', true], ['movie', true], ['reel', true], ['movie2', true]]) {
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
            let worst = 0, sum = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) { const d = Math.abs(a[i] - b[i]); sum += d; worst = Math.max(worst, d); }
      return { mean: sum / (a.length * 0.75), worst, visible: at[0] >= 0 && at[0] + at[2] <= screen._canvas.width };
    });
    ok(diff.visible && diff.mean < 4, `${name}${set ? ' + stamp' : ''}: editor and export match across the seam (mean ${diff.mean.toFixed(2)}, worst ${diff.worst} of 255)`);
    if (name === 'movie2' && set) await shot(page, 'film-seam');
    if (!set) continue;
    // The stamp is a sliver of the picture, so compare the pixels it alone changes.
    const grab = () => page.evaluate(async () => {
      const c = window.__collage, { doc, fills } = c.store.getState(), st = window.Konva.stages.at(-1), screen = st.getLayers()[1].getCanvas();
      const ratio = screen.getPixelRatio(), k = st.scaleX() * ratio, { box } = doc.elements[0];
      const out = await c.exportSlides({ doc, fills, slideWidthPx: Math.round(1080 * k), slides: [0, 1] });
      const slides = await Promise.all(out.slides.map((x) => createImageBitmap(x.blob)));
      const both = new OffscreenCanvas(slides[0].width * 2, slides[0].height), bg = both.getContext('2d');
      slides.forEach((b, i) => bg.drawImage(b, i * slides[0].width, 0));
      // The lower half of the frame, where the stamp is.
      const area = { x: box.x, y: box.y + box.h * 0.6, w: box.w, h: box.h * 0.5 };
      const w = Math.round(area.w * k), h = Math.round(area.h * k);
      const read = (source, x, y) => { const s = new OffscreenCanvas(w, h), g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(source, x, y, w, h, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
      const left = st.x() * ratio + area.x * k;
      (window.__grabs ??= []).push({ w, h, visible: left + w <= screen._canvas.width && left >= 0, screen: read(screen._canvas, left, st.y() * ratio + area.y * k), file: read(both, area.x * k, area.y * k) });
    });
    await grab();
    await page.evaluate(() => { const g = window.__collage.store.getState(); g.setStamp(g.doc.elements[0].id, false); });
    await page.waitForTimeout(1200);
    await grab();
    const stamped = await page.evaluate(() => {
      const [on, off] = window.__grabs.splice(0), { w, h } = on;
      // Where the stamp's orange is: what turning it on reddened.
      const mask = (key) => Uint8Array.from({ length: w * h }, (_, i) => {
        const a = on[key], b = off[key], j = i * 4;
        return a[j] > 200 && a[j] - a[j + 2] > 110 && Math.abs(a[j + 2] - b[j + 2]) + Math.abs(a[j + 1] - b[j + 1]) > 40 ? 1 : 0;
      });
      const file = mask('file'), seen = mask('screen');
      const columns = [...Array(w).keys()].filter((x) => { for (let y = 0; y < h; y++) if (file[y * w + x]) return true; return false; });
      if (!columns.length) return { visible: on.visible, size: 0, score: 0, controls: [] };
      const from = columns[0], wide = columns.at(-1) - from + 1;
      // Ten strips along the digits, each with less than a character: the worst decides.
      const score = (a, b) => Math.min(...[...Array(10).keys()].map((n) => {
        let both = 0, either = 0;
        for (let x = from + Math.floor(n * wide / 10); x < from + Math.floor((n + 1) * wide / 10); x++) for (let y = 0; y < h; y++) { const i = y * w + x; both += a[i] & b[i]; either += a[i] | b[i]; }
        return either ? both / either : 1;
      }));
      const spoil = (change) => Uint8Array.from(seen, (v, i) => change(v, i % w, i));
      // The measure itself has to fail a lost character and a shifted stamp.
      const controls = [spoil((v, x) => (x > from + wide * 0.8 && x < from + wide * 0.9 ? 0 : v)), spoil((v, x, i) => seen[i - Math.ceil(wide * 0.04)] ?? 0)].map((m) => score(file, m));
      return { visible: on.visible, size: file.reduce((n, v) => n + v, 0), score: score(file, seen), controls };
    });
    ok(stamped.visible && stamped.size > 100 && stamped.score > 0.55 && stamped.controls.length === 2 && stamped.controls.every((c) => c < 0.55),
      `${name}: every character of the stamp is where the export has it (${stamped.score.toFixed(2)}; a lost one ${stamped.controls[0]?.toFixed(2)}, shifted ${stamped.controls[1]?.toFixed(2)}; ${stamped.size} px)`);
  }
  await page.context().close();
  }

  if (mine()) {
  // Short screens with large text: both actions stay whole above the tray
  for (const width of [384, 412]) {
    page = await open({ viewport: { width, height: 640 } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.enable'); await cdp.send('Page.setFontSizes', { fontSizes: { standard: 20, fixed: 16 } });
    await fill(page, 'good-things-3', 4); await selectFirst(page); await tool(page).tap(); await pick(page, 'Sunburn');
    const acts = await page.locator('.look-acts button').evaluateAll((all) => all.map((b) => {
      const r = b.getBoundingClientRect();
      // The middle of each edge: the corners are rounded off.
      return [[r.left + r.width / 2, r.top + 2], [r.left + r.width / 2, r.bottom - 2], [r.left + 2, r.top + r.height / 2], [r.right - 2, r.top + r.height / 2]].every(([x, y]) => b.contains(document.elementFromPoint(x, y))) && r.height >= 44;
    }));
    const art = await page.locator('.look canvas').first().evaluate((c) => c.getBoundingClientRect().height);
    ok(acts.length === 2 && acts.every(Boolean) && art >= 30, `${width}×640, 125% text: Date stamp and Use on all are fully visible (${acts}, thumbnails ${Math.round(art)} px)`);
    await shot(page, `film-short-${width}`);
    await page.context().close();
  }
  }

  if (mine()) {
  // Crop mode zooms the stage: a cached frame is made again as sharp as the screen
  page = await open();
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  await page.setInputFiles('[data-testid="photo-input"]', photos(2)); await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const g = () => window.__collage.store.getState(), [a, b] = g().doc.elements;
    g().commitBox(a.id, { x: 60, y: 100, w: 300, h: 300, rotation: 0 }); g().commitBox(b.id, { x: 200, y: 420, w: 700, h: 700, rotation: 0 });
    g().setLook([a.id, b.id], 'movie'); g().select(a.id);
  });
  await page.waitForTimeout(1500);
  const sharp = () => page.evaluate(() => { const st = window.Konva.stages.at(-1); return { need: st.scaleX() * window.Konva.pixelRatio, have: st.find((n) => n.getClassName() === 'Group' && n.isCached()).map((n) => n._getCanvasCache().scene.pixelRatio) }; });
  const was = await sharp();
  await page.getByRole('button', { name: 'Crop photo' }).tap(); await page.waitForTimeout(1500);
  const cropped = await sharp();
  ok(cropped.need > was.need * 1.3 && cropped.have.length > 0 && cropped.have.every((r) => Math.abs(r - cropped.need) < 0.01), `crop mode: cached frames are re-made at the new scale (${was.need.toFixed(2)} → ${cropped.need.toFixed(2)}, cached ${cropped.have.map((r) => r.toFixed(2))})`);
  await page.context().close();
  }

  if (mine()) {
  // A worker that fails, then works: the same tap tries again
  page = await open();
  page.removeAllListeners('console'); // the failure is logged, on purpose
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (m, ...rest) { return post.call(this, window.__breakLooks && m?.path?.[0] === 'look' ? { ...m, path: ['broken'] } : m, ...rest); };
  });
  await fill(page, 'good-things-3', 4); await selectFirst(page); await tool(page).tap(); await page.locator('.look-row').waitFor(); await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__breakLooks = true; });
  // A look with marks of its own (a leak, a strip) draws none of them when it can't be made.
  const frame = () => page.evaluate(() => { const g = window.__collage.store.getState(); return window.Konva.stages.at(-1).findOne(`#${g.selectedId}`).toDataURL({ pixelRatio: 1 }); });
  const bare = await frame();
  // Strip has no entry any more; an old photo can still hold it.
  for (const name of ['Sunburn', 'Strip', 'Home movie']) {
    if (name === 'Strip') { await page.evaluate(() => { const g = window.__collage.store.getState(); g.setLook([g.selectedId], 'strip'); }); await page.waitForTimeout(900); }
    else await pick(page, name);
    ok(await page.getByText('Couldn\'t make this look').count() === 1 && await frame() === bare, `${name}, failed, leaves the plain photo alone`);
  }
  await pick(page, 'Off');
  await pick(page, 'Flash');
  const failing = await colour(page);
  ok(await page.getByText('Couldn\'t make this look').count() === 1 && await page.locator('.dropup').count() === 1, 'a failed look says so');
  await page.evaluate(() => { window.__breakLooks = false; });
  await pick(page, 'Flash');
  ok(await page.getByText('Couldn\'t make this look').count() === 0 && far(failing, await colour(page)) > 3, 'tapping it again makes it');
  await page.context().close();
  }

  if (mine()) {
  // A frame with no room for the date says so, and keeps the choice
  page = await open();
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  await page.setInputFiles('[data-testid="photo-input"]', photos(1)); await page.waitForTimeout(1500); await selectFirst(page); await page.waitForTimeout(200);
  await tool(page).tap(); await page.locator('.look-row').waitFor();
  const resize = async (w, h) => { await page.evaluate(([w, h]) => { const g = window.__collage.store.getState(); g.commitBox(g.selectedId, { x: 100, y: 100, w, h, rotation: 0 }); }, [w, h]); await page.waitForTimeout(300); };
  const noRoom = page.getByText('too small to show the date');
  const dated = page.getByRole('button', { name: 'Date stamp' });
  await resize(60, 80);
  ok(await noRoom.count() === 0, 'a small frame says nothing while the stamp is off');
  await dated.tap(); await page.waitForTimeout(300);
  ok(await noRoom.count() === 1 && await dated.getAttribute('aria-pressed') === 'true', 'with it on, the menu says the frame is too small');
  await shot(page, 'film-stamp-small');
  await resize(700, 900);
  ok(await noRoom.count() === 0 && (await first(page)).stamp === true, 'made bigger, the stamp is still on and the line goes');
  await page.context().close();
  }

  if (mine()) {
  // A look chosen while photos are still coming in
  page = await open();
  await page.goto(at('?debug#/new/good-things-3')); await page.waitForURL(/#\/p\//); await page.waitForSelector('canvas');
  await page.setInputFiles('[data-testid="photo-input"]', photos(4));
  await page.waitForFunction(() => Object.keys(window.__collage.store.getState().fills).length >= 1);
  const early = await page.evaluate(() => { const g = window.__collage.store.getState(); const id = Object.keys(g.fills)[0]; g.setLook([id], 'sunburn'); return { id, filled: Object.keys(g.fills).length }; });
  await page.waitForFunction(() => Object.keys(window.__collage.store.getState().fills).length === 4); await page.waitForTimeout(2000);
  const after = await page.evaluate((id) => { const g = window.__collage.store.getState(); return { kept: g.doc.elements.find((e) => e.id === id).look, shown: window.Konva.stages.at(-1).find('Image').length }; }, early.id);
  ok(early.filled < 4 && after.kept === 'sunburn' && after.shown === 4, `a look chosen mid-import stays, and every photo arrives (chosen at ${early.filled} of 4)`);

  // Swap, save as template, duplicate, back up and restore: the look and stamp go along
  const looks = () => page.evaluate(() => { const g = window.__collage.store.getState(); return g.doc.elements.filter((e) => g.fills[e.id]).map((e) => `${g.fills[e.id].blobId.slice(-4)} ${e.look ?? '-'} ${!!e.stamp} ${e.leak ?? 0} ${g.fills[e.id].takenAt > 0}`); });
  await page.evaluate((id) => { const g = window.__collage.store.getState(); g.setStamp(id, true); g.newLeak(id);
    // Two frames within reach of a thumb, on the first slide.
    g.doc.elements.filter((e) => e.kind === 'photoFrame').slice(0, 2).forEach((e, i) => g.commitBox(e.id, { x: 60 + i * 500, y: 60, w: 460, h: 560, rotation: 0 }));
    // Old names and new ones side by side.
    const others = Object.keys(g.fills).filter((x) => x !== id);
    ['reel', 'movie', 'flash2'].forEach((l, i) => g.setLook([others[i]], l));
    g.select(null); g.select(id); }, early.id);
  await page.waitForTimeout(1500);
  const [a0, b0] = await looks();
  await page.getByRole('button', { name: 'Swap with another photo' }).tap(); await page.waitForTimeout(600);
  const other = await page.evaluate(() => { const st = window.Konva.stages.at(-1), g = window.__collage.store.getState(), b = g.doc.elements.filter((e) => g.fills[e.id])[1].box, r = st.container().getBoundingClientRect(); return [r.x + st.x() + (b.x + b.w / 2) * st.scaleX(), r.y + st.y() + (b.y + b.h / 5) * st.scaleX()]; });
  await page.touchscreen.tap(...other); await page.waitForTimeout(800);
  const [a1, b1] = await looks();
  ok(a1 === b0 && b1 === a0 && b1.includes('sunburn true 1 true') && a1.includes(' reel '), `Swap moves the look, stamp, leak and date with the photo (${a0} ⇄ ${b0} → ${a1} | ${b1})`);
  await page.getByRole('button', { name: 'Undo' }).tap(); await page.waitForTimeout(600);
  const undone = await looks();
  await page.getByRole('button', { name: 'Redo' }).tap(); await page.waitForTimeout(600);
  ok(undone[0] === a0 && undone[1] === b0 && (await looks())[0] === a1, 'and Undo and Redo put old and new looks back where they were');
  await page.evaluate(() => window.__collage.store.getState().select(null));
  const saved = await looks();
  const framed = () => page.evaluate(() => window.__collage.store.getState().doc.elements.filter((e) => e.kind === 'photoFrame').map((e) => `${e.look ?? '-'} ${!!e.stamp} ${e.leak ?? 0}`));
  const frames = await framed();
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Looks kept' : undefined));
  await page.getByRole('button', { name: 'Settings', exact: true }).tap(); await page.getByRole('button', { name: 'Save as template' }).tap(); await page.waitForTimeout(1500);
  await page.waitForTimeout(1000);
  const template = await page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open('carousel-collage');
    open.onsuccess = () => { open.result.transaction('templates').objectStore('templates').getAll().onsuccess = (e) => done(e.target.result.map((t) => (t.doc ?? t).elements.filter((el) => el.kind === 'photoFrame').map((el) => `${el.look ?? '-'} ${!!el.stamp} ${el.leak ?? 0}`))); };
  }));
  ok(template.length === 1 && template[0].join() === frames.join(), `Save as template keeps each frame's look and stamp (${template[0]?.join(' / ')})`);

  const savedId = await page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open('carousel-collage');
    open.onsuccess = () => { open.result.transaction('templates').objectStore('templates').getAll().onsuccess = (e) => done(e.target.result[0].id); };
  }));
  const from = page.url();
  await page.goto(at(`?debug#/new/${savedId}`)); await page.waitForURL(/#\/p\//); await page.waitForSelector('canvas'); await page.waitForTimeout(800);
  ok((await framed()).join() === frames.join(), 'a project started from that template has each old and new look');
  await page.evaluate((id) => indexedDB.open('carousel-collage').onsuccess = (e) => e.target.result.transaction('projects', 'readwrite').objectStore('projects').delete(id), page.url().split('#/p/')[1]);
  await page.waitForTimeout(500);
  await page.goto(at('?debug#/')); await page.waitForSelector('text=Back up everything');
  await page.getByRole('button', { name: /duplicate or delete/ }).first().tap(); await page.getByRole('button', { name: 'Duplicate', exact: true }).tap(); await page.waitForTimeout(1500);
  const projects = () => page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open('carousel-collage');
    open.onsuccess = () => { open.result.transaction('projects').objectStore('projects').getAll().onsuccess = (e) => done(e.target.result.map((p) => ({ id: p.id, state: p.doc.elements.filter((el) => p.fills[el.id]).map((el) => `${p.fills[el.id].blobId.slice(-4)} ${el.look ?? '-'} ${!!el.stamp} ${el.leak ?? 0} ${p.fills[el.id].takenAt > 0}`).join() }))); };
  }));
  const copies = await projects();
  ok(copies.length === 2 && copies.every((p) => p.state === saved.join()), 'Duplicate keeps them');
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: /Back up everything/ }).tap();
  const zip = readFileSync(await (await download).path()); // before the context goes
  await page.context().close();
  page = await open();
  page.on('dialog', (d) => d.accept());
  await page.goto(at('?debug#/')); await page.locator('.home-more input[type=file]').setInputFiles({ name: 'backup.zip', mimeType: 'application/zip', buffer: zip });
  await page.waitForTimeout(2500);
  const restored = await projects();
  ok(restored.length === 2 && restored.every((p) => p.state === saved.join()), 'backup and restore keep them');
  await page.goto(at(`?debug#/p/${restored[0].id}`)); await page.waitForSelector('canvas'); await page.waitForTimeout(2500);
  ok((await looks()).join() === saved.join(), 'and the restored project opens with them');

  // The export preview shows the looks and the stamp
  await page.locator('.project-bar .project-export').click();
  await page.waitForFunction(() => document.querySelector('.xp-track li .xp-slide img')?.complete);
  await page.waitForTimeout(1500);
  const preview = () => page.locator('.xp-track li .xp-slide img').first().evaluate(async (img) => {
    await img.decode(); const c = new OffscreenCanvas(img.naturalWidth, img.naturalHeight), g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return [...g.getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 401 === 0)].join();
  });
  const withLooks = await preview();
  await shot(page, 'film-export-preview');
  const matches = await page.evaluate(async () => {
    const c = window.__collage, { doc, fills } = c.store.getState();
    const img = document.querySelector('.xp-track li .xp-slide img');
    const want = await c.exportSlides({ doc, fills, slideWidthPx: img.naturalWidth, slides: [0] });
    const bytes = async (b) => new Uint8Array(await b.arrayBuffer()).join();
    const bare = { ...doc, elements: doc.elements.map((e) => ({ ...e, look: undefined, stamp: undefined })) };
    const plain = await c.exportSlides({ doc: bare, fills, slideWidthPx: img.naturalWidth, slides: [0] });
    const shown = await bytes(await (await fetch(img.src)).blob());
    return { export: shown === await bytes(want.slides[0].blob), plain: shown === await bytes(plain.slides[0].blob) };
  });
  ok(withLooks.length > 0 && matches.export && !matches.plain, `the export preview shows the looks and stamp (${JSON.stringify(matches)})`);
  await page.context().close();
  }

  if (mine()) {
  // Looks saved before the colour tables: drawn as they were, shown as their current entry, never swapped on their own
  page = await open();
  await fill(page, 'good-things-3', 4); await selectFirst(page);
  const stored = () => first(page).then((f) => f.look);
  const set = async (name) => { await page.evaluate((n) => { const g = window.__collage.store.getState(); g.setLook([g.selectedId], n); }, name); await page.waitForTimeout(900); };
  await set('film'); await tool(page).tap(); await page.locator('.look-row').waitFor(); await page.waitForTimeout(1500);
  const chosen = () => page.locator('.look[aria-checked="true"]').allTextContents().then((all) => all.join());
  ok(await chosen() === 'Reel', `an old Reel shows as Reel (${await chosen()})`);
  const was = await colour(page), past = (await S(page)).past;
  await pick(page, 'Reel');
  ok(await stored() === 'reel' && (await S(page)).past === past + 1 && far(was, await colour(page)) > 6, 'tapping the marked entry moves the photo to the new version, one undo step');
  await page.getByRole('button', { name: 'Undo' }).tap(); await page.waitForTimeout(900);
  ok(await stored() === 'film' && far(was, await colour(page)) === 0 && await chosen() === 'Reel', 'and Undo brings the old one back exactly');
  for (const [old, label, now] of [['flash', 'Flash', 'flash2'], ['sunburn', 'Sunburn', 'sunburn2'], ['movie', 'Home movie', 'movie2']]) {
    await set(old);
    const marked = await chosen();
    await pick(page, label);
    ok(marked === label && await stored() === now && !(await first(page)).leak, `an old ${label} shows as ${label}, and a tap moves it on`);
  }
  await set('sunburn2'); await pick(page, 'Sunburn');
  ok((await first(page)).leak === 1, 'later taps on Sunburn give another leak');
  await set('strip');
  ok(await chosen() === '' && await page.locator('.look').count() === 5, 'Strip has no entry, and nothing else claims it');

  // At rest a Reel frame is drawn exactly; its quick copy is only for moving
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__collage.store.getState().select(null));
  for (const name of ['reel', 'film']) {
    await page.evaluate((n) => { const g = window.__collage.store.getState(); g.setLook([Object.keys(g.fills)[0]], n); }, name); await page.waitForTimeout(1500);
    const stage = () => page.evaluate(() => { const st = window.Konva.stages.at(-1); return { kept: st.find((n) => n.getClassName() === 'Group' && n.isCached()).length, pixels: st.getLayers()[1].getCanvas()._canvas.toDataURL() }; });
    const rest = await stage();
    const moving = await page.evaluate(async () => {
      const st = window.Konva.stages.at(-1), x = st.x(), frame = () => new Promise((f) => requestAnimationFrame(f));
      for (let i = 1; i <= 5; i++) { st.x(x - i * 8); await frame(); await frame(); }
      const kept = st.find((n) => n.getClassName() === 'Group' && n.isCached()).length;
      st.x(x); return kept;
    });
    await page.waitForTimeout(600);
    const after = await stage();
    ok(rest.kept === 0 && moving > 0 && after.kept === 0 && after.pixels === rest.pixels, `${name}: kept only while the canvas moves (${rest.kept}, ${moving}, ${after.kept}), and at rest the same pixels as before`);
  }
  await page.context().close();
  }

  if (mine()) {
  // The tables are asked for when a look is first used, are there offline, and a wait shows meanwhile
  page = await open({ serviceWorkers: 'allow' });
  const asked = [];
  page.context().on('request', (r) => { if (r.url().endsWith('.bin') && !r.serviceWorker()) asked.push(r.url()); });
  await fill(page, 'good-things-3', 4); await selectFirst(page);
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(500);
  ok(asked.length === 0, `no colour table is loaded before a look is used (${asked.length})`);
  const kept = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat().filter((u) => /\.bin(\?|$)/.test(u)).length);
  ok(kept === 4, `the four tables are kept for offline use (${kept})`);
  await page.reload(); await page.waitForSelector('canvas'); await page.waitForTimeout(800); await selectFirst(page);
  await page.context().setOffline(true);
  // Hold the answer back, to see the wait.
  await page.evaluate(() => { const post = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...rest) { if (m?.path?.[0] !== 'look') return post.call(this, m, ...rest); setTimeout(() => post.call(this, m, ...rest), 600); }; });
  await tool(page).tap(); await page.locator('.look-row').waitFor(); await page.waitForTimeout(300);
  ok(await page.locator('.look.busy').count() > 0, 'a waiting sign shows while looks are being made');
  await shot(page, 'film-waiting');
  await page.waitForFunction(() => !document.querySelector('.look.busy'), null, { timeout: 15000 });
  const bare = await colour(page);
  await look(page, 'Home movie').tap();
  await page.waitForTimeout(100);
  ok(await look(page, 'Home movie').getAttribute('aria-busy') === 'true', 'and on the chosen look while its photo is made');
  await page.waitForFunction(() => !document.querySelector('.look.busy'), null, { timeout: 15000 });
  await page.waitForTimeout(600);
  ok(await page.getByText('Couldn\'t make this look').count() === 0 && far(bare, await colour(page)) > 3, 'offline, the look is made');
  ok(asked.length > 0, `and they are asked for only then (${asked.length})`);
  await page.context().close();
  }

  if (mine()) {
  // Duplicating an item keeps its look, old or new
  page = await open();
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  await page.setInputFiles('[data-testid="photo-input"]', photos(2)); await page.waitForTimeout(1500);
  const copies = await page.evaluate(() => {
    const g = () => window.__collage.store.getState(), [a, b] = g().doc.elements;
    g().setLook([a.id], 'strip'); g().setLook([b.id], 'movie2'); g().duplicateElement(a.id); g().duplicateElement(b.id);
    return g().doc.elements.map((e) => e.look).join();
  });
  ok(copies === 'strip,movie2,strip,movie2', `Duplicate keeps the look (${copies})`);
  await page.context().close();
  }

  if (mine()) {
  // One table that cannot be had, and one that is slow: the rest carry on
  page = await open();
  page.removeAllListeners('console'); // the failures are logged, on purpose
  let lost = true;
  await page.context().route(/reel-[^/]*\.bin$/, (route) => (lost ? route.abort() : route.continue()));
  let release;
  const held = new Promise((r) => { release = r; });
  await page.context().route(/movie-[^/]*\.bin$/, async (route) => { await held; await route.continue(); });
  await fill(page, 'good-things-3', 4); await selectFirst(page); await tool(page).tap(); await page.locator('.look-row').waitFor(); await page.waitForTimeout(2000);
  const waiting = () => page.locator('.look.busy').allTextContents().then((all) => all.join());
  const art = (name) => look(page, name).locator('canvas').evaluate((c) => c.toDataURL());
  const unmade = await art('Off');
  ok(await waiting() === 'Home movie', `only the slow table's look still waits (${await waiting()})`);
  ok(await art('Flash') !== unmade && await art('Sunburn') !== unmade && await art('Reel') === unmade, 'the other thumbnails are made; the failed one shows the plain photo');
  await shot(page, 'film-slow-and-lost');
  release(); await page.waitForTimeout(1500);
  ok(await waiting() === '' && await art('Home movie') !== unmade, 'and it arrives');
  await pick(page, 'Reel');
  ok(await page.getByText('Couldn\'t make this look').count() === 1 && await waiting() === '', 'choosing the failed look says so, with no sign left waiting');
  await pick(page, 'Flash');
  ok((await first(page)).look === 'flash2' && await page.getByText('Couldn\'t make this look').count() === 0, 'another look still works');
  lost = false;
  await pick(page, 'Reel');
  ok(await page.getByText('Couldn\'t make this look').count() === 0 && await art('Reel') !== unmade && await waiting() === '', 'tapped again with the table back, it is made, thumbnail too');
  await page.context().close();
  }

  if (mine()) {
  // Photos unlike the samples: one channel, a wide gamut, 12 megapixels
  page = await open();
  await page.goto(at('?debug#/make')); await page.locator('.make-start').tap(); await page.waitForSelector('canvas');
  // A true greyscale PNG, which a canvas cannot write.
  const zlib = require('node:zlib');
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(8 + body.length);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), 4 + body.length);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(600, 0); head.writeUInt32BE(800, 4); head[8] = 8;
  const rows = Buffer.alloc(800 * 601); for (let y = 0; y < 800; y++) for (let x = 0; x < 600; x++) rows[y * 601 + 1 + x] = (x * 255) / 599;
  const grey = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
  const made = await page.evaluate(async () => {
    const paint = async (w, h, colorSpace, type) => {
      const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { colorSpace }), over = g.createLinearGradient(0, 0, w, h);
      // The wide one uses colours past what sRGB holds.
      const stops = colorSpace === 'srgb' ? ['#c8503c', '#3ca050', '#3c64c8', '#e6c8b4']
        : ['color(display-p3 0.9 0.2 0.15)', 'color(display-p3 0.2 0.75 0.3)', 'color(display-p3 0.2 0.35 0.85)', 'color(display-p3 0.9 0.8 0.7)'];
      stops.forEach((s, i) => over.addColorStop(i / 3, s));
      g.fillStyle = over; g.fillRect(0, 0, w, h);
      return Array.from(new Uint8Array(await (await c.convertToBlob({ type, quality: 0.9 })).arrayBuffer()));
    };
    return { wide: await paint(900, 1200, 'display-p3', 'image/png'), large: await paint(4000, 3000, 'srgb', 'image/jpeg') };
  });
  for (const [what, file] of [
    ['greyscale', { name: 'grey.png', mimeType: 'image/png', buffer: grey }],
    ['wide-gamut', { name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(made.wide) }],
    ['12 megapixel', { name: 'large.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(made.large) }],
  ]) {
    await page.evaluate(() => { const g = window.__collage.store.getState(); g.doc.elements.forEach((e) => g.removeElement(e.id)); });
    await page.setInputFiles('[data-testid="photo-input"]', [file]);
    await page.waitForFunction(() => window.__collage.store.getState().doc.elements.length === 1, null, { timeout: 30000 });
    const out = await page.evaluate(async () => {
      const c = window.__collage, { doc } = c.store.getState();
      const el = { ...doc.elements[0], box: { x: 0, y: 0, w: 1080, h: 1350, rotation: 0 } };
      const middle = async (look) => {
        const r = await c.exportSlides({ doc: { ...doc, slideCount: 1, elements: [{ ...el, look }] }, fills: {}, slideWidthPx: 2160 });
        const b = await createImageBitmap(r.slides[0].blob), k = new OffscreenCanvas(54, 68), g = k.getContext('2d');
        g.drawImage(b, b.width / 4, b.height / 4, b.width / 2, b.height / 2, 0, 0, 54, 68);
        return { missing: r.slidesMissingPhotos.length, data: g.getImageData(0, 0, 54, 68).data };
      };
      const plain = await middle(undefined), all = [];
      for (const name of ['reel', 'flash2', 'sunburn2', 'movie2']) {
        const t0 = performance.now(), x = await middle(name);
        const sum = (d) => d.reduce((n, v, i) => n + v * [0.3, 0.59, 0.11, 0][i % 4], 0) / (54 * 68);
        all.push({ missing: x.missing, changed: x.data.reduce((n, v, i) => n + Math.abs(v - plain.data[i]), 0) / x.data.length, light: Math.abs(sum(x.data) - sum(plain.data)), ms: Math.round(performance.now() - t0) });
      }
      return all;
    });
    ok(out.every((x) => !x.missing && x.changed > 0.5 && x.light < 45), `${what}: every look exports, changed and about as bright (${out.map((x) => `${x.changed.toFixed(1)}/${x.light.toFixed(0)}`).join(' ')}; ${Math.max(...out.map((x) => x.ms))} ms at most)`);
  }
  await page.context().close();
  }

  if (mine()) {
  // Film templates: on from the start, same in the export, and seamless
  page = await open();
  await fill(page, 'film-reel-3', 4);
  ok((await S(page)).photos.every((l) => l === 'reel'), 'film templates start with the look on');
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
  }

  if (mine()) {
  // Narrow phone: the tray row still fits
  page = await open({ viewport: { width: 360, height: 740 } });
  await fill(page, 'that-was-3', 12); await selectFirst(page); await tool(page).tap(); await pick(page, 'Reel'); await tool(page).tap(); await page.waitForTimeout(300);
  await page.locator('.zoom-btn').tap(); await page.waitForTimeout(500);
  const row = await page.evaluate(() => { const r = document.querySelector('.tray-row'); return { fits: r.scrollWidth <= r.clientWidth, wrapped: [...r.querySelectorAll('.tray-zoom, .tray-done')].filter((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().height > 26 || e.scrollWidth > e.clientWidth; }).map((e) => e.textContent), right: Math.round(r.lastElementChild.getBoundingClientRect().right), cut: [...document.querySelectorAll('.dock .tool span')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent) }; });
  ok(row.fits && row.wrapped.length === 0 && row.right <= 360 && row.cut.length === 0, `360 px screen: nothing wraps or gets cut (${JSON.stringify(row)})`);
  await shot(page, 'film-narrow');
  await page.context().close();
  }

  if (mine()) {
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
  }

  await browser.close();
  console.log(failed ? `${failed} FAILED` : 'All good'); process.exitCode = failed ? 1 : 0;
})();

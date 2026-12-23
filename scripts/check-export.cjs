// Browser check for the export preview (PLAN.md §5.5): taps to share and save,
// early and expired taps, batches, states and the edge warnings.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-export.cjs      (needs Playwright with Chromium)
// BASE sets the app URL; SHOTS=dir saves a screenshot of each state.
// The share sheet is stubbed: navigator.share only records what it was given.
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
let failed = 0;
const ok = (c, m) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };
const shot = async (page, name) => { if (OUT) { await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/x-${name}.png` }); } };

/** Before the app loads: a fake share sheet, a slow or broken encoder, and a count of encodes. */
const STUBS = ({ noShare }) => {
  window.__shares = []; window.__shareError = null; window.__shareDelay = 0; window.__slow = 0; window.__breakOnce = false; window.__jpegs = 0;
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: noShare ? undefined : () => true });
  Object.defineProperty(navigator, 'share', { configurable: true, value: noShare ? undefined : async (data) => {
    if (window.__shareError) throw new DOMException('stub', window.__shareError);
    window.__shares.push(data.files.map((f) => f.name));
    await new Promise((r) => setTimeout(r, window.__shareDelay));
  } });
  // The test driver's own calls count as taps in Chrome, so a tap would never age here.
  // This counts only real clicks, for the 5 s Chrome gives them.
  let clicked = -1e9;
  addEventListener('click', () => { clicked = performance.now(); }, true);
  Object.defineProperty(navigator, 'userActivation', { configurable: true, get: () => ({ isActive: performance.now() - clicked < 5000 }) });
  const real = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (cb, type, q) {
    // Full-size slides only: thumbnails aren't part of an export.
    if (type !== 'image/jpeg' || q !== 0.92) return real.call(this, cb, type, q);
    window.__jpegs++;
    if (window.__breakOnce) { window.__breakOnce = false; return cb(null); }
    const slow = window.__slow;
    real.call(this, (b) => setTimeout(() => cb(b), slow), type, q);
  };
};

const PHOTO = () => {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 1200); g.addColorStop(0, '#2b2f63'); g.addColorStop(0.5, '#c8577a'); g.addColorStop(0.62, '#f6a65b'); g.addColorStop(1, '#1d1b3b');
  x.fillStyle = g; x.fillRect(0, 0, 1600, 1200); return c.toDataURL('image/jpeg').split(',')[1];
};

async function open(browser, { scheme = 'light', width = 412, noShare = false, template = 'good-things-3', photos = 4 } = {}) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width, height: width === 384 ? 832 : 839 }, colorScheme: scheme, serviceWorkers: 'block' });
  await ctx.addInitScript(STUBS, { noShare });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [], downloads = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.goto(new URL('?debug#/', BASE).href);
  await page.waitForFunction(() => window.__collage);
  const b64 = await page.evaluate(PHOTO);
  await page.goto(new URL(`?debug#/new/${template}`, BASE).href);
  await page.waitForURL(/#\/p\//); await page.waitForSelector('canvas');
  if (photos) {
    await page.setInputFiles('[data-testid="photo-input"]', Array.from({ length: photos }, (_, i) => ({ name: `${i}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') })));
    await page.waitForFunction((n) => Object.keys(window.__collage.store.getState().fills).length === n, photos);
  }
  await page.waitForTimeout(300);
  const x = page.locator('dialog.xp');
  const api = {
    ctx, page, errors, downloads, x,
    btn: (name) => x.getByRole('button', { name, exact: true }),
    main: (start) => x.locator('.xp-main', { hasText: start }),
    export: async () => { await page.locator('.project-bar .project-export').click(); await x.waitFor(); },
    drawn: () => page.waitForFunction(() => document.querySelector('.xp-track li .xp-slide img')?.complete),
    /** Every slide is drawn: the last one has been encoded and handed over. */
    all: async (n = 3) => { await page.waitForFunction((k) => window.__jpegs >= k, n); await page.waitForTimeout(250); },
    shares: () => page.evaluate(() => window.__shares),
    set: (o) => page.evaluate((v) => Object.assign(window, v), o),
    close: async () => { await api.btn('Close').click(); await x.waitFor({ state: 'detached' }); },
  };
  return api;
}

const primary = (loc) => loc.evaluate((e) => e.classList.contains('btn-primary'));

async function main(browser, scheme, width) {
  console.log(`--- ${scheme}, ${width} wide`);
  const a = await open(browser, { scheme, width });
  const { page, x } = a;
  ok(await page.evaluate(() => performance.getEntriesByName('export:start').length + window.__jpegs) === 0, 'nothing is rendered before Export is tapped');
  await a.export(); await a.drawn(); await a.all();
  await shot(page, `${scheme}-${width}-ready`);
  const vh = page.viewportSize().height;
  const reach = await x.locator('.xp-bar button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.top, r.height, r.width, e.scrollWidth <= e.clientWidth + 1]; }));
  ok(reach.every(([top, h, w, fits]) => top > vh * 0.55 && h >= 44 && w >= 44 && fits), `every button is thumb-sized, in the bottom 45% and its words fit (${reach.length})`);
  ok(await x.locator('.xp-count').textContent() === '1/3' && await x.locator('.xp-dots i').count() === 3, 'the counter and dots start at slide 1');

  await a.main('Share').click();
  await x.getByText('Shared', { exact: true }).waitFor();
  const [first] = await a.shares();
  ok((await a.shares()).length === 1 && first.length === 3 && first.every((n, i) => n.endsWith(`-0${i + 1}.jpg`)), 'Share: one tap sends all 3, numbered in order');
  await a.btn('Save').click();
  await x.getByText('3 slides saved').waitFor();
  ok(a.downloads.length === 3, `Save: one tap saves all 3 (${a.downloads.length})`);
  await shot(page, `${scheme}-${width}-saved`);

  // Swipe to slide 2 and save only that one.
  await x.locator('.xp-track').evaluate((t) => t.scrollTo({ left: t.clientWidth, behavior: 'instant' }));
  await a.btn('Slide 2').click();
  ok(await x.locator('.xp-count').textContent() === '2/3', 'swiping moves the counter and the "Slide n" choice');
  await a.btn('Save').click();
  await x.getByText('Slide 2 saved').waitFor();
  ok(a.downloads.length === 4 && a.downloads[3].endsWith('-02.jpg'), 'Save: "Slide 2" saves that one only');

  await a.btn('Choose…').click();
  await x.locator('.picks').waitFor();
  await x.locator('.picks').getByText('Slide 2', { exact: true }).click();
  ok(await a.btn('2 chosen').count() === 1, 'Choose: unticking a slide says "2 chosen"');
  await page.waitForFunction(() => document.querySelectorAll('.xp .picks img').length === 3);
  await shot(page, `${scheme}-${width}-choose`);
  await x.getByRole('button', { name: 'Select all' }).click();
  await x.getByRole('button', { name: 'Clear all' }).click();
  ok(await a.main('Save').isDisabled() && await a.main('Share').isDisabled(), 'no slides chosen: Save and Share wait');
  await page.keyboard.press('Escape');
  ok(await x.count() === 1 && await x.locator('.picks').count() === 0, 'Escape closes the chooser first');
  await a.btn('All 3').click();

  await a.btn('Options').click();
  await shot(page, `${scheme}-${width}-options`);
  await x.getByRole('button', { name: 'Save as one .zip' }).click();
  await x.getByText('3 slides saved as one .zip').waitFor();
  ok(a.downloads.at(-1).endsWith('.zip'), 'Options: saves one .zip');

  // Reopening is instant; an edit drops the kept slides.
  await a.btn('Close').click(); await x.waitFor({ state: 'detached' });
  let before = await page.evaluate(() => window.__jpegs);
  await a.export(); await a.drawn(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.__jpegs) === before, 'reopening uses the slides already drawn');
  await page.keyboard.press('Escape'); await x.waitFor({ state: 'detached' });
  ok(true, 'Escape (and Back) closes the preview');
  await page.evaluate(() => window.__collage.store.getState().setBackground({ type: 'solid', color: '#123456' }));
  await a.export(); await a.all(before + 3);
  ok(await page.evaluate(() => window.__jpegs) === before + 3, 'after an edit they are drawn again');

  await a.btn('Options').click();
  before = await page.evaluate(() => window.__jpegs);
  await x.getByRole('radio', { name: /1080/ }).click(); await a.all(before + 3);
  await a.close(); await a.export(); await a.btn('Options').click();
  ok(await x.getByRole('radio', { name: /1080/ }).getAttribute('aria-checked') === 'true', 'the size is remembered');
  await a.btn('Options').click();

  // A cancelled share says nothing; a failed one points at Save.
  await a.set({ __shareError: 'AbortError' });
  await a.main('Share').click(); await page.waitForTimeout(300);
  ok(await x.locator('.xp-note').count() === 0 && await primary(a.main('Share')), 'cancelled share: nothing changes');
  await a.set({ __shareError: 'DataError' });
  await a.main('Share').click();
  await x.getByText('Sharing failed. Save instead.').waitFor();
  ok(await primary(a.main('Save')) && !(await primary(a.main('Share'))), 'failed share: Save becomes the main button');
  await a.set({ __shareError: 'NotAllowedError' });
  await a.main('Share').click();
  await a.main('Share now').waitFor();
  ok(true, 'a share the browser refuses for an old tap asks for one more');
  ok(a.errors.length === 0, a.errors.length ? `errors: ${a.errors.join(' | ')}` : 'no page errors');
  await a.ctx.close();
}

async function slow(browser, scheme) {
  console.log(`--- early taps, ${scheme}`);
  const a = await open(browser, { scheme });
  const { page, x } = a;
  await a.set({ __slow: 900 });
  await a.export();
  await a.main('Share').click();
  await x.locator('.xp-busy').waitFor();
  ok(/Preparing \d\/3/.test(await x.locator('.xp-busy').textContent()), 'tapped early: the button counts the slides');
  await shot(page, `${scheme}-preparing`);
  await x.getByText('Shared', { exact: true }).waitFor();
  ok((await a.shares()).length === 1, 'ready while the tap is fresh: Share fires by itself');

  // Longer than Chrome counts a tap for (5 s).
  await page.evaluate(() => window.__collage.store.getState().setBackground({ type: 'solid', color: '#234567' }));
  await a.close(); await a.set({ __slow: 2000 });
  await a.export(); await a.main('Share').click();
  await a.main('Share now').waitFor({ timeout: 20000 });
  ok((await a.shares()).length === 1, 'tap expired: nothing is shared yet, the button reads "Share now"');
  await shot(page, `${scheme}-share-now`);
  await a.main('Share now').click();
  await x.getByText('Shared', { exact: true }).waitFor();
  ok((await a.shares()).length === 2, '"Share now" shares');

  await page.evaluate(() => window.__collage.store.getState().setBackground({ type: 'solid', color: '#345678' }));
  await a.close(); await a.set({ __slow: 2000 });
  await a.export(); await a.main('Save').click();
  const have = a.downloads.length;
  await x.getByText('3 slides saved').waitFor({ timeout: 20000 });
  ok(a.downloads.length === have + 3, 'an early Save runs however long it takes');

  // Closing stops the drawing.
  await page.evaluate(() => window.__collage.store.getState().setBackground({ type: 'solid', color: '#456789' }));
  await a.close(); await a.set({ __slow: 600, __jpegs: 0 });
  await a.export(); await page.waitForFunction(() => window.__jpegs === 1);
  await a.close(); await page.waitForTimeout(2500);
  ok(await page.evaluate(() => window.__jpegs) === 1, 'closing mid-render stops it');

  await a.set({ __slow: 0, __breakOnce: true });
  await a.export();
  await x.getByText(/Export failed/).waitFor();
  ok(await a.main('Save').isDisabled(), 'render failure: says so, and Save waits');
  await shot(page, `${scheme}-failed`);
  await x.getByRole('button', { name: 'Try again' }).click(); await a.drawn();
  ok(await a.main('Save').isEnabled(), 'Try again draws them');
  ok(a.errors.length === 0, a.errors.length ? `errors: ${a.errors.join(' | ')}` : 'no page errors');
  await a.ctx.close();
}

async function many(browser, scheme) {
  console.log(`--- 20 slides, one slide, no sharing, ${scheme}`);
  const a = await open(browser, { scheme });
  const { page, x } = a;
  await page.evaluate(() => { const s = window.__collage.store.getState(); while (window.__collage.store.getState().doc.slideCount < 20) s.addSlide(); });
  await a.export(); await a.btn('Options').click();
  await x.getByRole('radio', { name: /1080/ }).click(); await a.btn('Options').click();
  await x.getByText(/shares 10 pictures/).waitFor();
  await a.main('Share 1–10').waitFor();
  await a.all(20);
  await shot(page, `${scheme}-20`);
  ok(await primary(a.main('Save 20')) && !(await primary(a.main('Share'))), 'more than 10: Save is the main button');
  await a.main('Share 1–10').click();
  await a.main('Share 11–20').waitFor({ timeout: 30000 });
  await a.main('Share 11–20').click();
  await x.getByText('Shared', { exact: true }).waitFor({ timeout: 30000 });
  const s = await a.shares();
  ok(s.length === 2 && s[0].length === 10 && s[1].length === 10 && s[1][0].endsWith('-11.jpg'), 'two shares of ten, in order');
  ok(await x.locator('.xp-dots i').count() === 6 && await x.locator('.xp-track img').count() <= 3, 'a short row of dots, and only nearby slides hold a picture');
  ok(a.errors.length === 0, a.errors.length ? `errors: ${a.errors.join(' | ')}` : 'no page errors');
  await a.ctx.close();

  const e = await open(browser, { scheme, photos: 0 });
  await e.export();
  await e.x.getByText(/still empty/).waitFor();
  ok(true, 'empty frames are mentioned');
  await e.ctx.close();

  const b = await open(browser, { scheme, template: 'weekend-cover-1', photos: 1, noShare: true });
  await b.export(); await b.drawn();
  ok(await b.x.locator('.xp-main').count() === 1 && await primary(b.main('Save')), 'no file sharing: no Share, Save is the main button');
  ok(await b.x.locator('.seg-3').count() === 0 && await b.x.locator('.xp-dots').count() === 0, 'one slide: no choice of slides and no dots');
  await shot(b.page, `${scheme}-one-no-share`);
  await b.main('Save').click();
  await b.x.getByText('1 slide saved').waitFor();
  ok(b.downloads.length === 1, 'one slide saves in one tap');
  await b.ctx.close();
}

/** Move an element of the open layout. */
const move = (page, id, box) => page.evaluate(([i, b]) => window.__collage.store.getState().commitBox(i, b), [id, box]);

async function edges(browser, scheme) {
  console.log(`--- edge warnings, ${scheme}`);
  const a = await open(browser, { scheme });
  const { page, x } = a;
  const bundled = await page.evaluate(async () => {
    const out = [];
    for (const d of window.__collage.bundledTemplates()) out.push([d.id, (await window.__collage.edgesOf(d)).map((i) => `${i.rule} ${i.id} ${i.seam} ${i.what}`)]);
    return out;
  });
  const warned = bundled.filter(([, w]) => w.length);
  ok(bundled.length >= 12 && warned.length === 0, `no bundled template warns (${bundled.length} checked) ${warned.length ? JSON.stringify(warned) : ''}`);

  const planted = await page.evaluate(async () => {
    const doc = window.__collage.store.getState().doc;
    const found = {};
    const plant = async (name, id, box, extra) => {
      const d = { ...doc, elements: [...doc.elements.map((e) => (e.id === id ? { ...e, box: { ...e.box, ...box } } : e)), ...(extra ? [extra] : [])] };
      found[name] = (await window.__collage.edgesOf(d)).map((i) => `${i.rule}:${i.id}:${i.what}`);
    };
    await plant('cut', 'line1', { x: 860 });
    await plant('tight', 'line1', { x: 1086 });
    await plant('near', 'photo2', { w: 1070 });
    await plant('sliver', null, {}, { kind: 'shape', id: 'bar', shape: 'rect', box: { x: 700, y: 100, w: 392, h: 100, rotation: 0 } });
    return found;
  });
  ok(planted.cut.includes('cut:line1:by'), `a caption across a seam is cut: ${planted.cut}`);
  ok(planted.tight.some((w) => w.startsWith('tight:line1')), `a caption against an edge is tight: ${planted.tight}`);
  ok(planted.near.includes('near:photo2:'), `a photo just short of an edge: ${planted.near}`);
  ok(planted.sliver.includes('sliver:bar:'), `a shape poking over a seam: ${planted.sliver}`);

  await move(page, 'line1', { x: 860 });
  await a.export(); await a.drawn();
  await x.getByText('“by” is cut in half').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.xp-crops img').length === 2);
  await shot(page, `${scheme}-warning`);
  ok(await a.main('Share').isEnabled() && await a.main('Save').isEnabled(), 'a warning never blocks Share or Save');
  const fix = await x.getByRole('button', { name: 'Fix' }).boundingBox();
  ok(fix.width >= 44 && fix.height >= 44, `Fix is at least 44 by 44 (${Math.round(fix.width)} by ${Math.round(fix.height)})`);
  await x.getByRole('button', { name: 'Fix' }).click();
  await x.waitFor({ state: 'detached' });
  ok(await page.getByRole('status').getByText('“by” is cut in half').count() === 1, 'Fix says on the canvas what is wrong');
  await page.waitForTimeout(700);
  ok(await page.evaluate(() => window.__collage.store.getState().selectedId) === 'line1', 'Fix closes and selects the item');
  await shot(page, `${scheme}-fixing`);

  await a.export();
  await x.getByRole('button', { name: 'Keep it' }).click();
  await x.getByText('“by” is cut in half').waitFor({ state: 'detached' });
  await a.close(); await page.waitForTimeout(1500);
  await page.reload(); await page.waitForSelector('canvas'); await page.waitForTimeout(500);
  await a.export(); await a.drawn(); await page.waitForTimeout(500);
  ok(await x.getByText(/cut in half/).count() === 0, '"Keep it" is saved with the project');
  await a.close();
  await move(page, 'line1', { x: 855 });
  await a.export();
  await x.getByText(/cut in half/).waitFor();
  ok(true, 'moving the item brings its warning back');
  ok(a.errors.length === 0, a.errors.length ? `errors: ${a.errors.join(' | ')}` : 'no page errors');
  await a.ctx.close();
}

/** Two taps 150 ms apart, as a quick double tap. */
const twice = async (loc) => { await loc.click(); await loc.page().waitForTimeout(150); await loc.click({ force: true }); };

async function saving(browser) {
  console.log('--- saving once, and saying only what is still true');
  const a = await open(browser, { width: 384 });
  const { page, x } = a;
  await a.export(); await a.all();
  await twice(x.locator('.xp-main').first());
  await page.waitForTimeout(2000);
  ok(a.downloads.length === 3, `a double tap on Save saves each slide once (${a.downloads.length})`);
  await a.btn('Options').click();
  await x.getByRole('button', { name: 'Save as one .zip' }).click(); await a.btn('Options').click();
  ok(await x.getByRole('button', { name: 'Save as one .zip' }).isDisabled() && await x.locator('.xp-main').first().isDisabled(), 'while a .zip is made, neither it nor Save can be tapped');
  await page.waitForTimeout(2000);
  ok(a.downloads.filter((n) => n.endsWith('.zip')).length === 1, 'one .zip');
  await a.btn('Options').click();

  // The answer to a tap is dropped once the choice or size has changed.
  await a.close(); await a.export(); await a.drawn();
  await x.locator('.xp-main').first().click(); await a.btn('Slide 1').click();
  await page.waitForTimeout(2000);
  ok(await x.getByText(/saved/).count() === 0, '"saved" does not show under a choice made since');
  await a.btn('All 3').click();
  await a.set({ __shareDelay: 700 });
  await a.main('Share').click(); await a.btn('Slide 1').click();
  await page.waitForTimeout(1200);
  ok(await x.getByText('Shared', { exact: true }).count() === 0, '"Shared" does not show under a choice made since');
  ok(a.errors.length === 0, a.errors.length ? `errors: ${a.errors.join(' | ')}` : 'no page errors');
  await a.ctx.close();

  // Twenty slides: the button counts, stays the same width and can't be tapped again.
  const b = await open(browser, { width: 384 });
  await b.page.evaluate(() => { const s = window.__collage.store.getState(); while (window.__collage.store.getState().doc.slideCount < 20) s.addSlide(); });
  await b.export(); await b.btn('Options').click(); await b.x.getByRole('radio', { name: /1080/ }).click(); await b.btn('Options').click();
  await b.all(20);
  const save = b.x.locator('.xp-main').first();
  const width = (await save.boundingBox()).width;
  await save.click(); await b.page.waitForTimeout(700);
  ok(/Saving \d+\/20/.test(await save.textContent()) && await save.isDisabled(), `while saving, the button counts and waits (${await save.textContent()})`);
  ok((await save.boundingBox()).width === width && await save.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'and keeps its width');
  await shot(b.page, 'saving-20');
  await b.close(); await b.export();
  ok(/Saving \d+\/20/.test(await b.x.locator('.xp-main').first().textContent()), 'closing lets the downloads run on, and reopening shows them');
  await b.page.waitForTimeout(6000);
  ok(b.downloads.length === 20 && new Set(b.downloads).size === 20, `all 20 arrive, once each (${b.downloads.length})`);
  ok(b.errors.length === 0, b.errors.length ? `errors: ${b.errors.join(' | ')}` : 'no page errors');
  await b.ctx.close();

  const c = await open(browser, { template: 'weekend-cover-1', photos: 1 });
  await c.export(); await c.all(1);
  await twice(c.x.locator('.xp-main').first());
  await c.page.waitForTimeout(1500);
  ok(c.downloads.length === 1, `a double tap saves one slide once (${c.downloads.length})`);

  // Finished slides go when the editor is left.
  await c.close();
  ok(await c.page.evaluate(() => window.__collage.holdsSlides()), 'finished slides are kept while editing');
  await c.page.getByRole('link', { name: 'Back to home' }).click(); await c.page.waitForTimeout(500);
  ok(!(await c.page.evaluate(() => window.__collage.holdsSlides())), 'and dropped when the editor is left');
  await c.ctx.close();
}

async function priority(browser) {
  console.log('--- what the warning row says first');
  const a = await open(browser);
  const { page, x } = a;
  await move(page, 'line1', { x: 860 });
  await page.evaluate(async () => { const { db, store } = window.__collage; await db.photos.delete(store.getState().fills.photo4.blobId); });
  await a.export(); await a.all();
  const missing = x.getByText(/Not every photo could be loaded/);
  ok(await missing.isVisible(), 'a missing photo wins over an edge warning');
  await shot(page, 'missing-photo');
  await a.btn('Options').click();
  ok(await missing.isVisible(), 'and stays with Options open');
  await a.btn('Options').click();
  await x.locator('.xp-main').first().click();
  await x.getByText(/3 slides saved/).waitFor();
  ok(await missing.isVisible(), 'and after saving, with the answer under it');
  await a.close();

  await page.evaluate(() => window.__collage.store.getState().commitFill('photo1', null));
  await a.export(); await a.all(6);
  ok(await missing.isVisible() && await x.getByText(/still empty/).isVisible(), 'an empty frame is mentioned along with it');
  await a.close();
  await page.evaluate(() => window.__collage.store.getState().commitFill('photo4', null));
  await a.export(); await a.drawn();
  await x.getByText(/still empty/).waitFor();
  ok(await x.getByText(/cut in half/).count() === 0, 'empty frames come before edge warnings');
  await a.btn('Choose…').click();
  ok(await x.getByText(/still empty/).isVisible(), 'and stay with the chooser open');
  await a.ctx.close();
}

/** Columns of a slide that a text element really paints, as [from, to] runs. */
const painted = (page, el) => page.evaluate(async (e) => {
  const doc = { schemaVersion: 1, id: 'ink', name: 'ink', tags: [], slideCount: 1, aspect: '4:5', background: { type: 'solid', color: '#ffffff' }, elements: [e] };
  await window.__collage.edgesOf(doc);
  const canvas = await window.__collage.renderRegion({ doc, fills: {}, images: new Map(), x0: 0, widthRpx: 1080, pxPerRpx: 1 });
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const runs = [];
  for (let x = 0; x < canvas.width; x++) {
    let ink = false;
    for (let y = 0; y < canvas.height && !ink; y++) ink = data[(y * canvas.width + x) * 4 + 1] < 200;
    if (!ink) continue;
    const last = runs[runs.length - 1];
    if (last && x - last[1] <= 1) last[1] = x; else runs.push([x, x]);
  }
  return { runs, words: window.__collage.textInk(e).flatMap((l) => l.words.map((w) => [w.text, e.box.x + w.minX, e.box.x + w.maxX])) };
}, el);

async function text(browser) {
  console.log('--- measured as drawn');
  const a = await open(browser, { photos: 0 });
  const { page } = a;
  const el = (t, extra) => ({ kind: 'text', id: 't', text: t, size: 80, color: '#000000', align: 'left', font: { family: 'Inter', weight: 500, style: 'normal' }, box: { x: 40, y: 400, w: 1000, h: 100, rotation: 0 }, ...extra });
  /** Words more than 4 from where they are painted, going by the gaps between painted runs. */
  const astray = async (e) => {
    const { runs, words } = await painted(page, e);
    // Letters of one word sit closer than the space between words.
    const groups = runs.reduce((g, r) => { const last = g[g.length - 1]; if (last && r[0] - last[1] < e.size * 0.22 + (e.letterSpacing ?? 0)) last[1] = r[1]; else g.push([...r]); return g; }, []);
    const bad = words.filter(([, from, to]) => !groups.some(([l, r]) => Math.abs(l - from) <= 4 && Math.abs(r - to) <= 4));
    return { bad, groups, words };
  };
  for (const [name, t, extra] of [['Hebrew', 'שלום לכולם טוב', {}], ['Arabic', 'مرحبا بكم في البيت', {}], ['spaced Hebrew', 'שלום לכולם טוב', { letterSpacing: 6 }], ['plain', 'cherries by the kilo', {}]]) {
    const r = await astray(el(t, extra));
    ok(r.bad.length === 0, `${name}: every word is where it is painted ${r.bad.length ? JSON.stringify(r) : ''}`);
  }
  // Each ends in a letter: its painted edge depends on every advance before it.
  // (An emoji's own box has empty sides, so it can't be compared with its paint.)
  for (const [name, t] of [['emoji', '👨‍👩‍👧‍👦 👍🏽 🇮🇳 👩🏾‍🚀 ll'], ['accented letters', 'e\u0301te\u0301 a\u0300 la\u0300']]) {
    const { runs, words } = await painted(page, el(t, { letterSpacing: 24 }));
    const [want, got] = [runs[runs.length - 1][1], words[words.length - 1][2]];
    ok(Math.abs(want - got) <= 4, `${name}, spaced: ends where it is painted (${Math.round(got)} for ${want})`);
  }
  // The seam through a painted word names that word; through a painted space, nothing.
  const at = async (t, seamAt) => page.evaluate(async ([e, x]) => {
    const doc = { ...window.__collage.store.getState().doc, elements: [{ ...e, box: { ...e.box, x: 1080 - x + e.box.x } }] };
    return (await window.__collage.edgesOf(doc)).filter((i) => i.rule === 'cut').map((i) => i.what);
  }, [el(t), seamAt]);
  const hebrew = await astray(el('שלום לכולם טוב'));
  const [first, second] = hebrew.groups;
  const gap = await at('שלום לכולם טוב', (first[1] + second[0]) / 2);
  ok(gap.length === 0, `Hebrew: a seam in a space cuts nothing (${gap})`);
  const inFirst = await at('שלום לכולם טוב', (first[0] + first[1]) / 2);
  ok(inFirst.join() === 'טוב', `Hebrew: the word named is the one painted there, the leftmost (${inFirst})`);
  const mixed = [];
  for (let x = 60; x < 700; x += 40) mixed.push(...await at('hello שלום 12, עולם!', x));
  ok(mixed.length === 0, `mixed directions: no word is ever said to be cut (${mixed})`);
  ok(a.errors.length === 0, a.errors.length ? `errors: ${a.errors.join(' | ')}` : 'no page errors');
  await a.ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  const only = process.argv[2];
  const parts = {
    main: async () => { await main(browser, 'light', 412); await main(browser, 'dark', 384); },
    slow: () => slow(browser, 'light'),
    many: () => many(browser, 'dark'),
    edges: async () => { await edges(browser, 'dark'); await edges(browser, 'light'); },
    saving: () => saving(browser),
    priority: () => priority(browser),
    text: () => text(browser),
  };
  for (const [name, run] of Object.entries(parts)) if (!only || only === name) await run();
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

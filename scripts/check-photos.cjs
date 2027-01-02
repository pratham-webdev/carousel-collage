// Browser check for photos in text and for filling many frames at once
// (PLAN.md §5.3, §5.4), with real touches on a Pixel 7 screen.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-photos.cjs [light|dark|template|many|swipe]
// BASE sets the app URL; SHOTS=dir saves a screenshot of each state.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
let failed = 0;
const ok = (c, m, got) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}${c || got === undefined ? '' : ` (${JSON.stringify(got)})`}`); };
const DIR = path.join(__dirname, '../templates/samples');
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.webp')).map((name) => ({ name, mimeType: 'image/webp', buffer: fs.readFileSync(path.join(DIR, name)) }));
const TEXT = { kind: 'text', id: 'w', text: 'Golden\nhour jam', box: { x: 120, y: 260, w: 840, h: 840, rotation: 0 }, size: 280, lineHeight: 1, color: '#2747ff', align: 'center', font: { family: 'DM Serif Display', weight: 400, style: 'italic' } };

async function open(browser, hash, { scheme = 'light', slow = 0 } = {}) {
  const context = await browser.newContext({ ...devices['Pixel 7'], colorScheme: scheme, serviceWorkers: 'block' });
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
  await p.goto(`${BASE}?debug#/${hash}`);
  if (hash === 'make') await p.getByRole('button', { name: /Start with/ }).tap();
  await p.waitForURL(/#\/p\//);
  await p.waitForSelector('canvas');
  const wait = (ms = 300) => p.waitForTimeout(ms);
  await wait(500);
  if (slow) await (await context.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  const t = {
    p, wait,
    tool: async (name) => { await p.getByRole('button', { name, exact: true }).tap(); await wait(450); },
    tools: () => p.locator('.dock .tool span').allInnerTexts(),
    menu: () => p.locator('.menu-tools .tool span').allInnerTexts(),
    settled: async () => { await p.waitForFunction(() => !/Adding/.test(document.querySelector('.toast')?.textContent ?? '')); await wait(700); },
    /** Tap something that asks for photos, and answer with these. */
    give: async (tap, photos) => {
      const [chooser] = await Promise.all([p.waitForEvent('filechooser'), tap()]);
      const many = chooser.isMultiple();
      await chooser.setFiles(photos);
      await wait(150);
      return many;
    },
    state: () => p.evaluate(() => {
      const s = window.__collage.store, g = s.getState();
      return { els: g.doc.elements, fills: Object.fromEntries(Object.entries(g.fills).map(([id, f]) => [id, f.blobId])), raw: g.fills, sel: g.selectedId, crop: g.cropId, editing: g.editingTextId, past: s.temporal.getState().pastStates.length };
    }),
    el: (id) => p.evaluate((id) => window.__collage.store.getState().doc.elements.find((e) => e.id === id), id),
    act: async (fn, arg) => { await p.evaluate(`(${fn})(window.__collage.store.getState(), ${JSON.stringify(arg ?? null)})`); await wait(); },
    at: (id, fx = 0.5, fy = 0.5) => p.evaluate(([id, fx, fy]) => {
      const st = window.Konva.stages.at(-1), r = st.container().getBoundingClientRect();
      const b = window.__collage.store.getState().doc.elements.find((e) => e.id === id).box;
      return [r.x + st.x() + (b.x + b.w * fx) * st.scaleX(), r.y + st.y() + (b.y + b.h * fy) * st.scaleX()];
    }, [id, fx, fy]),
    tap: async (at) => { await p.touchscreen.tap(...at); await wait(450); },
    shot: (n) => OUT && p.screenshot({ path: `${OUT}/p-${n}.png` }),
    /** How far the canvas is from the export on slide 1, and how many of its pixels are drawn on. */
    compare: () => p.evaluate(async () => {
      const c = window.__collage, { doc, fills } = c.store.getState(), st = window.Konva.stages.at(-1);
      const W = 360, H = Math.round((W * 1350) / 1080);
      const read = (draw) => { const s = new OffscreenCanvas(W, H), g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; draw(g); return g.getImageData(0, 0, W, H).data; };
      const pr = st.getLayers()[0].getCanvas().getPixelRatio(), k = st.scaleX() * pr;
      const seen = read((g) => { for (const l of st.getLayers().slice(0, 2)) { const cv = l.getNativeCanvasElement(); g.drawImage(cv, st.x() * pr, st.y() * pr, 1080 * k, 1350 * k, 0, 0, W, H); } });
      const photoIds = [...new Set(doc.elements.filter((e) => e.kind === 'photo' || fills[e.id]).map((e) => { const id = e.blobId ?? fills[e.id].blobId; return e.look ? `${e.look}:${id}` : id; }))];
      const images = await c.previewImages(photoIds);
      const out = await c.renderSlide({ doc, fills, images, slide: 0, slideWidthPx: Math.round(1080 * k) });
      const made = read((g) => g.drawImage(out, 0, 0, W, H));
      let sum = 0, drawn = 0, blue = 0;
      const paper = made.slice(0, 3);
      for (let i = 0; i < made.length; i += 4) {
        sum += Math.abs(made[i] - seen[i]) + Math.abs(made[i + 1] - seen[i + 1]) + Math.abs(made[i + 2] - seen[i + 2]);
        if (Math.abs(made[i] - paper[0]) + Math.abs(made[i + 1] - paper[1]) + Math.abs(made[i + 2] - paper[2]) > 24) drawn++;
        if (made[i] < 80 && made[i + 1] < 110 && made[i + 2] > 220) blue++;
      }
      return { off: +(sum / (made.length / 4) / 3).toFixed(2), drawn: +(drawn / (W * H)).toFixed(3), blue };
    }),
    close: () => context.close(),
  };
  return t;
}

async function inText(browser, scheme) {
  console.log(`\nA photo in text, ${scheme}`);
  const t = await open(browser, 'make', { scheme });
  const { p } = t;
  await t.act((s, el) => { s.addElements([el], false); s.select(null); }, TEXT);
  await p.evaluate(() => document.fonts.ready); await t.wait(800);
  const plain = await t.compare();
  await t.tap(await t.at('w', 0.5, 0.3));
  ok((await t.tools()).join() === 'Edit,Font,Style,Colour,More', 'a plain text offers Colour', await t.tools());
  await t.tool('More for this text');
  ok((await t.menu())[0] === 'Photo', 'Photo comes first in More', await t.menu());
  await t.shot(`more-${scheme}`);
  const before = await t.state();
  const many = await t.give(() => p.getByRole('button', { name: 'Put a photo in this text' }).tap(), files[0]);
  await t.settled();
  let s = await t.state();
  ok(!many && !!s.fills.w && s.sel === 'w' && s.past === before.past + 1, 'one photo is asked for and goes in, in one step', [many, s.fills, s.sel, s.past - before.past]);
  ok((await t.tools()).join() === 'Edit,Font,Style,Photo,More', 'Photo takes the place of Colour', await t.tools());
  await t.tool('More for this text');
  ok(!(await t.menu()).some((m) => ['Photo', 'Shadow', 'Ratio', 'Swap', 'Take out'].includes(m)), 'More has nothing of a frame', await t.menu());
  await t.tool('More for this text');
  await t.shot(`words-${scheme}`);
  await t.act((s) => s.select(null));
  const filled = await t.compare();
  ok(filled.off < 1.5, 'the canvas and the export match', filled);
  ok(Math.abs(filled.drawn - plain.drawn) < 0.03 && filled.blue < 20, 'only the letters are drawn, in no colour of their own', [plain, filled]);

  // Tapping selects; the menu.
  await t.tap(await t.at('w', 0.5, 0.3));
  ok((await t.state()).sel === 'w', 'a tap on the letters selects the text');
  await t.tool('Photo in this text');
  ok((await t.menu()).join() === 'Crop,Film,Replace,Take out', 'its menu: Crop, Film, Replace, Take out', await t.menu());
  await t.shot(`photo-${scheme}`);
  await t.tool('Film');
  ok(!(await p.getByRole('button', { name: 'Date stamp' }).count()), 'no date stamp, which the letters would cut');
  await p.locator('.look').nth(3).tap();
  await p.waitForFunction(() => !document.querySelector('.look.on.busy'));
  await t.wait(600);
  ok(!!(await t.el('w')).look && !('stamp' in (await t.el('w'))), 'a film look goes on', await t.el('w'));
  await t.shot(`film-${scheme}`);
  await t.act((s) => s.select(null));
  const looked = await t.compare();
  ok(looked.off < 1.5 && Math.abs(looked.drawn - plain.drawn) < 0.03, 'with film they match too, and only the letters are drawn', looked);

  // See-through: the letters are still cut out, and only then faded.
  await t.act((s) => s.setOpacity(['w'], 0.5));
  const faded = await t.compare();
  ok(faded.off < 1.5 && Math.abs(faded.drawn - plain.drawn) < 0.05, 'half see-through, they still match', faded);
  await t.act((s) => s.setOpacity(['w'], 1));

  // Crop.
  await t.tap(await t.at('w', 0.5, 0.3));
  await t.tool('Photo in this text'); await t.tool('Crop photo');
  ok((await t.state()).crop === 'w' && !(await p.locator('.chips:visible').count()), 'Crop opens, with no shapes to choose');
  await t.shot(`crop-${scheme}`);
  s = await t.state();
  const cdp = await p.context().newCDPSession(p);
  const [cx, cy] = await t.at('w');
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [[cx - 40, cy]]); await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[cx - 40 - i * 6, cy], [cx + 40 + i * 6, cy]]); await t.wait(16); }
  await touch('touchEnd', []); await t.wait();
  const cropped = await t.state();
  ok(cropped.raw.w.zoom > s.raw.w.zoom * 1.3 && cropped.past === s.past + 1, 'two fingers enlarge the photo, not the text', [s.raw.w, cropped.raw.w]);
  ok(JSON.stringify((await t.el('w')).box) === JSON.stringify(TEXT.box), 'the text stays as it was');
  await t.tool('Done');
  await t.act((s) => s.select(null));
  ok((await t.compare()).off < 1.5, 'cropped, they match');

  // Typing.
  const mid = await t.at('w', 0.5, 0.3);
  await p.touchscreen.tap(...mid); await t.wait(100); await p.touchscreen.tap(...mid); await t.wait(600);
  ok((await t.state()).editing === 'w', 'a double tap edits the words');
  await t.shot(`typing-${scheme}`);
  await p.locator('textarea, [contenteditable]').first().fill('Jam');
  await t.tool('Done');
  s = await t.state();
  ok(s.els[0].text === 'Jam' && !!s.fills.w, 'the photo is in the new words', s.els[0].text);
  await t.act((s) => s.select(null)); await t.wait(400);
  ok((await t.compare()).off < 1.5, 'and they match');

  // Side handle: the photo follows while the words are wrapped anew.
  await t.act((s) => s.updateElement('w', { text: 'Golden hour jam' }));
  await t.act((s) => s.select('w'));
  const handle = await p.evaluate(() => { const st = window.Konva.stages.at(-1), r = st.container().getBoundingClientRect(), a = st.findOne('.middle-right').getAbsolutePosition(); return [r.x + a.x, r.y + a.y]; });
  await touch('touchStart', [handle]);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [[handle[0] - i * 8, handle[1]]]); await t.wait(16); }
  await t.shot(`wrap-${scheme}`);
  await touch('touchEnd', []); await t.wait();
  ok((await t.el('w')).box.w < TEXT.box.w - 80, 'the side handle makes it narrower', (await t.el('w')).box);
  await t.act((s) => s.select(null));
  ok((await t.compare()).off < 1.5, 'and they match');

  // Layers, a copy, taking out.
  await t.tool('Layers');
  ok(await p.locator('.ly li canvas').count() === 1, 'Layers shows the photo');
  await t.shot(`layers-${scheme}`);
  await t.tool('Layers');
  const copy = await p.evaluate(() => window.__collage.store.getState().duplicateElement('w')); await t.wait();
  ok((await t.state()).fills[copy] === (await t.state()).fills.w, 'a copy has the photo too');
  await t.act((s) => s.select('w'));
  s = await t.state();
  await t.tool('Photo in this text'); await t.tool('Take out the photo');
  const out = await t.state();
  ok(!out.fills.w && !out.els.find((e) => e.id === 'w').look && out.past === s.past + 1, 'Take out gives back the plain text, in one step');
  ok((await t.tools()).includes('Colour'), 'with its Colour');
  await t.tool('Undo');
  ok(!!(await t.state()).fills.w && !!(await t.el('w')).look, 'Undo brings the photo and its film back');
  await t.close();
}

async function keeping(browser) {
  console.log('\nIn a template');
  const t = await open(browser, 'make');
  const { p } = t;
  await t.act((s, el) => { s.addElements([el], false); s.select('w'); }, TEXT);
  await t.tool('More for this text');
  await t.give(() => p.getByRole('button', { name: 'Put a photo in this text' }).tap(), files[1]);
  await t.settled();
  await t.act((s) => s.select(null));
  const made = await p.evaluate(async () => {
    // Saved and made again, as Save as template and the card do.
    const c = window.__collage, { doc, fills } = c.store.getState();
    const id = await c.createFromTemplate({ ...doc, kept: { w: fills.w } });
    return { id, fills: (await c.db.projects.get(id)).fills };
  });
  ok(!!made.fills.w, 'a template keeps the photo in its text', made);
  await t.close();
}

async function many(browser) {
  console.log('\nMany at once');
  const t = await open(browser, 'new/good-things-3');
  const { p } = t;
  const frames = (s) => s.els.filter((e) => e.kind === 'photoFrame');
  let s = await t.state();
  const n = frames(s).length;
  ok((await p.locator('.toast').innerText().catch(() => '')) === `You can pick all ${n} photos at once.`, 'it says so as the template opens', await p.locator('.toast').allInnerTexts());
  await t.shot('hint');
  const first = frames(s)[0].id;
  const asked = await t.give(async () => p.touchscreen.tap(...(await t.at(first))), files.slice(0, n));
  await t.settled();
  s = await t.state();
  ok(asked && Object.keys(s.fills).length === n && new Set(Object.values(s.fills)).size === n, 'from one frame, all of them are filled', s.fills);
  ok(s.past === 1 && s.sel === null, 'in one step', s.past);
  await t.close();

  // One by hand while the others are on their way, on a slow phone.
  const q = await open(browser, 'new/good-things-3', { slow: 6 });
  const order = frames(await q.state()).map((e) => e.id);
  await q.p.setInputFiles('[data-testid="photo-input"]', files.slice(0, 3));
  await q.p.waitForFunction(() => Object.keys(window.__collage.store.getState().fills).length >= 1);
  const left = await q.p.evaluate((ids) => ids.filter((id) => !window.__collage.store.getState().fills[id]), order);
  const last = left.at(-1);
  await q.act((s, id) => s.commitFill(id, { blobId: 'by-hand', zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 }), last);
  await q.settled();
  s = await q.state();
  ok(s.fills[last] === 'by-hand', 'a photo put in meanwhile stays', s.fills);
  ok(Object.keys(s.fills).length + s.els.filter((e) => e.kind === 'photo').length === 4, 'and none of the others is lost', s.fills);
  await q.close();

  // Shapes, in your own carousel.
  const f = await open(browser, 'make');
  await f.act((s) => {
    const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0 });
    s.addElements([
      { id: 'back', kind: 'shape', shape: 'rect', box: box(40, 40, 1000, 1270), fill: '#e8e2d6' },
      { id: 'a', kind: 'shape', shape: 'rect', box: box(120, 160, 360, 400), fill: '#2747ff' },
      { id: 'b', kind: 'shape', shape: 'ellipse', box: box(580, 160, 360, 400), fill: '#e0457b' },
      { id: 'c', kind: 'shape', shape: 'rect', box: box(120, 700, 360, 400), fill: '#7a8f6a' },
    ], false);
    s.select('b');
  });
  const several = await f.give(() => f.p.getByRole('button', { name: /photo/i }).first().tap(), files.slice(0, 3));
  await f.settled();
  s = await f.state();
  ok(several && ['a', 'b', 'c'].every((id) => s.fills[id]) && !s.fills.back, 'from a shape, the other shapes are filled, but not the backdrop', s.fills);
  await f.shot('shapes');
  await f.close();
}

/** Swiping past three texts with photos and film, four times slower than here. */
async function speed(browser) {
  console.log('\nSwiping');
  const t = await open(browser, 'make');
  const { p } = t;
  await t.act((s, el) => { s.addElements([0, 1, 2].map((i) => ({ ...el, id: `w${i}`, box: { ...el.box, x: 120 + i * 1080 } })), false); s.select('w0'); }, TEXT);
  await t.tool('More for this text');
  await t.give(() => p.getByRole('button', { name: 'Put a photo in this text' }).tap(), files[2]);
  await t.settled();
  await t.act((s) => { const f = s.fills.w0; s.commitFills({ w1: f, w2: f }); s.setLook(['w0', 'w1', 'w2'], 'movie'); s.select(null); });
  await t.wait(2500);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const draw = await p.evaluate(async () => {
    const st = window.Konva.stages.at(-1), layer = st.getLayers()[1], x = st.x();
    for (let i = 0; i < 4; i++) { st.x(x - i); await new Promise((r) => setTimeout(r, 60)); }
    const took = [];
    for (let i = 0; i < 12; i++) { st.x(x - 20 - i * 12); const from = performance.now(); layer.draw(); layer.getNativeCanvasElement().getContext('2d').getImageData(0, 0, 1, 1); took.push(performance.now() - from); await new Promise((r) => requestAnimationFrame(r)); }
    st.x(x);
    return took.sort((a, b) => a - b)[6];
  });
  ok(draw < 16, `a step of a swipe takes ${draw.toFixed(1)} ms`, draw);
  await t.close();
}

(async () => {
  const browser = await chromium.launch();
  const parts = { light: () => inText(browser, 'light'), dark: () => inText(browser, 'dark'), template: () => keeping(browser), many: () => many(browser), swipe: () => speed(browser) };
  for (const part of process.argv[2] ? [process.argv[2]] : Object.keys(parts)) await parts[part]();
  await browser.close();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

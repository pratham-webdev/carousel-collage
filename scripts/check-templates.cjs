// Browser check for your own touches in templates (PLAN.md §5.3): real touches on a Pixel 7
// screen. What you add moves once selected, and so do a template's own words;
// its other pieces never do. Shapes hold photos.
//   npm run build && npm run preview     (in another terminal)
//   node scripts/check-templates.cjs
// BASE sets the app URL; SHOTS=dir saves screenshots.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
let failed = 0;
const ok = (c, m, got) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}${c ? '' : ` (${JSON.stringify(got)})`}`); };
const sample = (...n) => n.map((x) => ({ name: `${x}.webp`, mimeType: 'image/webp', buffer: fs.readFileSync(path.join(__dirname, '../templates/samples', `${x}.webp`)) }));
const names = fs.readdirSync(path.join(__dirname, '../templates/samples')).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5));

/** Equal whatever order the keys are in. */
const same = (a, b) => JSON.stringify(a, Object.keys(a).sort().concat(['x', 'y', 'w', 'h', 'rotation'])) === JSON.stringify(b, Object.keys(a).sort().concat(['x', 'y', 'w', 'h', 'rotation']));

async function open(browser, hash, { colorScheme = 'light', width } = {}) {
  const device = { ...devices['Pixel 7'], ...(width && { viewport: { width, height: 839 } }) };
  const context = await browser.newContext({ ...device, colorScheme, serviceWorkers: 'block' });
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
  await p.goto(`${BASE}?debug#/${hash}`);
  if (hash === 'make') await p.getByRole('button', { name: /Start with/ }).tap();
  await p.waitForURL(/#\/p\//);
  await p.waitForSelector('canvas');
  await p.waitForTimeout(700);
  const cdp = await context.newCDPSession(p);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const t = {
    p,
    wait: (ms = 250) => p.waitForTimeout(ms),
    pickers: [],
    async drag(a, b) {
      await T('touchStart', [a]);
      for (let i = 1; i <= 10; i++) await T('touchMove', [[a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10]]);
      await T('touchEnd', []);
      await p.waitForTimeout(350);
    },
    async pinch(a, b, a1, b1) {
      await T('touchStart', [a]);
      await T('touchStart', [a, b]);
      const mix = (u, v, i) => [u[0] + ((v[0] - u[0]) * i) / 10, u[1] + ((v[1] - u[1]) * i) / 10];
      for (let i = 1; i <= 10; i++) await T('touchMove', [mix(a, a1, i), mix(b, b1, i)]);
      await T('touchEnd', []);
      await p.waitForTimeout(350);
    },
    tap: async (at) => { await p.touchscreen.tap(...at); await p.waitForTimeout(400); },
    state: () => p.evaluate(() => {
      const s = window.__collage.store, g = s.getState(), st = window.Konva.stages.at(-1);
      return { id: g.meta.id, doc: g.doc, fills: g.fills, sel: g.selectedId, crop: g.cropId, past: s.temporal.getState().pastStates.length, x: st.x(), handles: st.findOne('Transformer')?.isVisible() && st.findOne('Transformer').nodes().length > 0 };
    }),
    el: (id) => p.evaluate((id) => window.__collage.store.getState().doc.elements.find((e) => e.id === id), id),
    /** A point of an item on the screen, as fractions of its box. */
    at: (id, fx = 0.5, fy = 0.5) => p.evaluate(([id, fx, fy]) => {
      const st = window.Konva.stages.at(-1), r = st.container().getBoundingClientRect();
      const b = window.__collage.store.getState().doc.elements.find((e) => e.id === id).box;
      return [r.x + st.x() + (b.x + b.w * fx) * st.scaleX(), r.y + st.y() + (b.y + b.h * fy) * st.scaleX()];
    }, [id, fx, fy]),
    tool: async (name) => { await p.getByRole('button', { name, exact: true }).tap(); await p.waitForTimeout(400); },
    tools: () => p.locator('.dock .tool span').allInnerTexts(),
    async pick(files) {
      await p.setInputFiles('[data-testid="photo-input"]', files);
      await p.waitForTimeout(150);
      await p.waitForFunction(() => !/Adding/.test(document.querySelector('.toast')?.textContent ?? ''));
      await p.waitForTimeout(600);
    },
    shot: (n) => OUT && p.screenshot({ path: `${OUT}/${n}.png` }),
    close: () => context.close(),
  };
  p.on('filechooser', (f) => t.pickers.push(f.isMultiple()));
  return t;
}

/** A template's own words: a swipe over them scrolls until they are selected, then a drag moves them. */
async function words(browser) {
  const t = await open(browser, 'new/good-things-3');
  const { p, wait, drag, tap, state, at, el, tools } = t;
  const toast = () => p.locator('.toast').allTextContents().then((l) => l.join());
  let s = await state();
  const [title, frame] = [s.doc.elements.find((e) => e.kind === 'text'), s.doc.elements.find((e) => e.kind === 'photoFrame')];
  let a = await at(title.id, 0.2);
  await tap(a);
  s = await state();
  ok(s.sel === title.id && !s.handles && (await tools()).join() === 'Edit,Font,Style,Colour,More', "a tap selects the template's words, with the same tools as before", [s.sel, s.handles]);
  await tap(a); await drag(a, [a[0] + 1, a[1]]);
  ok(!(await el(title.id)).added && !/own copy/.test(await toast()), 'nothing changes until they move', await toast());
  await t.shot('words-1');
  await drag(a, [a[0] + 40, a[1] - 120]);
  let now = await state(), moved = await el(title.id);
  ok(moved.added && moved.box.x > title.box.x + 60 && moved.box.y < title.box.y - 200 && now.past === s.past + 1 && Math.abs(now.x - s.x) < 1 && now.handles, 'a drag moves them in one step, not the canvas, and they get handles', [moved.box, now.past - s.past, now.handles]);
  ok(await toast() === 'Now your own copy. The template stays as it was.', 'and a message says the copy is yours', await toast());
  await t.shot('words-2');
  ok(await p.getByRole('button', { name: 'Layers', exact: true }).count() === 1 && (await el(frame.id)).added === undefined, 'they are in Layers; frames stay the template\'s');
  await t.tool('Undo');
  ok(JSON.stringify((await state()).doc) === JSON.stringify(s.doc), 'Undo puts everything back');
  await wait(4200);
  await p.evaluate((id) => window.__collage.store.getState().select(id), title.id); await wait();
  a = await at(title.id, 0.2);
  await drag(a, [a[0] + 30, a[1] - 60]);
  ok((await el(title.id)).added && !(await toast()), 'the message comes once', await toast());
  // Kept over a reload, and a new carousel from the template starts as before.
  const kept = (await el(title.id)).box;
  await wait(900); await p.reload(); await p.waitForSelector('canvas'); await wait(900);
  ok(JSON.stringify((await el(title.id)).box) === JSON.stringify(kept) && (await el(title.id)).added, 'the place is kept over a reload');
  await p.goto(`${BASE}?debug#/new/good-things-3`); await p.waitForURL(/#\/p\//); await wait(900);
  ok(JSON.stringify((await state()).doc.elements.find((e) => e.id === title.id)) === JSON.stringify(title), 'the template itself is as it was');
  await t.close();
}

/** How many pixels of the first slide differ between the canvas and a fresh export render at the same scale. */
const differs = (p) => p.evaluate(async () => {
  window.__collage.store.getState().select(null);
  await new Promise((r) => setTimeout(r, 900));
  const { doc, fills } = window.__collage.store.getState(), st = window.Konva.stages.at(-1);
  const s = st.scaleX(), height = { '4:5': 1350, '3:4': 1440, '1:1': 1080, '9:16': 1920 }[doc.aspect];
  const area = { x: st.x(), y: st.y(), width: Math.floor(1080 * s), height: Math.floor(height * s), pixelRatio: 1 };
  const shown = document.createElement('canvas');
  shown.width = area.width; shown.height = area.height;
  const g = shown.getContext('2d', { willReadFrequently: true });
  for (const layer of st.getLayers().slice(0, 2)) g.drawImage(layer.toCanvas(area), 0, 0);
  const ids = doc.elements.flatMap((e) => {
    const blob = e.kind === 'photo' ? e.blobId : fills[e.id]?.blobId;
    return blob ? [e.look ? `${e.look}:${blob}` : blob] : [];
  });
  const images = await window.__collage.previewImages([...new Set(ids)]);
  const out = await window.__collage.renderRegion({ doc, fills, images, x0: 0, widthRpx: 1080, pxPerRpx: s });
  const a = g.getImageData(0, 0, area.width, area.height).data;
  const b = out.getContext('2d').getImageData(0, 0, area.width, area.height).data;
  let far = 0;
  // The outermost pixels are half on the slide on screen.
  for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
    const i = (y * area.width + x) * 4;
    if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) far++;
  }
  window.__diff = { shown: shown.toDataURL(), out: out.toDataURL() };
  return far / (area.width * area.height);
});

async function reel(browser) {
  const t = await open(browser, 'new/film-reel-3');
  const { p, wait, drag, tap, state, at, tool, tools, pick, shot } = t;
  const start = await state();
  const own = JSON.stringify(start.doc.elements);
  const frames = start.doc.elements.filter((e) => e.kind === 'photoFrame').map((e) => e.id);
  const count = frames.length;
  ok((await tools()).join() === `Photos ${count},Text,Shape,Background`, 'an untouched template offers Photos, Text, Shape, Background', await tools());
  ok(await p.getByRole('button', { name: 'Layers', exact: true }).count() === 0, 'and no Layers yet');
  await shot('t-photos');

  // Swiping over anything you haven't selected scrolls.
  const swipes = async (what, a) => {
    const before = await state();
    await drag(a, [a[0] - 140, a[1]]);
    const after = await state();
    ok(after.x < before.x - 60 && JSON.stringify(after.doc) === JSON.stringify(before.doc) && after.past === before.past, `a swipe starting on ${what} scrolls`, [before.x, after.x, after.past]);
    await drag([a[0] - 140, a[1]], [a[0] + 60, a[1]]);
    await p.evaluate(() => { const st = window.Konva.stages.at(-1); st.x(st.x() > 16 ? 16 : st.x()); });
  };
  const home = () => p.evaluate(() => window.__collage.store.getState().select(null));
  await swipes('an empty frame', await at(frames[0], 0.8));
  ok(t.pickers.length === 0, '...without opening the picker', t.pickers);
  const word = start.doc.elements.find((e) => e.text === '22');
  await swipes("the template's lettering", await at(word.id));

  // Add an arch.
  await tool('Add shape');
  await shot('t-shapes');
  ok((await p.locator('.menu-tools .tool span').allInnerTexts()).join() === 'Rectangle,Rounded,Oval,Arch,Line', 'five shapes', await p.locator('.menu-tools .tool span').allInnerTexts());
  await tool('Arch');
  let s = await state();
  const arch = s.sel;
  ok(s.doc.elements.at(-1).id === arch && s.doc.elements.at(-1).added === true && s.handles, 'a new arch is on top, marked as yours, with handles', s.doc.elements.at(-1));
  ok(await p.getByRole('button', { name: 'Layers', exact: true }).count() === 1, 'Layers appears once you add something');
  ok((await tools()).join() === 'Photo,Colour,Ratio,More', 'a shape offers Photo, Colour, Ratio, More', await tools());
  await home();
  await wait();
  await swipes('your unselected arch', await at(arch));
  // Selected, it moves, and one undo puts it back.
  const asked = t.pickers.length;
  await tap(await at(arch));
  s = await state();
  ok(s.sel === arch && s.handles && t.pickers.length === asked, 'a tap on your empty arch selects it, without opening the picker', [s.sel, t.pickers.length]);
  let a = await at(arch);
  await drag(a, [a[0] + 50, a[1] - 40]);
  let now = await state();
  ok(now.past === s.past + 1 && now.doc.elements.at(-1).box.x > s.doc.elements.at(-1).box.x + 60 && Math.abs(now.x - s.x) < 1, 'dragging it then moves it, not the canvas', [s.x, now.x, now.doc.elements.at(-1).box]);
  await tool('Undo');
  ok(JSON.stringify((await state()).doc) === JSON.stringify(s.doc), 'and Undo puts it back');

  // A photo goes in and comes out, each one step, keeping the outline, place and turn.
  await p.evaluate((id) => { const g = window.__collage.store.getState(); g.commitBox(id, { rotation: 8 }); g.select(id); }, arch);
  const shape = await t.el(arch);
  s = await state();
  await tool('Add a photo');
  ok(t.pickers.at(-1) === true, 'Photo takes several, for the empty frames after it', t.pickers);
  await pick(sample(names[0]));
  now = await state();
  let frame = await t.el(arch);
  ok(frame.kind === 'photoFrame' && !!now.fills[arch] && now.past === s.past + 1 && JSON.stringify(frame.box) === JSON.stringify(shape.box) && frame.svgPath === shape.svgPath && now.doc.elements.at(-1).id === arch && now.sel === arch,
    'the photo goes into the arch in one step, in the same place and layer', [frame, now.past, s.past]);
  ok((await tools()).join() === 'Crop,Film,Replace,Border,More', 'a filled shape offers Crop, Film, Replace, Border, More', await tools());
  await shot('t-added');
  await tool('More for this item');
  await shot('more');
  ok((await p.locator('.menu-tools .tool span').allInnerTexts()).join() === 'Shadow,Ratio,Swap,Take out,Align,Copy style,Lock,Forward,Back,Select more,Duplicate,Delete', 'More of a filled shape', await p.locator('.menu-tools .tool span').allInnerTexts());
  await tool('Take out the photo');
  ok(same(await t.el(arch), shape) && !(await state()).fills[arch] && (await state()).past === s.past + 2, 'Take out gives the shape back as it was, in one step', await t.el(arch));
  await tool('Undo');
  ok((await t.el(arch)).kind === 'photoFrame', 'Undo brings the photo back');

  // Resize, turn and pinch: the arch is drawn again for its new size.
  await p.evaluate((id) => window.__collage.store.getState().select(id), arch);
  await wait();
  const mid = await at(arch);
  s = await state();
  await t.pinch([mid[0] - 30, mid[1]], [mid[0] + 30, mid[1]], [mid[0] - 45, mid[1]], [mid[0] + 45, mid[1]]);
  frame = await t.el(arch);
  ok(frame.box.w > shape.box.w * 1.3 && frame.svgPath !== shape.svgPath && frame.svgPath.includes(`V${frame.box.h}Z`) && (await state()).past === s.past + 1, 'two fingers resize it, and its outline follows', [frame.box, frame.svgPath]);
  await tool('Undo');

  // Crop and double-tap work on it like on a photo.
  await tool('Crop photo');
  ok((await state()).crop === arch && (await p.getByRole('radiogroup', { name: 'Crop shape' }).count()) === 1, 'Crop pans inside it');
  s = await state();
  const c = await at(arch);
  await drag(c, [c[0], c[1] + 40]);
  now = await state();
  ok(JSON.stringify((await t.el(arch)).box) === JSON.stringify(shape.box) && Math.abs(now.x - s.x) < 1, 'while cropping, a drag moves the photo, not the arch', [now.fills[arch], s.fills[arch]]);
  await p.locator('.tray-done').tap();
  await wait();

  // Film, date stamp, border and shadow: the canvas and the export agree.
  await p.evaluate((id) => {
    const g = window.__collage.store.getState();
    g.setLook([id], 'flash'); g.setStamp(id, true);
    g.updateElement(id, { border: { width: 24, color: '#ffffff' }, shadow: { blur: 28, offsetY: 12, color: 'rgba(0,0,0,0.35)' } });
    g.select(null);
  }, arch);

  // The date stamp is drawn inside the border, not under it.
  const clear = await p.evaluate(async (id) => {
    const { doc, fills } = window.__collage.store.getState();
    const el = { ...doc.elements.find((e) => e.id === id), look: undefined, shadow: undefined, box: { x: 100, y: 100, w: 800, h: 900, rotation: 0 } };
    el.svgPath = 'M0 900V400A400 400 0 0 1 800 400V900Z';
    const images = await window.__collage.previewImages([fills[id].blobId]);
    const draw = async (stamp) => (await window.__collage.renderRegion({ doc: { ...doc, elements: [{ ...el, stamp }] }, fills: { [id]: fills[id] }, images, x0: 0, widthRpx: 1080, pxPerRpx: 0.5 }))
      .getContext('2d').getImageData(0, 0, 540, 600).data;
    const [a, b] = [await draw(undefined), await draw(true)];
    let n = 0, right = 0, bottom = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) < 40) continue;
      n++; right = Math.max(right, ((i / 4) % 540) * 2); bottom = Math.max(bottom, Math.floor(i / 4 / 540) * 2);
    }
    return { n, right: 900 - right, bottom: 1000 - bottom };
  }, arch);
  ok(clear.n > 20 && clear.bottom >= 26, 'the date stamp keeps clear of the border', clear);

  // Two fingers away from the selected arch zoom the canvas and leave it alone.
  await p.evaluate((id) => window.__collage.store.getState().select(id), arch);
  await wait();
  const scaleNow = () => p.evaluate(() => window.Konva.stages.at(-1).scaleX());
  const [size, fitted, top] = [(await t.el(arch)).box, await scaleNow(), (await at(arch, 0.5, 0))[1]];
  await t.pinch([120, top - 50], [260, top - 50], [60, top - 50], [330, top - 50]);
  ok((await scaleNow()) > fitted * 1.3 && JSON.stringify((await t.el(arch)).box) === JSON.stringify(size) && (await state()).sel === arch,
    'a pinch away from your selected arch zooms the canvas, not the arch', [fitted, await scaleNow(), (await t.el(arch)).box]);
  await p.getByRole('button', { name: /Fit the slide/ }).tap();
  await wait(600);
  await p.evaluate(() => window.Konva.stages.at(-1).x(16));
  await home();
  await wait();

  // Photos fills the empty frames in reading order, then puts the extras on top, in one step.
  s = await state();
  await tool('Add photos');
  ok(t.pickers.at(-1) === true, 'Photos takes several', t.pickers);
  await pick(sample(...names.slice(1, count + 2)));
  now = await state();
  const extras = now.doc.elements.filter((e) => e.kind === 'photo');
  ok(frames.every((id) => now.fills[id]) && extras.length === 1 && extras[0].added && now.doc.elements.at(-1) === now.doc.elements.find((e) => e.id === extras[0].id) && now.past === s.past + 1,
    `${count} frames are filled and the extra goes on top, in one step`, [Object.keys(now.fills), extras, now.past - s.past]);
  ok((await tools()).join() === 'Photos,Text,Shape,Background', 'no count once every frame is full', await tools());
  // More extras step along the slide in view, small enough to leave the template showing.
  const H = 1350;
  const slideOf = (b) => Math.floor((b.x + b.w / 2) / 1080);
  const within = (b) => b.w <= 454.5 && b.h <= H * 0.42 + 0.5 && b.y >= 0 && b.y + b.h <= H && b.x >= slideOf(b) * 1080 && b.x + b.w <= (slideOf(b) + 1) * 1080;
  await tool('Add photos');
  await pick(sample(...names.slice(0, 3)));
  const added = (await state()).doc.elements.filter((e) => e.kind === 'photo').map((e) => e.box);
  ok(added.length === 4 && added.every(within) && new Set(added.map(slideOf)).size === 1 && added[1].x + added[1].w / 2 - (added[0].x + added[0].w / 2) === 56,
    'extras are small, whole on the slide in view and stepped', added);
  await tool('Undo');

  // A template's own frame stays put: its photo moves inside it, and the tools are as before.
  await home();
  await wait();
  await tap(await at(frames[0], 0.3, 0.2));
  ok((await tools()).join() === 'Crop,Film,Replace,Swap,Remove', "a template's frame offers Crop, Film, Replace, Swap, Remove", await tools());
  await shot('t-original');
  s = await state();
  const f = await at(frames[0], 0.3, 0.2);
  await drag(f, [f[0], f[1] + 40]);
  now = await state();
  ok(!now.handles && JSON.stringify(now.doc.elements.find((e) => e.id === frames[0]).box) === JSON.stringify(s.doc.elements.find((e) => e.id === frames[0]).box), "and a drag moves only the photo inside", now.fills[frames[0]]);
  ok(JSON.stringify(now.doc.elements.filter((e) => !e.added)) === own, "the template's own pieces are untouched", null);

  // Layers: additions and frames; only additions move, and they can go under the lettering.
  await home();
  await tool('Add text');
  await p.keyboard.type('the long way home');
  await p.locator('.tray-done').tap();
  await home();
  await p.evaluate(() => window.Konva.stages.at(-1).x(16));
  await p.getByRole('button', { name: 'Layers', exact: true }).tap();
  await wait(500);
  await p.evaluate(() => window.__collage.store.getState().setLayersSlide(0));
  await wait();
  const rows = await p.evaluate(() => [...document.querySelectorAll('.ly li')].map((li) => {
    const e = window.__collage.store.getState().doc.elements.find((x) => x.id === li.dataset.id);
    return { id: e.id, ok: !!e.added || e.kind === 'photoFrame', grip: !!li.querySelector('.ly-grip'), added: !!e.added };
  }));
  ok(rows.length >= 3 && rows.every((r) => r.ok && r.grip === r.added), 'Layers lists additions and frames; only additions have a grip', rows);
  await shot('ly');
  // The arch goes all the way back among the listed, then to the front again.
  const grip = p.locator(`.ly li[data-id="${arch}"] .ly-grip`);
  await grip.focus();
  const { past } = await state();
  for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowDown'); await wait(); }
  const under = (await state()).doc.elements.map((e) => e.id);
  const moves = (await state()).past - past;
  ok(under.indexOf(arch) < under.indexOf(frames[0]) && under.indexOf(arch) > 0, 'an addition can go between the pieces of the template', [under.indexOf(arch), under.indexOf(frames[0])]);
  let far = await differs(p);
  ok(far < 0.004, 'export equals the canvas with it underneath', far);
  await p.evaluate((id) => window.__collage.store.getState().select(id), arch);
  await wait();
  s = await state();
  const hidden = await at(arch);
  const asks = t.pickers.length;
  await drag(hidden, [hidden[0] - 60, hidden[1]]);
  now = await state();
  ok((await t.el(arch)).box.x < s.doc.elements.find((e) => e.id === arch).box.x - 60 && Math.abs(now.x - s.x) < 1 && now.sel === arch && now.past === s.past + 1 && t.pickers.length === asks,
    'selected, it can be dragged from behind a frame', [s.x, now.x, now.past - s.past, now.sel]);
  await tool('Undo');
  for (let i = 0; i < moves; i++) await tool('Undo');
  await p.evaluate(() => window.__collage.store.getState().setLayersSlide(null));
  await wait();
  far = await differs(p);
  if (OUT) for (const [n, url] of Object.entries(await p.evaluate(() => window.__diff))) fs.writeFileSync(`${OUT}/export-${n}.png`, Buffer.from(url.split(',')[1], 'base64'));
  ok(far < 0.004, 'export equals the canvas: shapes, border, shadow, film look and date', far);

  // Duplicate keeps the mark; a removed slide and a reload keep everything.
  await p.evaluate((id) => window.__collage.store.getState().select(id), arch);
  await tool('More for this item');
  await tool('Duplicate');
  now = await state();
  ok(now.doc.elements.at(-1).added === true && now.sel !== arch && !!now.fills[now.sel], 'a copy is yours too, with the same photo', now.doc.elements.at(-1));
  await p.evaluate(() => { const g = window.__collage.store.getState(); g.addSlide(); g.removeLastSlide(); });
  await wait(1500);
  s = await state();
  await p.reload();
  await p.waitForSelector('canvas');
  await wait(900);
  now = await state();
  ok(JSON.stringify(now.doc) === JSON.stringify(s.doc) && JSON.stringify(now.fills) === JSON.stringify(s.fills), 'a reload keeps it all', null);

  // Saved as a template, what you added is part of it and stays put; a shape you never filled stays a shape.
  await tool('Add shape');
  await tool('Oval');
  await p.evaluate(() => window.__collage.store.getState().select(null));
  await wait(1200);
  s = await state();
  const bare = s.doc.elements.at(-1).id;
  const yours = s.doc.elements.filter((e) => e.added).map((e) => e.id);
  await tool('Settings');
  await p.getByRole('button', { name: 'Save as template' }).tap();
  await p.getByLabel('Template name').fill('My reel');
  await p.getByRole('button', { name: 'Save template' }).tap();
  await p.waitForSelector('.toast');
  await p.goto(`${BASE}?debug#/templates`);
  await p.locator('.template-card').filter({ hasText: 'My reel' }).locator('a').first().tap();
  await p.waitForURL(/#\/p\//);
  await p.waitForSelector('canvas');
  await wait(900);
  now = await state();
  ok(yours.length === 5 && now.doc.elements.length === s.doc.elements.length && !now.doc.elements.some((e) => e.added) && !Object.keys(now.fills).length,
    'the saved template has every piece as its own, and no photo', now.doc.elements.filter((e) => e.added));
  await p.evaluate(([ids, keep]) => { const g = window.__collage.store.getState(); g.select(null); for (const other of ids) if (!keep.includes(other)) g.removeElement(other); }, [yours, [arch, bare]]);
  await wait();
  const asksBare = t.pickers.length;
  await tap(await at(bare));
  ok((await t.el(bare)).kind === 'shape' && t.pickers.length === asksBare, 'a shape you added without a photo is saved as the shape', [(await t.el(bare)).kind, t.pickers.length - asksBare]);
  await p.evaluate((id) => { const g = window.__collage.store.getState(); g.removeElement(id); g.select(null); }, bare);
  await wait();
  const shape0 = await t.el(arch);
  const before = t.pickers.length;
  await tap(await at(arch, 0.5, 0.3));
  ok(shape0.kind === 'photoFrame' && t.pickers.length === before + 1, 'your emptied arch is a frame that fills on a tap', [shape0.kind, t.pickers.length - before]);
  await pick(sample(names[0]));
  now = await state();
  ok(now.fills[arch] && !now.handles, "filled, it is one of the template's own", now.sel);
  await p.evaluate((id) => window.__collage.store.getState().select(id), arch);
  await wait();
  const a2 = await at(arch);
  await drag(a2, [a2[0], a2[1] + 40]);
  ok(JSON.stringify((await t.el(arch)).box) === JSON.stringify(shape0.box), 'and a drag leaves the frame where it is', (await t.el(arch)).box);
  await t.close();
}

async function own(browser) {
  const t = await open(browser, 'make');
  const { p, wait, drag, tap, state, at, tool, tools, pick } = t;
  await tool('Add shape');
  await tool('Rounded');
  let s = await state();
  const id = s.sel;
  ok((await t.el(id)).added === undefined && s.handles, 'your own carousel marks nothing, and everything moves');
  await tool('Add a photo');
  await pick(sample(names[0]));
  ok((await t.el(id)).kind === 'photoFrame' && (await t.el(id)).cornerRadius === 48, 'shapes hold photos here too', await t.el(id));
  await p.evaluate((id) => window.__collage.store.getState().commitBox(id, { w: 700, h: 500 }), id);
  ok((await t.el(id)).cornerRadius === 48, 'rounded corners stay as round when resized', await t.el(id));
  // An unselected one still moves with a finger, as before.
  await p.evaluate(() => window.__collage.store.getState().select(null));
  await wait();
  let a = await at(id);
  s = await state();
  await drag(a, [a[0] + 40, a[1]]);
  ok((await t.el(id)).box.x > s.doc.elements[0].box.x, 'a drag moves it without selecting first', await t.el(id));
  // Let go off the canvas, it comes back far enough to be picked up again.
  const shown = () => p.evaluate((id) => window.Konva.stages.at(-1).findOne(`#${id}`).y(), id);
  for (let i = 0; i < 2; i++) {
    a = await at(id);
    await drag(a, [a[0], 20]);
    const b = (await t.el(id)).box;
    ok(b.y + b.h / 2 === 0 && (await shown()) === 0, `dragged off the top${i ? ' again' : ''}, its middle stays on the canvas`, [b, await shown()]);
  }
  // An empty frame fills on a tap, although it can move.
  await p.evaluate(() => {
    const g = window.__collage.store.getState();
    g.removeElement(g.doc.elements[0].id);
    g.addElements([{ kind: 'photoFrame', id: 'gap', shape: 'rect', box: { x: 240, y: 400, w: 600, h: 500, rotation: 0 } }], false);
  });
  await wait();
  const before = t.pickers.length;
  await tap(await at('gap'));
  ok(t.pickers.length === before + 1, 'an empty frame opens the picker on a tap', [t.pickers.length, before]);
  await pick(sample(names[1]));
  s = await state();
  ok(!!s.fills.gap && s.sel === 'gap' && s.handles && (await tools()).join() === 'Crop,Film,Replace,Border,More', 'filled, it is selected with handles', [s.sel, await tools()]);
  await t.close();
}

/** Narrow screens, dark, and large text: nothing runs off the tray. */
async function narrow(browser) {
  const t = await open(browser, 'new/film-reel-3', { colorScheme: 'dark', width: 384 });
  const { p, wait, tool, shot, pick } = t;
  const fits = () => p.evaluate(() => [...document.querySelectorAll('.dock .tool span, .menu-tools .tool span')].every((e) => e.scrollWidth <= e.clientWidth) && document.documentElement.scrollWidth <= innerWidth);
  await p.addStyleTag({ content: 'html { font-size: 130%; }' });
  await wait();
  await shot('dark-384-large');
  ok(await fits(), 'the tools fit at 384px with large text');
  await tool('Add shape');
  await shot('dark-384-shapes');
  ok(await fits(), 'the shapes fit too', await p.locator('.menu-tools .tool span').evaluateAll((els) => els.map((e) => [e.scrollWidth, e.clientWidth])));
  await tool('Arch');
  await tool('Add a photo');
  await pick(sample(names[0]));
  await tool('More for this item');
  await shot('dark-384-more');
  ok(await fits(), 'and the long More menu');
  await t.close();
}

(async () => {
  const browser = await chromium.launch();
  for (const f of [reel, words, own, narrow]) await f(browser).catch((e) => { ok(false, `${f.name} stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`); });
  await browser.close();
  console.log(failed ? `\n${failed} failed` : '\nAll passed');
  process.exit(failed ? 1 : 0);
})();

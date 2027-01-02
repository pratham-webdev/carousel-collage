// Browser check for groups, equal gaps, copy style and opacity (PLAN.md §5.7),
// with real touches on a Pixel 7 screen.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-groups.cjs
// BASE sets the app URL; SHOTS=dir saves a screenshot of each state.
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
let failed = 0;
const ok = (c, m, x) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}${c || x === undefined ? '' : ' ' + JSON.stringify(x)}`); };
const near = (a, b, by = 1.5) => Math.abs(a - b) <= by;
const HOLD = 520;

async function open(browser, path, { scheme = 'light', init } = {}) {
  const page = await (await browser.newContext({ ...devices['Pixel 7'], colorScheme: scheme, serviceWorkers: 'block' })).newPage();
  if (init) await page.addInitScript(init);
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && ok(false, `console: ${m.text()}`));
  await page.goto(`${BASE}?debug#/${path}`);
  if (path === 'make') await page.getByRole('button', { name: /Start with/ }).tap();
  await page.waitForURL(/#\/p\//);
  await page.waitForSelector('canvas');
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y, id: 0 }] });
  const wait = (ms) => page.waitForTimeout(ms);
  /** One finger from a to b. `before` runs while it is still down. */
  const swipe = async (a, b, { steps = 12, hold = 0, end = 'touchEnd', before } = {}) => {
    await touch('touchStart', ...a);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps); await wait(16); }
    await wait(hold);
    if (before) await before();
    await touch(end);
    await wait(300);
  };
  const state = () => page.evaluate(() => {
    const s = window.__collage.store, g = s.getState();
    return { ids: g.doc.elements.map((e) => e.id), selected: g.selectedId, picked: g.picked, group: g.groupId, els: Object.fromEntries(g.doc.elements.map((e) => [e.id, e])), boxes: Object.fromEntries(g.doc.elements.map((e) => [e.id, e.box])), zoom: g.viewZoom, past: s.temporal.getState().pastStates.length };
  });
  const rows = () => page.locator('.ly li').evaluateAll((els) => els.map((e) => e.dataset.id));
  const middle = async (locator) => { const b = await locator.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const row = (id) => page.locator(`.ly li[data-id="${id}"]`);
  const grip = (id) => row(id).locator('.ly-grip');
  const layers = () => page.getByRole('button', { name: 'Layers', exact: true });
  const panel = () => page.locator('.ly-panel');
  const shot = (n) => (OUT ? page.screenshot({ path: `${OUT}/${n}.png` }) : Promise.resolve());
  return { cdp, page, wait, touch, swipe, state, rows, row, grip, middle, layers, panel, shot };
}

/** Slide 1, back to front: three blocks in a row, a text, a dot over the second block. */
const items = (page) => page.evaluate(() => {
  const s = window.__collage.store.getState();
  const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0 });
  s.addElements([
    { id: 'a', kind: 'shape', shape: 'rect', box: box(100, 300, 200, 240), fill: '#2747ff' },
    { id: 'b', kind: 'shape', shape: 'rect', box: box(370, 300, 200, 240), fill: '#e0457b', stroke: { width: 24, color: '#ffffff' }, shadow: { blur: 28, offsetY: 12, color: 'rgba(0,0,0,0.35)' } },
    { id: 'c', kind: 'shape', shape: 'rect', box: box(700, 300, 200, 240), fill: '#7a8f6a' },
    { id: 'words', kind: 'text', text: 'Golden hour', box: box(140, 900, 700, 110), size: 90, color: '#1d1b3b', align: 'left', font: { family: 'Instrument Serif', weight: 400, style: 'normal' } },
    { id: 'dot', kind: 'shape', shape: 'ellipse', box: box(440, 480, 120, 120), fill: '#ffb000' },
  ], false);
  window.__collage.store.temporal.getState().clear();
});
const at = (page, x, y) => page.evaluate(([x, y]) => {
  const s = window.Konva.stages.at(-1), r = s.container().getBoundingClientRect();
  return [r.left + s.x() + x * s.scaleX(), r.top + s.y() + y * s.scaleX()];
}, [x, y]);
const gaps = (page) => page.evaluate(() => window.Konva.stages.at(-1).find('Text').filter((t) => t.fontSize() === 11).map((t) => t.text()));
const handles = (page) => page.evaluate(() => window.Konva.stages.at(-1).find('.bottom-right').filter((x) => x.isVisible()).length);

async function phone(browser, scheme) {
  const t = await open(browser, 'make', { scheme });
  const { cdp, page, wait, touch, swipe, state, row, rows, grip, middle, layers, panel, shot } = t;
  const name = (n) => `grp-${n}-${scheme}`;
  const tap = async (p) => { await touch('touchStart', ...p); await wait(40); await touch('touchEnd'); await wait(450); };
  const twice = async (p) => { for (let i = 0; i < 2; i++) { await touch('touchStart', ...p); await wait(30); await touch('touchEnd'); await wait(70); } await wait(450); };
  const tool = async (label) => { await page.getByRole('button', { name: label, exact: true }).tap(); await wait(450); };
  const tools = async () => (await page.locator('.dock .tool span').allInnerTexts()).join();
  await items(page); await wait(400);

  // ----- equal gaps -----
  const from = await at(page, 800, 400), to = await at(page, 744, 412);
  let seen;
  await swipe(from, to, { steps: 20, hold: 60, before: async () => { seen = await gaps(page); await shot(name('gaps')); } });
  let s = await state();
  ok(s.boxes.c.x === 640 && seen.join() === '70,70', 'the third stops where its gap equals the first, and both gaps show their size', [s.boxes.c, seen]);
  ok((await gaps(page)).length === 0 && s.past === 1, 'the marks go as it is let go');
  await tap(await at(page, 950, 1200));

  // ----- groups -----
  await tap(await at(page, 200, 360));
  await tool('More for this item'); await tool('Select more');
  await tap(await at(page, 470, 360)); await tap(await at(page, 740, 360));
  ok(await tools() === 'Align,Group,Duplicate,Delete,More', 'the bar for several has Group', await tools());
  await shot(name('several'));
  const past = (await state()).past;
  await tool('Group');
  s = await state();
  const g = s.group;
  ok(g && s.past === past + 1 && ['a', 'b', 'c'].every((i) => s.els[i].group === g), 'Group makes them one, as one undo step', [g, s.past]);
  ok(await tools() === 'Align,Ungroup,Duplicate,Delete,More' && await handles(page) === 1 && await page.locator('.tray-count').count() === 0, 'then the bar has Ungroup, and the box its handles', await tools());
  await shot(name('group'));
  await tap(await at(page, 300, 950));
  s = await state();
  ok(s.selected === 'words' && !s.picked.length, 'a tap on something else selects that', [s.selected, s.picked]);
  await tap(await at(page, 740, 360));
  ok((await state()).group === g, 'a tap on any of it selects the group');
  const was = (await state()).boxes;
  await swipe(await at(page, 200, 360), await at(page, 243, 620));
  s = await state();
  const d = [s.boxes.a.x - was.a.x, s.boxes.a.y - was.a.y];
  ok(d[1] > 200 && ['b', 'c'].every((i) => near(s.boxes[i].x - was[i].x, d[0]) && near(s.boxes[i].y - was[i].y, d[1])) && near(s.boxes.dot.y, was.dot.y) && s.group === g, 'a drag moves all of it and nothing else', d);
  await tool('Undo');
  // Unselected, it moves whole from the first touch.
  await tap(await at(page, 950, 1200));
  await swipe(await at(page, 200, 360), await at(page, 243, 620));
  s = await state();
  ok(s.boxes.c.y > was.c.y + 200 && s.boxes.b.y > was.b.y + 200 && s.group === g, 'also when it was not selected before', s.boxes.c);
  await tool('Undo');
  // A second finger makes it a pinch: all of it goes back.
  await tap(await at(page, 950, 1200));
  const one = await at(page, 200, 360);
  const fingers = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await fingers('touchStart', [one]);
  for (let i = 1; i <= 4; i++) await fingers('touchMove', [[one[0] + i * 8, one[1] + i * 8]]);
  const held = [one[0] + 32, one[1] + 32];
  await fingers('touchStart', [held, [held[0] + 90, held[1] + 200]]);
  await fingers('touchMove', [held, [held[0] + 92, held[1] + 204]]);
  await fingers('touchEnd', []); await wait(500);
  const places = await page.evaluate(() => window.__collage.store.getState().doc.elements.map((e) => { const n = window.Konva.stages.at(-1).findOne('#' + e.id); return [e.id, Math.round(n.x() - e.box.x - e.box.w / 2), Math.round(n.y() - e.box.y - e.box.h / 2)]; }));
  ok(places.every(([, x, y]) => !x && !y) && JSON.stringify((await state()).boxes) === JSON.stringify(was), 'a drag that turns into a pinch puts all of it back', places);
  if (await page.getByRole('button', { name: /^Fit the slide/ }).count()) { await page.getByRole('button', { name: /^Fit the slide/ }).tap(); await wait(500); }

  await tap(await at(page, 950, 1200));
  await twice(await at(page, 200, 360));
  s = await state();
  ok(s.selected === 'a' && !s.group && !s.picked.length, 'a double tap goes to one item of it', [s.selected, s.group]);
  await swipe(await at(page, 200, 360), await at(page, 200, 460));
  s = await state();
  ok(s.boxes.a.y > was.a.y + 50 && s.boxes.b.y === was.b.y && s.els.a.group === g, 'which then moves by itself, and stays in the group');
  await tool('Undo');
  await tap(await at(page, 950, 1200));
  await tap(await at(page, 740, 360));

  // Resize from a corner.
  const corner = await page.evaluate(() => { const r = window.Konva.stages.at(-1), c = r.container().getBoundingClientRect(); const n = r.find('.bottom-right').filter((x) => x.isVisible()).at(-1).getAbsolutePosition(); return [c.left + n.x, c.top + n.y]; });
  await swipe(corner, [corner[0] - 60, corner[1] - 24]);
  s = await state();
  const k = s.boxes.a.w / was.a.w;
  ok(k < 0.95 && ['a', 'b', 'c'].every((i) => near(s.boxes[i].w / was[i].w, k, 0.01)), 'a corner resizes the whole group', k);
  await tool('Undo');

  // ----- in Layers -----
  await layers().tap(); await panel().waitFor(); await wait(400);
  ok((await rows()).join() === `dot,words,group-${g}`, 'Layers has one row for the group', await rows());
  ok(await handles(page) === 1 && await row(`group-${g}`).getAttribute('aria-current') === 'true', 'which is marked as selected');
  const opener = row(`group-${g}`).locator('.ly-open');
  await opener.tap(); await wait(300);
  ok((await rows()).join() === `dot,words,group-${g},c,b,a` && await opener.getAttribute('aria-expanded') === 'true', 'and it opens to show its items', await rows());
  const small = await page.locator('.ly-open, .ly-grip').evaluateAll((els) => els.map((e) => { const q = e.getBoundingClientRect(); return Math.min(q.width, q.height); }));
  ok(Math.min(...small) >= 44, 'its buttons are at least 44px', small);
  await shot(name('layers'));
  // The group whole, to the front.
  const list = async () => { const g = await state(); return g.ids.map((i) => (g.els[i].group ? i + '*' : i)).join(); };
  let top = await middle(grip('dot'));
  await swipe(await middle(grip(`group-${g}`)), [top[0], top[1] - 20], { hold: 60, before: () => shot(name('lifted')) });
  ok(await list() === 'words,dot,a*,b*,c*', 'dragging its row moves the block', await list());
  ok((await rows()).join() === `group-${g},c,b,a,dot,words`, 'and it is still open', await rows());
  // One in, between two of it.
  const sight = (id) => row(id).evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
  await sight('dot'); await wait(100);
  const into = await middle(grip('b'));
  await swipe(await middle(grip('dot')), [into[0], into[1] - 10], { hold: 60, before: () => shot(name('into')) });
  ok(await list() === 'words,a*,b*,dot*,c*', 'a row dropped between its items joins it', await list());
  // And out again at the end.
  await sight('words'); await wait(100);
  const end = await middle(grip('words'));
  await swipe(await middle(grip('dot')), [end[0], end[1] + 20], { hold: 60 });
  ok(await list() === 'dot,words,a*,b*,c*', 'and dragged out it leaves', await list());
  await row('b').locator('.ly-row').tap(); await wait(400);
  ok((await state()).selected === 'b', 'a tap on an item selects it alone');
  await opener.tap(); await wait(400);
  s = await state();
  ok(s.group === g && (await rows()).length === 3, 'closing the group then selects the group', [s.group, await rows()]);
  // Ticks.
  const r = await middle(row('words').locator('.ly-row'));
  await tool('Done');
  await touch('touchStart', ...r); await wait(HOLD); await touch('touchEnd'); await wait(400);
  await row(`group-${g}`).locator('.ly-tick').tap(); await wait(300);
  ok((await state()).picked.slice().sort().join() === 'a,b,c,words', 'its tick takes all of it', (await state()).picked);
  await opener.tap(); await wait(300);
  await shot(name('ticks'));
  await tool('Done');
  await layers().tap(); await wait(400);

  // ----- More for a group: opacity, lock, duplicate, ungroup -----
  await tap(await at(page, 200, 360));
  await tool('More for this group');
  await shot(name('group-more'));
  await page.getByLabel('Opacity value').tap(); await wait(150); await page.keyboard.type('60'); await page.keyboard.press('Enter'); await wait(300);
  s = await state();
  ok(['a', 'b', 'c'].every((i) => s.els[i].opacity === 0.6) && s.els.words.opacity === undefined, 'Opacity is for all of it', s.els.a.opacity);
  await tool('Undo');
  await tool('Lock');
  s = await state();
  ok(['a', 'b', 'c'].every((i) => s.els[i].locked) && !s.picked.length && !s.group, 'Lock locks all of it');
  await tool('Undo');
  await wait(600);
  await tap(await at(page, 200, 360));
  await tool('Duplicate');
  s = await state();
  ok(s.ids.length === 8 && s.group && s.group !== g && s.picked.every((i) => s.els[i].group === s.group), 'its copy is a group of its own', s.group);
  await tool('Delete');
  await wait(600);
  await tap(await at(page, 200, 360));
  await tool('Ungroup');
  s = await state();
  ok(!s.group && s.picked.length === 3 && !s.els.a.group && await tools() === 'Align,Group,Duplicate,Delete,More', 'Ungroup lets them go, still picked', await tools());
  await tool('Undo');
  ok(await tools() === 'Align,Ungroup,Duplicate,Delete,More', 'and undone, the bar has Ungroup again', await tools());
  await tool('Ungroup');
  await tool('Done');

  // ----- opacity of one, by its slider -----
  await wait(600);
  await tap(await at(page, 430, 360));
  await tool('More for this item');
  ok((await page.locator('.menu-tools .tool span').allInnerTexts()).join() === 'White,Shadow,Align,Copy style,Lock,Forward,Back,Select more,Duplicate,Delete', 'More of a shape', await page.locator('.menu-tools .tool span').allInnerTexts());
  const sl = await page.locator('#slider-Opacity').boundingBox(), y = sl.y + sl.height / 2, p0 = (await state()).past;
  await swipe([sl.x + sl.width - 15, y], [sl.x + sl.width * 0.5, y]);
  s = await state();
  ok(s.els.b.opacity > 0.4 && s.els.b.opacity < 0.65 && s.past === p0 + 1, 'one drag of the slider is one undo step', [s.els.b.opacity, s.past - p0]);
  await shot(name('more'));
  const look = await page.evaluate(async () => {
    const c = window.__collage, { doc, fills } = c.store.getState();
    const out = await c.renderSlide({ doc, fills, images: new Map(), slide: 0, slideWidthPx: 1080 });
    const px = (src, x, y) => { const k = document.createElement('canvas'); k.width = k.height = 1; const g = k.getContext('2d'); g.drawImage(src, x, y, 1, 1, 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const st = window.Konva.stages.at(-1), [back, layer] = st.getLayers(), k = back.getCanvas().getPixelRatio() * st.scaleX(), o = back.getCanvas().getPixelRatio();
    const flat = document.createElement('canvas'), L = layer.getCanvas()._canvas; flat.width = L.width; flat.height = L.height;
    const g = flat.getContext('2d'); g.drawImage(back.getCanvas()._canvas, 0, 0); g.drawImage(L, 0, 0);
    const spots = [[470, 400], [382, 400]];
    return spots.map(([x, y]) => [px(out, x, y), px(flat, Math.round(st.x() * o + x * k), Math.round(st.y() * o + y * k))]);
  });
  const o = s.els.b.opacity, bg = await page.evaluate(() => window.__collage.store.getState().doc.background.color);
  const mix = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) * o + parseInt(bg.slice(i, i + 2), 16) * (1 - o));
  ok(look.every(([a, b]) => a.every((v, i) => near(v, b[i], 4))), 'the export has it as the editor does', look);
  ok(look[0][0].every((v, i) => near(v, mix('#e0457b')[i], 4)) && look[1][0].every((v, i) => near(v, mix('#ffffff')[i], 4)), 'and its parts fade as one: no fill or shadow shows through the border', [look, mix('#e0457b'), mix('#ffffff')]);

  // ----- copy style -----
  await tool('Copy style');
  ok(/Tap what should look the same/.test(await page.locator('.dock').innerText()) && await page.locator('.project-export').isDisabled(), 'Copy style asks what should look the same');
  const before = await state();
  await tap(await at(page, 200, 360));
  await shot(name('copy'));
  await tap(await at(page, 300, 950));
  s = await state();
  const same = ['fill', 'stroke', 'shadow', 'opacity'];
  ok(same.every((f) => JSON.stringify(s.els.a[f]) === JSON.stringify(s.els.b[f])) && JSON.stringify(s.boxes.a) === JSON.stringify(before.boxes.a), 'a tapped shape takes colour, border, shadow and opacity, and stays in place', s.els.a);
  ok(s.els.words.color === '#e0457b' && s.els.words.text === 'Golden hour' && s.els.words.size === 90, 'a text takes the colour', s.els.words);
  ok(s.past === before.past + 2, 'each is one undo step', s.past - before.past);
  await swipe(await at(page, 740, 360), await at(page, 640, 560));
  s = await state();
  ok(['a', 'b', 'c', 'dot'].every((i) => JSON.stringify(s.boxes[i]) === JSON.stringify(before.boxes[i])), 'nothing moves meanwhile');
  await tap(await at(page, 950, 1200));
  ok(/Tap what should/.test(await page.locator('.dock').innerText()), 'a tap that misses does not end it');
  await tool('Done');
  ok(!/Tap what should/.test(await page.locator('.dock').innerText()) && !(await state()).selected, 'Done does');

  // Saved with the project.
  await wait(1200);
  await page.reload(); await page.waitForSelector('canvas'); await wait(600);
  ok((await state()).els.a.opacity === o, 'opacity is kept', (await state()).els.a.opacity);
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([phone(browser, 'light'), phone(browser, 'dark')]);
  await browser.close();
  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();

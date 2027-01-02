// Browser check for selecting several items (PLAN.md §5.7): hold and draw a box,
// ticks in Layers, moving and resizing together, Align, and Lock, with real
// touches on a Pixel 7 screen, then Shift with a mouse.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-arrange.cjs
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
    return { ids: g.doc.elements.map((e) => e.id), selected: g.selectedId, picked: g.picked, boxes: Object.fromEntries(g.doc.elements.map((e) => [e.id, e.box])), zoom: g.viewZoom, past: s.temporal.getState().pastStates.length };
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

/** Slide 1, back to front: a backdrop, three blocks, a text; slide 2: a dot. */
const items = (page) => page.evaluate(() => {
  const s = window.__collage.store.getState();
  const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0 });
  s.addElements([
    { id: 'back', kind: 'shape', shape: 'rect', box: box(20, 20, 1040, 1310), fill: '#e8e2d6' },
    { id: 'a', kind: 'shape', shape: 'rect', box: box(120, 300, 200, 200), fill: '#2747ff' },
    { id: 'b', kind: 'shape', shape: 'rect', box: box(400, 340, 160, 240), fill: '#e0457b' },
    { id: 'c', kind: 'shape', shape: 'ellipse', box: box(720, 260, 220, 220), fill: '#7a8f6a' },
    { id: 'words', kind: 'text', text: 'Golden hour', box: box(140, 900, 700, 110), size: 90, color: '#1d1b3b', align: 'left', font: { family: 'Instrument Serif', weight: 400, style: 'normal' } },
    { id: 'far', kind: 'shape', shape: 'ellipse', box: box(1500, 300, 200, 200), fill: '#e0457b' },
  ], false);
  window.__collage.store.temporal.getState().clear();
});
/** Where a point of the carousel is on the screen. */
const at = (page, x, y) => page.evaluate(([x, y]) => {
  const s = window.Konva.stages.at(-1), r = s.container().getBoundingClientRect();
  return [r.left + s.x() + x * s.scaleX(), r.top + s.y() + y * s.scaleX()];
}, [x, y]);
const stageX = (page) => page.evaluate(() => window.Konva.stages.at(-1).x());
/** Where the items are drawn, which must agree with the document. */
const drawn = (page) => page.evaluate(() => {
  const st = window.Konva.stages.at(-1);
  return window.__collage.store.getState().doc.elements.every((e) => {
    const n = st.findOne('#' + e.id);
    return !n || (Math.abs(n.x() - e.box.x - e.box.w / 2) < 1 && Math.abs(n.y() - e.box.y - e.box.h / 2) < 1 && Math.abs(n.scaleX() - 1) < 0.01);
  });
});

async function phone(browser, scheme) {
  const t = await open(browser, 'make', { scheme });
  const { page, wait, touch, swipe, state, row, middle, layers, panel, shot } = t;
  const vh = page.viewportSize().height;
  const name = (n) => `arr-${n}-${scheme}`;
  const tap = async (p) => { await touch('touchStart', ...p); await wait(40); await touch('touchEnd'); await wait(260); };
  const tool = async (label) => { await page.getByRole('button', { name: label, exact: true }).tap(); await wait(300); };
  const holdSwipe = async (a, b, opts = {}) => { await touch('touchStart', ...a); await wait(HOLD); for (let i = 1; i <= 12; i++) { await touch('touchMove', a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12); await wait(16); } if (opts.before) await opts.before(); await touch(opts.end ?? 'touchEnd'); await wait(300); };
  const tools = () => page.locator('.dock .tool span').allInnerTexts();
  await items(page); await wait(400);

  // Hold and draw a box.
  const x0 = await stageX(page);
  await holdSwipe(await at(page, 60, 200), await at(page, 1000, 640), { before: () => shot(name('box')) });
  let s = await state();
  ok(s.picked.join() === 'a,b,c' && s.selected === null, 'hold, then a box around three items picks them, and not the backdrop', s.picked);
  ok(s.past === 0 && near(await stageX(page), x0), 'nothing moved, neither item nor canvas', [s.past, x0, await stageX(page)]);
  ok((await page.locator('.tray-count').innerText()) === '3 selected', 'the tray says how many');
  const t1 = await tools();
  ok(t1.join().startsWith('Align,Group,Duplicate,Delete'), 'the bar has what works for several', t1);
  await shot(name('picked'));

  // Taps add and take out, two in quick succession too.
  await tap(await at(page, 300, 950));
  ok((await state()).picked.join() === 'a,b,c,words', 'a tap adds one', (await state()).picked);
  const wp = await at(page, 300, 950);
  for (let i = 0; i < 2; i++) { await touch('touchStart', ...wp); await wait(30); await touch('touchEnd'); await wait(60); }
  await wait(300);
  ok((await state()).picked.length === 4 && await page.locator('textarea').count() === 0, 'two quick taps take it out and add it, without typing starting', (await state()).picked);
  await tap(wp);
  ok((await state()).picked.join() === 'a,b,c', 'a tap takes it out');

  // Move together, and back with one undo.
  const was = (await state()).boxes;
  await swipe(await at(page, 220, 400), (await at(page, 220, 400)).map((v, i) => v + [33, 57][i]));
  s = await state();
  const d = { x: s.boxes.a.x - was.a.x, y: s.boxes.a.y - was.a.y };
  ok(s.past === 1 && d.x > 40 && d.y > 80 && ['b', 'c'].every((i) => near(s.boxes[i].x - was[i].x, d.x) && near(s.boxes[i].y - was[i].y, d.y)) && s.picked.length === 3, 'dragging one moves all three, one undo step', [d, s.past]);
  ok(await drawn(page), 'and they are drawn where they are');
  await tool('Undo');
  ok(JSON.stringify((await state()).boxes) === JSON.stringify(was) && (await state()).picked.length === 3 && await drawn(page), 'Undo puts all back, still picked');

  // Resize together from a corner.
  const corner = await page.evaluate(() => { const r = window.Konva.stages.at(-1), c = r.container().getBoundingClientRect(); const n = r.find('.bottom-right').filter((x) => x.isVisible()).at(-1).getAbsolutePosition(); return [c.left + n.x, c.top + n.y]; });
  await swipe(corner, [corner[0] - 60, corner[1] - 24]);
  s = await state();
  const k = s.boxes.a.w / was.a.w;
  ok(s.past === 1 && k < 0.95 && k > 0.5 && ['a', 'b', 'c'].every((i) => near(s.boxes[i].w / was[i].w, k, 0.01) && near(s.boxes[i].h / was[i].h, k, 0.01)), 'a corner makes all smaller by the same amount, one undo step', [k, s.past]);
  ok(near((s.boxes.b.x - s.boxes.a.x) / (was.b.x - was.a.x), k, 0.01) && near(s.boxes.a.x, was.a.x, 2) && await drawn(page), 'with their places kept and the far corner still', [s.boxes.a, was.a]);
  await tool('Undo');
  ok(await drawn(page), 'undone, they are drawn as they were');

  const again = await page.evaluate(() => { const r = window.Konva.stages.at(-1), c = r.container().getBoundingClientRect(); const n = r.find('.top-left').filter((x) => x.isVisible()).at(-1).getAbsolutePosition(); return [c.left + n.x, c.top + n.y]; });
  await tap(again);
  s = await state();
  ok(s.picked.length === 3 && s.past === 0, 'a tap on a handle changes nothing', [s.picked, s.past]);

  // Align and space.
  await tool('Align');
  const tops = await page.locator('.dropup button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  const box = await page.locator('.dropup').boundingBox();
  ok(Math.min(...tops) > vh * 0.55 && box.height < vh * 0.45, 'Align is within reach of a thumb', [Math.min(...tops) / vh, box.height / vh]);
  ok(await page.locator('.dropup').evaluate((e) => [...e.querySelectorAll('*')].every((x) => x.scrollWidth <= x.clientWidth + 1 || getComputedStyle(x).display === 'inline')), 'nothing in it is cut off');
  await shot(name('align'));
  await tool('Align top edges');
  s = await state();
  ok(s.past === 1 && ['a', 'b', 'c'].every((i) => near(s.boxes[i].y, 260)) && near(s.boxes.b.x, was.b.x), 'Top lines them up with the highest', s.boxes);
  await tool('Space evenly across');
  s = await state();
  ok(near(s.boxes.b.x - s.boxes.a.x - 200, s.boxes.c.x - s.boxes.b.x - 160) && near(s.boxes.a.x, 120) && near(s.boxes.c.x, 720), 'Across makes the gaps equal', s.boxes);
  await tool('Bigger gap');
  s = await state();
  ok(await page.locator('output').innerText() === '130' && near(s.boxes.b.x - 320, 130) && near(s.boxes.c.x - s.boxes.b.x - 160, 130), 'a bigger gap is exact', [await page.locator('output').innerText(), s.boxes]);
  await page.getByRole('radio', { name: 'To the slide' }).tap();
  await tool('Align left edges');
  s = await state();
  ok(['a', 'b', 'c'].every((i) => near(s.boxes[i].x, 0)) && s.picked.length === 3, 'To the slide uses the slide', s.boxes);
  for (let i = 0; i < 4; i++) await tool('Undo');
  ok(JSON.stringify((await state()).boxes) === JSON.stringify(was), 'each was one step');

  // Duplicate and delete.
  await tool('Duplicate');
  s = await state();
  ok(s.ids.length === 9 && s.past === 1 && s.picked.length === 3 && !s.picked.includes('a'), 'Duplicate copies all three and picks the copies', s);
  await tool('Delete');
  s = await state();
  ok(s.ids.length === 6 && s.past === 2 && !s.picked.length, 'Delete removes them in one step', s);
  await tool('Undo'); await tool('Undo');

  // Hold an item without moving; Done; and what must not start it.
  const c = await at(page, 830, 370);
  await touch('touchStart', ...c); await wait(HOLD); await touch('touchEnd'); await wait(300);
  ok((await state()).picked.join() === 'c', 'holding an item starts picking with it', (await state()).picked);
  await tool('Done');
  ok(!(await state()).picked.length && (await state()).selected === null, 'Done ends it');
  await tap(await at(page, 220, 400));
  ok((await state()).selected === 'a', 'after that a tap selects one again');
  await touch('touchStart', ...c); await wait(HOLD); await touch('touchEnd'); await wait(300);
  ok((await state()).picked.join() === 'a,c', 'holding another adds it to the one selected', (await state()).picked);
  await page.keyboard.press('Escape'); await wait(300);
  ok(!(await state()).picked.length && /#\/p\//.test(page.url()), 'Escape, and so the back gesture, ends it and stays in the editor');
  await holdSwipe(await at(page, 60, 200), await at(page, 1000, 640), { end: 'touchCancel' });
  ok(!(await state()).picked.length, 'a box the system takes away picks nothing', (await state()).picked);
  await page.evaluate(() => window.__collage.store.getState().setLocked(['back'], true)); await wait(200);
  await swipe(await at(page, 900, 750), await at(page, 200, 750));
  ok(!(await state()).picked.length && Math.abs(await stageX(page) - x0) > 100, 'a plain swipe still moves along the slides, over a locked backdrop too', await stageX(page));
  await swipe(await at(page, 1200, 750), await at(page, 2400, 750));

  // Lock.
  await wait(300);
  s = await state();
  await tap(await at(page, 60, 1250));
  ok((await state()).selected === null, 'a tap goes through the locked backdrop');
  await wait(600); // closer to the tap, Chrome takes the two for a double tap and drops the next click
  await holdSwipe(await at(page, 60, 60), await at(page, 1020, 1290));
  ok((await state()).picked.join() === 'a,b,c,words', 'a box around everything leaves the locked one out', (await state()).picked);
  await wait(600);
  await tool('Done');
  await layers().tap(); await panel().waitFor(); await wait(200);
  await shot(name('locked'));
  const lock = row('back').getByRole('button', { name: /^Unlock/ });
  ok(await lock.count() === 1 && await page.locator('.ly-lock').count() === 1, 'Layers shows what is locked');

  // Ticks: hold a row, then slide down them.
  const r = await middle(row('words').locator('.ly-row'));
  await touch('touchStart', ...r); await wait(HOLD); await touch('touchEnd'); await wait(300);
  ok((await state()).picked.join() === 'words' && await page.locator('.ly-tick[role=checkbox]').count() === 4, 'holding a row puts ticks on all but the locked one', (await state()).picked);
  const from = await middle(row('c').locator('.ly-tick')), to = await middle(row('b').locator('.ly-tick'));
  await swipe(from, to);
  ok((await state()).picked.slice().sort().join() === 'b,c,words', 'a finger sliding down the ticks picks the rows it crosses', (await state()).picked);
  await shot(name('ticks'));
  await row('b').locator('.ly-tick').tap(); await wait(200);
  ok((await state()).picked.slice().sort().join() === 'c,words', 'a tap on a tick takes one out', (await state()).picked);
  await row('a').locator('.ly-row').tap(); await wait(200);
  ok((await state()).picked.includes('a') && await panel().count() === 1, 'a tap on a row works as its tick does');
  const small = await page.locator('.ly-tick, .ly-lock').evaluateAll((els) => els.map((e) => { const q = e.getBoundingClientRect(); return Math.min(q.width, q.height); }));
  ok(Math.min(...small) >= 44, 'ticks and locks are at least 44px', small);
  await tool('Done');
  await lock.tap(); await wait(200);
  ok(await page.locator('.ly-lock').count() === 0 && await row('back').locator('.ly-grip').count() === 1, 'Unlock gives the item back');
  await layers().tap(); await wait(300);

  // One item: Align and Lock are in More.
  await tap(await at(page, 220, 400));
  await tool('More for this item');
  await shot(name('more'));
  await tool('Align');
  ok(await page.getByRole('radio', { name: 'To each other' }).isDisabled() && await page.locator('.align-space').count() === 0, 'one item aligns to the slide');
  await tool('Centre across');
  ok(near((await state()).boxes.a.x, 440), 'Centre puts it in the middle of its slide', (await state()).boxes.a);
  await tool('More for this item');
  await tool('Lock');
  s = await state();
  ok(s.selected === null && /Unlock it in Layers/.test(await page.locator('body').innerText()), 'Lock lets go of it, and says where to unlock');
  await page.context().close();
}

/** In a template: its words and your own things move; its frames stay, and give the line. */
async function template(browser) {
  const t = await open(browser, 'new/good-things-3').catch(() => null);
  if (!t) return ok(false, 'the template opens');
  const { page, wait, touch, state } = t;
  const set = await page.evaluate(() => {
    const g = window.__collage.store.getState(), els = g.doc.elements;
    const frame = els.find((e) => e.kind === 'photoFrame' && e.box.x < 1080 && !e.box.rotation), text = els.find((e) => e.kind === 'text');
    g.addElements([{ id: 'mine', kind: 'shape', shape: 'rect', fill: '#2747ff', added: true, box: { x: frame.box.x + 90, y: frame.box.y + 60, w: 120, h: 120, rotation: 0 } }], false);
    window.__collage.store.temporal.getState().clear();
    g.pick(['mine', text.id]);
    return { frame: frame.id, text: text.id };
  });
  await wait(300);
  const tap = async (p) => { await touch('touchStart', ...p); await wait(40); await touch('touchEnd'); await wait(300); };
  const s0 = await state(), f = s0.boxes[set.frame];
  let asked = false; page.on('filechooser', () => (asked = true));
  await tap(await at(page, f.x + 700, f.y + 400));
  let s = await state();
  ok(s.picked.includes(set.frame) && !asked, 'a tap on a template frame picks it, without opening the picker', s.picked);
  await page.getByRole('button', { name: 'Align', exact: true }).tap(); await wait(300);
  await page.getByRole('button', { name: 'Align left edges' }).tap(); await wait(300);
  s = await state();
  ok(near(s.boxes.mine.x, f.x) && near(s.boxes[set.text].x, f.x) && JSON.stringify(s.boxes[set.frame]) === JSON.stringify(f) && s.past === 1, "the others line up with the template's frame, which stays", [s.boxes.mine, s.boxes[set.text], f]);
  ok(await page.evaluate((id) => window.__collage.store.getState().doc.elements.find((e) => e.id === id).added, set.text) === true && /Now your own copy/.test(await page.locator('body').innerText()), 'its words are yours now, and it says so');
  await page.getByRole('button', { name: 'Delete', exact: true }).tap(); await wait(300);
  s = await state();
  ok(s.ids.includes(set.frame) && !s.ids.includes('mine') && !s.ids.includes(set.text), 'Delete leaves the frame');
  await page.context().close();
}

async function mouse(browser) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })).newPage();
  page.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
  await page.goto(`${BASE}?debug#/make`);
  await page.getByRole('button', { name: /Start with/ }).click();
  await page.waitForURL(/#\/p\//); await page.waitForSelector('canvas'); await page.waitForTimeout(400);
  await items(page); await page.waitForTimeout(300);
  const picked = () => page.evaluate(() => { const g = window.__collage.store.getState(); return [g.picked.join(), g.selectedId]; });
  const click = async (x, y) => { await page.mouse.click(...await at(page, x, y)); await page.waitForTimeout(400); };
  await click(220, 400);
  await page.keyboard.down('Shift');
  await click(480, 450);
  ok((await picked())[0] === 'a,b', 'Shift and a click add to the one selected', await picked());
  await click(220, 400);
  ok((await picked())[0] === 'b', 'and take out again', await picked());
  await page.mouse.move(...await at(page, 60, 200)); await page.mouse.down();
  await page.mouse.move(...await at(page, 600, 500), { steps: 5 }); await page.mouse.move(...await at(page, 1000, 640), { steps: 5 });
  await page.mouse.up(); await page.keyboard.up('Shift'); await page.waitForTimeout(300);
  ok((await picked())[0].split(',').sort().join() === 'a,b,c', 'Shift and a drag draw the box', await picked());
  await page.keyboard.press('Delete'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => window.__collage.store.getState().doc.elements.length) === 3, 'the Delete key removes them all');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  await click(220, 400);
  ok((await picked())[1] === 'a', 'a plain click selects one', await picked());
  await page.keyboard.down('Shift'); await click(480, 450); await page.keyboard.up('Shift');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok((await picked()).join() === ',' , 'Escape ends it', await picked());
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([phone(browser, 'light'), phone(browser, 'dark'), template(browser), mouse(browser)]);
  await browser.close();
  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();

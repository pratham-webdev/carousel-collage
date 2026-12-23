// Browser check for the Layers panel (PLAN.md §5.7): the list, selecting, moving
// rows by grip, buttons and keys, scrolling, templates and narrow screens,
// with real touches on a Pixel 7 screen.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-layers.cjs
// BASE sets the app URL; SHOTS=dir saves a screenshot of each state.
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
let failed = 0;
const ok = (c, m, x) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}${c || x === undefined ? '' : ' ' + JSON.stringify(x)}`); };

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
    return { ids: g.doc.elements.map((e) => e.id), selected: g.selectedId, pinned: g.layersSlide, view: g.viewSlide, past: s.temporal.getState().pastStates.length };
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

/** A small photo, plain bands of colour. */
const photo = (page, top) => page.evaluate((top) => {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1200;
  const x = c.getContext('2d'); x.fillStyle = top; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#1d1b3b'; x.fillRect(0, 760, 900, 440); x.fillStyle = '#f6a65b'; x.beginPath(); x.arc(450, 600, 180, 0, 7); x.fill();
  return c.toDataURL('image/jpeg').split(',')[1];
}, top).then((s) => ({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(s, 'base64') }));

/** Slide 1, back to front: a rectangle, a dot, a text; slide 2: one dot. The rectangle crosses the cut. */
const items = (page) => page.evaluate(() => {
  const s = window.__collage.store.getState();
  const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0 });
  s.addElements([
    { id: 'band', kind: 'shape', shape: 'rect', box: box(300, 700, 1100, 300), fill: '#7a8f6a' },
    { id: 'under', kind: 'shape', shape: 'ellipse', box: box(200, 200, 200, 200), fill: '#2747ff' },
    { id: 'over', kind: 'shape', shape: 'ellipse', box: box(150, 150, 300, 300), fill: '#e0457b' },
    { id: 'words', kind: 'text', text: 'Golden hour', box: box(90, 1150, 800, 110), size: 90, color: '#ffffff', align: 'left', font: { family: 'Instrument Serif', weight: 400, style: 'normal' } },
    { id: 'far', kind: 'shape', shape: 'ellipse', box: box(1600, 200, 200, 200), fill: '#e0457b' },
  ], false);
  window.__collage.store.temporal.getState().clear();
});

/** Where the canvas is, and where an item's left and bottom edges are on screen. */
const view = (page, id) => page.evaluate((id) => {
  const s = window.Konva.stages.at(-1), b = window.__collage.store.getState().doc.elements.find((e) => e.id === id).box, top = s.container().getBoundingClientRect().top;
  return { x: s.x(), y: s.y(), k: s.scaleX(), left: s.x() + b.x * s.scaleX(), bottom: top + s.y() + (b.y + b.h) * s.scaleX() };
}, id);
const same = (a, b) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
/** Note where the canvas is on every frame for a while. */
const watch = (page) => page.evaluate(() => {
  window.__path = [];
  const s = window.Konva.stages.at(-1);
  const step = () => { window.__path.push([s.x(), s.y()]); if (window.__path.length < 60) requestAnimationFrame(step); };
  step();
});
const watched = (page) => page.evaluate(() => window.__path);

async function freeform(browser) {
  const t = await open(browser, 'make');
  const { page, wait, swipe, state, rows, row, grip, middle, layers, panel, shot } = t;
  const vh = page.viewportSize().height;

  await layers().tap(); await panel().waitFor();
  ok((await page.locator('.ly-empty').textContent()) === 'Nothing on this slide yet.', 'an empty slide says so');
  await shot('ly-empty');
  await items(page); await wait(400);
  ok((await rows()).join() === 'words,over,under,band', 'the list is front first and holds only this slide', await rows());
  ok(await layers().getAttribute('aria-expanded') === 'true', 'the button is marked open');

  // A dot hidden under a bigger one can be picked.
  await row('under').locator('.ly-row').tap(); await wait(300);
  ok((await state()).selected === 'under' && (await row('under').getAttribute('aria-current')) === 'true' && await panel().count() === 1, 'a tap selects a covered item and the list stays');
  const tops = await page.locator('.ly-panel button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  ok(Math.min(...tops) > vh * 0.55, `every control is in the bottom 45% (highest ${Math.round(Math.min(...tops) / vh * 100)}% down)`);
  const sizes = await page.locator('.ly-panel button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  ok(Math.min(...sizes) >= 44, 'every control in the panel is at least 44px', Math.min(...sizes));
  await shot('ly-selected');

  // Arrow buttons and keys: one step each.
  const up = page.getByRole('button', { name: 'Move forward' });
  await up.tap(); await wait(300);
  ok((await rows()).join() === 'words,under,over,band' && (await state()).past === 1, 'Move forward passes one row, one undo step', await rows());
  ok((await page.locator('.ly-panel [role=status]').textContent()) === 'Oval, 2 of 4', 'the move is announced', await page.locator('.ly-panel [role=status]').textContent());
  ok(await up.evaluate((e) => e === document.activeElement), 'the focus stays on the button');
  await grip('under').focus(); await page.keyboard.press('ArrowUp'); await wait(250); await page.keyboard.press('ArrowUp'); await wait(250);
  ok((await rows()).join() === 'under,words,over,band' && await grip('under').evaluate((e) => e === document.activeElement), 'arrow keys on the grip move it and keep the focus, and stop at the end', await rows());
  ok(await up.getAttribute('aria-disabled') === 'true' && (await state()).past === 2, 'at the front, Move forward is off');

  // Grip drag: the last row to the top.
  await page.evaluate(() => window.__collage.store.temporal.getState().clear());
  const start = await state();
  const from = await middle(grip('band'));
  await swipe(from, [from[0], (await middle(row('under')))[1] - 16], {
    before: async () => {
      ok(await page.locator('.ly li[data-lift]').count() === 1 && await page.locator('.ly li[data-drop="above"]').count() === 1 && (await state()).past === 0, 'mid-drag: one row lifted, a drop line, nothing written yet');
      await shot('ly-drag');
    },
  });
  ok((await rows()).join() === 'band,under,words,over' && (await state()).past === 1, 'a grip drag moves the row, one undo step', await rows());
  await page.locator('.tray [aria-label="Undo"]').tap(); await wait(250);
  ok((await state()).ids.join() === start.ids.join(), 'undo puts the order back');
  await swipe(await middle(grip('band')), [from[0], from[1] - 160], { end: 'touchCancel' });
  ok((await state()).ids.join() === start.ids.join() && await page.locator('.ly li[data-lift], .ly li[data-drop]').count() === 0, 'a cancelled touch changes nothing');
  const g = await middle(grip('band'));
  await swipe(g, [g[0], g[1] - 120], { before: () => page.keyboard.press('Escape') });
  ok((await state()).ids.join() === start.ids.join() && await panel().count() === 1 && (await state()).selected === 'under', 'Escape cancels the drag and leaves the panel and selection');

  // Canvas and list agree; delete and undo while open.
  await page.evaluate(() => window.__collage.store.getState().select('words')); await wait(250);
  ok(await row('words').getAttribute('aria-current') === 'true', 'selecting on the canvas marks its row');
  await page.evaluate(() => window.__collage.store.getState().removeElement('words')); await wait(200);
  ok(await row('words').count() === 0 && await panel().count() === 1, 'a deleted item leaves the list');
  await page.locator('.tray [aria-label="Undo"]').tap(); await wait(200);
  ok(await row('words').count() === 1, 'and undo brings it back');

  // Typing hides it; a menu and the panel take turns.
  await page.evaluate(() => window.__collage.store.getState().setEditingText('words')); await wait(300);
  ok(await panel().count() === 0 && await layers().count() === 0, 'typing hides the panel and its button');
  await page.getByRole('button', { name: 'Done' }).tap(); await wait(300);
  ok(await panel().count() === 1, 'and it comes back after');
  await page.getByRole('button', { name: 'Settings' }).tap(); await wait(300);
  ok(await panel().count() === 0 && await page.locator('.dropup').count() === 1, 'opening a menu closes Layers');
  await layers().tap(); await wait(300);
  ok(await panel().count() === 1 && await page.locator('.dropup').count() === 1, 'and Layers closes the menu');

  // From a keyboard: into the list, and Escape comes back to the button.
  await page.keyboard.press('Escape'); await wait(300);
  await layers().focus(); await page.keyboard.press('Enter'); await wait(400);
  ok(await page.evaluate(() => !!document.activeElement.closest('.ly li[aria-current], .ly li:first-child')), 'opened from the keyboard, the focus is in the list');
  await page.keyboard.press('Escape'); await wait(300);
  ok(await panel().count() === 0 && await layers().evaluate((e) => e === document.activeElement), 'Escape closes it and the focus goes back to the button');
  await layers().tap(); await wait(300);

  // The slide is pinned until you swipe the canvas.
  await page.evaluate(() => window.__collage.store.getState().select(null));
  await swipe([370, 250], [40, 250], { steps: 8 });
  const moved = await state();
  ok(moved.pinned === moved.view && moved.pinned > 0, 'swiping the canvas lists the slide you swiped to', moved);
  ok((await rows()).includes('far') && (await rows()).includes('band'), 'the item over the cut is on both slides', await rows());
  await row('band').locator('.ly-row').tap(); await wait(400);
  ok((await state()).pinned === moved.pinned, 'a row tap never changes the slide listed');

  // The handle closes it.
  const h = await middle(page.locator('.dropup-grab'));
  await swipe(h, [h[0], h[1] + 160]);
  ok(await panel().count() === 0 && (await state()).pinned === null, 'swiping the handle down closes it');

  // A short screen: an item the panel covers comes into view, and the view goes back.
  await page.setViewportSize({ width: 412, height: 640 }); await wait(400);
  await page.evaluate(() => { const s = window.__collage.store.getState(); s.select(null); });
  await page.mouse.move(200, 200); await page.mouse.wheel(-3000, 0); await wait(300);
  await page.mouse.wheel(150, 0); await wait(300); // the words now start off the left edge
  const at = () => view(page, 'words');
  const fitted = await at();
  await layers().tap(); await wait(400);
  const low = (await panel().boundingBox()).y;
  await row('words').locator('.ly-row').tap(); await wait(600);
  const shown = await at();
  ok(fitted.bottom > low && shown.bottom <= low && fitted.left < 0 && shown.left >= 0, 'at 640 high the covered item moves above the panel, and in from the side', [fitted, shown, low]);
  await shot('ly-640');
  await page.getByRole('button', { name: 'Move back' }).tap(); await wait(500);
  const reordered = await at();
  ok(same(reordered, shown), 'a reorder leaves the view there', [shown, reordered]);
  await watch(page);
  await row('words').locator('.ly-row').tap(); await row('band').locator('.ly-row').tap(); await wait(600);
  const path = await watched(page);
  ok(path.every(([x, y]) => Math.abs(x - shown.x) < 1 && Math.abs(y - shown.y) < 1), 'selecting another item already in sight moves nothing, not even for a frame', [shown, path.find(([, y]) => Math.abs(y - shown.y) >= 1)]);
  await layers().tap(); await wait(400);
  const back = await at();
  ok(same(back, fitted), 'and the view goes back when it closes', [fitted, back]);
  await t.page.context().close();
}

async function long(browser) {
  const t = await open(browser, 'make', { scheme: 'dark' });
  const { page, wait, swipe, state, rows, grip, middle, layers, shot } = t;
  await page.setInputFiles('[data-testid="photo-input"]', await photo(page, '#c8577a'));
  await page.waitForFunction(() => window.__collage.store.getState().doc.elements.length === 1);
  await page.evaluate(() => {
    const s = window.__collage.store.getState(), p = s.doc.elements[0];
    s.addElements(Array.from({ length: 23 }, (_, i) => ({ id: 'n' + i, kind: 'shape', shape: 'rect', box: { x: 40 + i * 20, y: 100 + i * 40, w: 200, h: 120, rotation: 0 }, fill: '#e0457b' })), false);
    s.commitBox(p.id, { x: 100, y: 100, w: 700, h: 900 });
    s.select(null);
    window.__collage.store.temporal.getState().clear();
  });
  await layers().tap(); await wait(500);
  const list = page.locator('.ly');
  const top = () => list.evaluate((e) => e.scrollTop);
  const order = (await state()).ids.join();
  const box = await list.boundingBox();
  await swipe([box.x + 150, box.y + box.height - 20], [box.x + 150, box.y + 10], { steps: 6 });
  await wait(500);
  ok(await top() > 40 && (await state()).ids.join() === order && (await state()).past === 0, 'swiping the list scrolls it and moves nothing', await top());
  await list.evaluate((e) => (e.scrollTop = 0));
  const from = await middle(grip('n22'));
  await swipe(from, [from[0], box.y + box.height + 20], { hold: 3500, before: () => shot('ly-autoscroll') });
  const after = await rows();
  ok(after.length === 24 && after.at(-1) === 'n22' && (await state()).past === 1, 'a drag to the edge scrolls all the way, and drops in one step', [await top(), after.slice(-3)]);
  // A photo at the very back, with a look and a date: its picture follows.
  const id = order.split(',')[0];
  const pic = () => page.locator(`.ly li[data-id="${id}"] canvas`).evaluate((c) => c.toDataURL());
  await list.evaluate((e) => (e.scrollTop = e.scrollHeight)); await wait(400);
  const plain = await pic();
  await page.evaluate((id) => { const s = window.__collage.store.getState(); s.setLook([id], 'sunburn'); s.setStamp(id, true); }, id);
  await wait(1500);
  ok(await pic() !== plain, 'the small picture shows the film look and date');
  await shot('ly-long-dark');

  // The row above the tools: 384 wide, zoomed, and with larger text.
  const fits = () => page.evaluate(() => { const r = document.querySelector('.tray-row'); const k = [...r.children].map((c) => c.getBoundingClientRect()); return r.scrollWidth <= r.clientWidth && k.every((b, i) => !i || b.left >= k[i - 1].right - 0.5) && k.at(-1).right <= innerWidth; });
  await page.evaluate((id) => window.__collage.store.getState().select(id), id);
  await page.setViewportSize({ width: 384, height: 832 }); await wait(300);
  ok(await fits(), 'the top row fits at 384px');
  await page.getByRole('button', { name: 'Zoom in' }).tap(); await wait(500);
  ok(await fits(), 'and zoomed');
  await shot('ly-384-zoomed');
  await page.addStyleTag({ content: 'html{font-size:125%}' }); await wait(300);
  ok(await fits(), 'and zoomed with 125% text', await page.evaluate(() => [document.querySelector('.tray-row').scrollWidth, innerWidth]));
  const gap = await page.evaluate(() => document.querySelector('.actionbar').getBoundingClientRect().top - document.querySelector('.ly-panel').getBoundingClientRect().bottom);
  ok(Math.abs(gap) < 1.5, 'the panel sits on the tray', gap);
  await shot('ly-384-large');
  await t.page.context().close();
}

/** Zoom, the drag's edges, focus, a removed slide and right-to-left names. */
async function moving(browser) {
  const t = await open(browser, 'make');
  const { page, wait, swipe, state, row, rows, grip, middle, layers, panel, shot } = t;
  await items(page); await wait(300);
  await page.setViewportSize({ width: 412, height: 640 }); await wait(400);
  const tap = async (id) => { await row(id).locator('.ly-row').tap(); await wait(600); };
  const zoomButton = async (name) => { await page.getByRole('button', { name }).tap(); await wait(600); };

  await zoomButton('Zoom in');
  await layers().tap(); await wait(400);
  await tap('words');
  const zoomed = await view(page, 'words');
  await page.getByRole('button', { name: 'Move back' }).tap(); await wait(500);
  ok(zoomed.bottom <= (await panel().boundingBox()).y && same(await view(page, 'words'), zoomed), 'zoomed in too, a reorder leaves the covered item in sight', [zoomed, await view(page, 'words')]);
  await layers().tap(); await wait(300);
  await zoomButton(/Fit/);

  // Moved sideways for the panel, then zoomed by hand: the old place is forgotten.
  await page.evaluate(() => window.__collage.store.getState().select(null));
  await page.mouse.move(200, 200); await page.mouse.wheel(-3000, 0); await wait(300);
  await page.mouse.wheel(150, 0); await wait(300);
  const before = await view(page, 'words');
  await layers().tap(); await wait(400);
  await tap('words');
  await zoomButton('Zoom in'); await zoomButton(/Fit/);
  const fitted = await view(page, 'words');
  await layers().tap(); await wait(400);
  const closed = await view(page, 'words');
  ok(Math.abs(fitted.x - before.x) > 5 && Math.abs(closed.x - fitted.x) < 1, 'after a zoom of your own, closing keeps the place you are at', [before.x, fitted.x, closed.x]);

  // Pinch and wheel on the canvas with the list open.
  await layers().tap(); await wait(400);
  // With something selected, a pinch resizes that instead.
  await page.evaluate(() => window.__collage.store.getState().select(null)); await wait(200);
  const fingers = (type, gap) => t.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap === undefined ? [] : [{ x: 206 - gap, y: 200, id: 1 }, { x: 206 + gap, y: 200, id: 2 }] });
  await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 166, y: 200, id: 1 }] });
  await fingers('touchStart', 40);
  for (let gap = 50; gap <= 100; gap += 10) { await fingers('touchMove', gap); await wait(16); }
  await fingers('touchEnd'); await wait(500);
  const pinched = await view(page, 'words');
  ok(pinched.k > fitted.k * 1.5 && await panel().count() === 1 && (await state()).pinned === (await state()).view, 'a pinch zooms the canvas, the list stays and follows the slide', [pinched.k, await state()]);
  await tap('over'); await page.getByRole('button', { name: 'Move back' }).tap(); await wait(400);
  const held = await view(page, 'over');
  await layers().tap(); await wait(400);
  ok(same(await view(page, 'over'), held), 'and closing after a pinch keeps the zoomed view', [held, await view(page, 'over')]);
  await zoomButton(/Fit/);
  await layers().tap(); await wait(400);
  await page.mouse.move(200, 200); await page.mouse.wheel(3000, 0); await wait(500);
  ok((await state()).pinned === (await state()).view && (await state()).pinned > 0 && !(await rows()).includes('words'), 'a wheel moves the canvas and the list follows', await state());

  // The listed slide is removed: the last one is kept.
  await page.evaluate(() => window.__collage.store.getState().addSlide()); await wait(300);
  await page.mouse.wheel(30000, 0); await wait(500);
  const last = (await state()).pinned;
  await page.locator('.tray [aria-label="Undo"]').tap(); await wait(600);
  ok((await state()).pinned === last - 1, 'undo of an added slide lists the last one left', [last, (await state()).pinned]);
  await page.mouse.wheel(-30000, 0); await wait(500);

  // Focus: a press past the end of the list moves nothing and steals nothing later.
  const first = (await rows())[0];
  await grip(first).focus(); await page.keyboard.press('ArrowUp'); await wait(200);
  const other = row((await rows())[2]).locator('.ly-row');
  await other.focus(); await page.keyboard.press('Enter'); await wait(400);
  ok(await other.evaluate((e) => e === document.activeElement), 'an arrow past the end does not take the focus later', await page.evaluate(() => document.activeElement.getAttribute('aria-label')));

  // A grip drag scrolls only toward where the finger is going.
  await page.evaluate(() => {
    const s = window.__collage.store.getState();
    s.addElements(Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, kind: 'shape', shape: 'rect', box: { x: 40 + i * 20, y: 100 + i * 40, w: 200, h: 120, rotation: 0 }, fill: '#e0457b' })), false);
    window.__collage.store.temporal.getState().clear();
  });
  await wait(300);
  const list = page.locator('.ly');
  const top = () => list.evaluate((e) => e.scrollTop);
  await list.evaluate((e) => (e.scrollTop = 0));
  const box = await list.boundingBox();
  // The last row wholly in sight, grabbed low, then nudged up.
  const lowest = await list.locator('li').evaluateAll((els, edge) => els.filter((e) => e.getBoundingClientRect().bottom <= edge + 0.5).at(-1).dataset.id, box.y + box.height);
  const low = await middle(grip(lowest));
  let ran;
  await swipe([low[0], low[1] + 14], [low[0], low[1] + 4], { steps: 2, hold: 800, before: async () => (ran = await top()) });
  ok(ran === 0 && (await state()).past === 0, 'a row near the bottom nudged up does not scroll down', [ran, (await state()).past]);
  // A row at the very top of the list, nudged down.
  const near = (await rows())[4];
  await row(near).evaluate((li) => (li.parentElement.scrollTop += li.getBoundingClientRect().top - li.parentElement.getBoundingClientRect().top));
  const from = await top();
  const high = await middle(grip(near));
  await swipe(high, [high[0], high[1] + 10], { steps: 2, hold: 800, before: async () => (ran = await top()) });
  ok(from > 100 && ran === from, 'and one near the top nudged down does not scroll up', [from, ran]);

  // Names written right to left.
  await page.evaluate(() => window.__collage.store.getState().updateElement('words', { text: 'שלום עולם! (123)' }));
  await row('words').scrollIntoViewIfNeeded(); await wait(300);
  ok(await row('words').locator('.ly-name').evaluate((e) => e.getAttribute('dir') === 'auto' && getComputedStyle(e).direction === 'rtl'), 'a Hebrew name reads right to left');
  await shot('ly-rtl');
  await t.page.context().close();
}

/** Count how often each row's small picture is drawn again, with 40 items listed. */
async function redraws(browser) {
  const t = await open(browser, 'make', {
    init: () => {
      window.__drawn = [];
      const walk = (f) => {
        if (!f) return;
        const p = f.memoizedProps;
        if (f.tag === 15 && p && 'el' in p && 'slide' in p && 'background' in p && (!f.alternate || f.flags & 1)) window.__drawn.push(p.el.id);
        // A subtree React did not touch keeps the same children.
        if (!f.alternate || f.child !== f.alternate.child) for (let c = f.child; c; c = c.sibling) walk(c);
      };
      window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject: () => 1, checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot: (_, root) => walk(root.current) };
    },
  });
  const { page, wait, state, rows, row, layers, shot } = t;
  await page.setInputFiles('[data-testid="photo-input"]', await photo(page, '#c8577a'));
  await page.waitForFunction(() => window.__collage.store.getState().doc.elements.length === 1);
  await page.evaluate(() => {
    const s = window.__collage.store.getState(), p = s.doc.elements[0];
    s.commitBox(p.id, { x: 100, y: 100, w: 700, h: 900 });
    s.addElements([
      { id: 'under', kind: 'shape', shape: 'ellipse', box: { x: 200, y: 200, w: 200, h: 200, rotation: 0 }, fill: '#2747ff' },
      { id: 'over', kind: 'shape', shape: 'ellipse', box: { x: 150, y: 150, w: 300, h: 300, rotation: 0 }, fill: '#e0457b' },
      { id: 'words', kind: 'text', text: 'Golden hour', box: { x: 90, y: 1150, w: 800, h: 110, rotation: 0 }, size: 90, color: '#ffffff', align: 'left', font: { family: 'Instrument Serif', weight: 400, style: 'normal' } },
      ...Array.from({ length: 36 }, (_, i) => ({ id: 'n' + i, kind: 'shape', shape: 'rect', box: { x: 600 + (i % 6) * 60, y: 1000 + Math.floor(i / 6) * 40, w: 40, h: 30, rotation: 0 }, fill: '#7a8f6a' })),
    ], false);
    s.select(null);
  });
  await wait(300);
  await layers().tap(); await wait(1200);
  ok((await rows()).length === 40, 'forty items listed', (await rows()).length);
  const id = (await state()).ids[0];
  const pic = () => row(id).locator('canvas').evaluate((c) => c.toDataURL());
  const run = async (what, change, want) => {
    await page.evaluate(() => (window.__drawn = []));
    await change(); await wait(900);
    const drawn = await page.evaluate(() => window.__drawn);
    ok(drawn.join() === want, `${what}: ${drawn.length} of 40 small pictures drawn again`, drawn.slice(0, 6));
  };
  const act = (f) => () => page.evaluate(f, id);
  let was = await pic();
  await run('a film look', act((id) => window.__collage.store.getState().setLook([id], 'sunburn')), id);
  ok(await pic() !== was, 'and its picture shows it');
  was = await pic();
  await run('a crop', act((id) => window.__collage.store.getState().commitFit(id, { zoom: 2, offsetX: 0.2, offsetY: -0.2, rotation: 0 })), id);
  ok(await pic() !== was, 'and its picture follows');
  await run('new text', act(() => window.__collage.store.getState().updateElement('words', { text: 'Blue hour' })), 'words');
  await run('a new colour', act(() => window.__collage.store.getState().updateElement('words', { color: '#e0457b' })), 'words');
  await run('selecting', act(() => window.__collage.store.getState().select('under')), '');

  // The export draws the order the list shows.
  const centre = () => page.evaluate(async () => {
    const c = window.__collage, { doc, fills } = c.store.getState();
    const { slides } = await c.exportSlides({ doc, fills, slideWidthPx: 1080, slides: [0] });
    const image = await createImageBitmap(slides[0].blob), g = new OffscreenCanvas(image.width, image.height).getContext('2d');
    g.drawImage(image, 0, 0);
    return [...g.getImageData(300, 300, 1, 1).data.slice(0, 3)];
  });
  const hidden = await centre();
  await row('under').scrollIntoViewIfNeeded();
  await run('a move', () => page.getByRole('button', { name: 'Move forward' }).tap(), '');
  const shown = await centre();
  ok(hidden[0] > 150 && hidden[2] < 180 && shown[2] > 200 && shown[0] < 100, 'the export draws the new order', [hidden, shown]);
  await shot('ly-forty');
  await t.page.context().close();
}

/** A mouse and a keyboard on a wide screen, with less motion asked for. */
async function desktop(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
  await page.goto(`${BASE}?debug#/make`);
  await page.getByRole('button', { name: /Start with/ }).click();
  await page.waitForSelector('canvas'); await page.waitForTimeout(500);
  await items(page); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Layers', exact: true }).click(); await page.waitForTimeout(400);
  // A wide screen shows several slides: list the first.
  await page.evaluate(() => window.__collage.store.getState().setLayersSlide(0)); await page.waitForTimeout(300);
  const rows = () => page.locator('.ly li').evaluateAll((els) => els.map((e) => e.dataset.id));
  const grip = await page.locator('.ly li[data-id="band"] .ly-grip').boundingBox();
  const to = await page.locator('.ly li[data-id="words"]').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2, to.y + 6, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(300);
  ok((await rows()).join() === 'band,words,over,under', 'a mouse drags a row by its grip', await rows());
  // With less motion, an item comes into view at once.
  await page.locator('.ly li[data-id="words"] .ly-row').scrollIntoViewIfNeeded();
  await watch(page);
  await page.locator('.ly li[data-id="words"] .ly-row').click(); await page.waitForTimeout(1200);
  const steps = new Set((await watched(page)).map((p) => p.join()));
  ok(steps.size === 2, 'with less motion the canvas jumps to the item, with no glide', steps.size);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.locator('.ly-panel').count() === 0, 'Escape closes the list');
  await context.close();
}

async function template(browser) {
  const t = await open(browser, 'new/film-strips-2');
  const { page, wait, state, rows, row, layers, shot } = t;
  let picked = 0;
  page.on('filechooser', () => picked++);
  ok(await layers().count() === 0, 'a template has no Layers button until something is added');
  await page.evaluate(() => { window.__collage.store.getState().addElements([{ kind: 'shape', id: 'mine', shape: 'rect', fill: '#e0457b', box: { x: 300, y: 300, w: 300, h: 300, rotation: 0 } }], false); });
  await layers().tap(); await wait(500);
  const listed = await page.evaluate(() => { const d = window.__collage.store.getState().doc; return [...document.querySelectorAll('.ly li')].map((li) => { const e = d.elements.find((x) => x.id === li.dataset.id); return `${e.added ? 'added ' : ''}${e.kind}${li.querySelector('.ly-grip') ? ' grip' : ''}`; }); });
  ok(listed[0] === 'added shape grip' && listed.length > 1 && listed.slice(1).every((k) => k === 'photoFrame'), 'then it lists additions and frames, no lettering, with a grip only on the addition', listed);
  const order = (await state()).ids.join();
  await row('photo1').locator('.ly-row').scrollIntoViewIfNeeded(); await row('photo1').locator('.ly-row').tap(); await wait(400);
  ok((await state()).selected === 'photo1' && picked === 0 && (await state()).ids.join() === order, 'tapping an empty frame selects it, without opening the picker');
  ok((await row('photo1').textContent()).includes('Empty frame'), 'named as an empty frame');
  await shot('ly-template');
  await page.evaluate(() => { const g = window.__collage.store.getState(); g.addElements([{ kind: 'text', id: 'words', text: 'Mine', size: 80, color: '#ffffff', align: 'left', font: { family: 'Inter', weight: 700, style: 'normal' }, box: { x: 100, y: 700, w: 500, h: 100, rotation: 0 } }], false); g.select(null); });
  await wait(300);
  await row('words').locator('.ly-row').scrollIntoViewIfNeeded(); await row('words').locator('.ly-row').tap(); await wait(400);
  ok((await state()).selected === 'words' && await page.locator('.ly-panel').count() === 1 && await page.getByRole('button', { name: 'Edit text' }).count() === 1, 'a text row brings its tools, and the list stays');
  ok((await rows()).includes('words'), 'your words are listed');
  await shot('ly-template-text');
  await t.page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  for (const f of [freeform, moving, long, redraws, desktop, template]) await f(browser).catch((e) => ok(false, `${f.name} stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();

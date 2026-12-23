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

async function open(browser, path, { scheme = 'light' } = {}) {
  const page = await (await browser.newContext({ ...devices['Pixel 7'], colorScheme: scheme, serviceWorkers: 'block' })).newPage();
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
  return { page, wait, touch, swipe, state, rows, row, grip, middle, layers, panel, shot };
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
  ok((await page.locator('.ly-panel [role=status]').textContent()) === 'Ellipse, 2 of 4', 'the move is announced', await page.locator('.ly-panel [role=status]').textContent());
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
  const at = () => page.evaluate(() => { const s = window.Konva.stages.at(-1), b = window.__collage.store.getState().doc.elements.find((e) => e.id === 'words').box, top = s.container().getBoundingClientRect().top; return { y: s.y(), x: s.x(), bottom: top + s.y() + (b.y + b.h) * s.scaleX() }; });
  const fitted = await at();
  await layers().tap(); await wait(400);
  const low = (await panel().boundingBox()).y;
  await row('words').locator('.ly-row').tap(); await wait(600);
  const shown = await at();
  ok(fitted.bottom > low && shown.bottom <= low, 'at 640 high the covered item moves above the panel', [fitted, shown, low]);
  await shot('ly-640');
  await layers().tap(); await wait(400);
  const back = await at();
  ok(Math.abs(back.y - fitted.y) < 1 && Math.abs(back.x - fitted.x) < 1, 'and the view goes back when it closes', [fitted, back]);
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

async function template(browser) {
  const t = await open(browser, 'new/film-strips-2');
  const { page, wait, state, rows, row, layers, shot } = t;
  let picked = 0;
  page.on('filechooser', () => picked++);
  await layers().tap(); await wait(500);
  const kinds = await page.evaluate(() => { const d = window.__collage.store.getState().doc; return [...document.querySelectorAll('.ly li')].map((li) => d.elements.find((e) => e.id === li.dataset.id).kind); });
  ok(kinds.length > 10 && !kinds.includes('shape'), `a template lists frames and words, no shapes (${kinds.length})`);
  ok(await page.locator('.ly-grip, .ly-panel [aria-label^="Move"]').count() === 0, 'and has no grips or arrows');
  const order = (await state()).ids.join();
  await row('photo1').locator('.ly-row').scrollIntoViewIfNeeded(); await row('photo1').locator('.ly-row').tap(); await wait(400);
  ok((await state()).selected === 'photo1' && picked === 0 && (await state()).ids.join() === order, 'tapping an empty frame selects it, without opening the picker');
  ok((await row('photo1').textContent()).includes('Empty frame'), 'named as an empty frame');
  await shot('ly-template');
  const text = (await rows()).find((id) => id.startsWith('a'));
  await row(text).locator('.ly-row').scrollIntoViewIfNeeded(); await row(text).locator('.ly-row').tap(); await wait(400);
  ok((await state()).selected === text && await page.locator('.ly-panel').count() === 1 && await page.getByRole('button', { name: 'Edit text' }).count() === 1, 'a text row brings its tools, and the list stays');
  await shot('ly-template-text');
  await t.page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  for (const f of [freeform, long, template]) await f(browser).catch((e) => ok(false, `${f.name} stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();

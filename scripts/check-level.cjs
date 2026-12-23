// Browser check for keeping photos and items level (PLAN.md §5.3): real two-finger
// touches in a template and in "Make your own", and the Straighten slider.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-level.cjs
// BASE sets the app URL. SHOTS saves screenshots to that folder.
const { chromium, devices } = require('playwright');
const B = process.env.BASE ?? 'http://localhost:4173/';
let bad = 0;
const ok = (c, n, x = '') => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' ' + JSON.stringify(x)}`); };
const near = (a, b, t = 1) => Math.abs(a - b) <= t;

async function open(b, url) {
  const p = await (await b.newContext({ ...devices['Pixel 7'], colorScheme: 'light', serviceWorkers: 'block' })).newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => ok(false, 'page error', e.message));
  await p.addInitScript(() => { window.buzzes = 0; navigator.vibrate = () => ++window.buzzes; });
  await p.goto(`${B}?debug#/${url}`);
  if (url === 'make') await p.getByRole('button', { name: /Start with/ }).tap();
  await p.waitForURL(/#\/p\//);
  await p.waitForSelector('canvas');
  await p.waitForTimeout(600);
  const c = await p.context().newCDPSession(p);
  const touch = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  /** Two fingers around a point, turned through the listed angles, optionally spreading. */
  const turn = async (at, angles, { spread = 1, r = 70, hold } = {}) => {
    const pts = (deg, k) => [0, 180].map((o) => [at[0] + Math.cos((deg + o) * Math.PI / 180) * r * k, at[1] + Math.sin((deg + o) * Math.PI / 180) * r * k]);
    await touch('touchStart', [pts(0, 1)[0]]);
    await touch('touchStart', pts(0, 1));
    let from = 0;
    for (const to of angles) {
      for (let i = 1; i <= 12; i++) await touch('touchMove', pts(from + ((to - from) * i) / 12, 1 + ((spread - 1) * i) / 12));
      from = to;
    }
    await p.waitForTimeout(80); // the last move is drawn on the next frame
    const seen = await grid();
    if (hold) await hold();
    await touch('touchEnd', []);
    await p.waitForTimeout(200);
    return seen;
  };
  const grid = () => p.evaluate(() => {
    const g = window.Konva.stages.at(-1).findOne('.turn-angle');
    if (!g) return null;
    const r = g.getClientRect();
    return { text: g.findOne('Text').text(), on: r.x >= 0 && r.y >= 0 && r.x + r.width <= innerWidth };
  });
  const state = () => p.evaluate(() => {
    const s = window.__collage.store, { doc, fills } = s.getState();
    return { doc, fills, past: s.temporal.getState().pastStates.length, buzzes: window.buzzes };
  });
  const at = (x, y) => p.evaluate(([x, y]) => {
    const s = window.Konva.stages.at(-1), r = s.container().getBoundingClientRect();
    return [r.left + s.x() + x * s.scaleX(), r.top + s.y() + y * s.scaleX()];
  }, [x, y]);
  const shot = (n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
  return { p, touch, turn, grid, state, at, shot };
}
const photo = (p) => p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 1200;
  const x = c.getContext('2d'); x.fillStyle = '#8fc3dc'; x.fillRect(0, 0, 1600, 1200); x.fillStyle = '#1e6f7c'; x.fillRect(0, 700, 1600, 500);
  return c.toDataURL('image/jpeg').split(',')[1];
}).then((s) => ({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(s, 'base64') }));
const sel = (p, id) => p.evaluate((id) => window.__collage.store.getState().select(id), id);

async function template(b) {
  const t = await open(b, 'new/weekend-cover-1');
  const { p } = t;
  await p.setInputFiles('[data-testid="photo-input"]', [await photo(p)]);
  await p.waitForFunction(() => Object.keys(window.__collage.store.getState().fills).length === 1);
  await sel(p, 'photo');
  await p.waitForTimeout(500);
  const c = await t.at(540, 800);
  const fill = async () => (await t.state()).fills.photo;
  const set = (rotation) => p.evaluate((r) => { const s = window.__collage.store.getState(); s.commitFill('photo', { ...s.fills.photo, rotation: r }); }, rotation);

  let g = await t.turn(c, [4], { spread: 1.5 });
  let f = await fill();
  ok(f.rotation === 0 && f.zoom > 1.3 && !g, 'template: a zoom that twists 4 degrees stays level, no grid', [f, g]);
  await set(1.5);
  await t.turn(c, [-4], { spread: 1.1 });
  ok((await fill()).rotation === 1.5, 'a small correction survives a zoom', await fill());
  await set(0);
  let s0 = await t.state();
  g = await t.turn(c, [20], { hold: () => t.shot('level-turn') });
  f = await fill();
  ok(near(f.rotation, 18) && g?.text === '18°' && g.on, 'turning on purpose shows the angle', [f, g]);
  let s = await t.state();
  ok(s.past === s0.past + 1 && s.buzzes === s0.buzzes && !(await t.grid()), 'one undo step, no buzz, and the grid goes away', [s.past, s0.past, s.buzzes]);
  s0 = s;
  g = await t.turn(c, [-19], { hold: () => t.shot('level-caught') });
  s = await t.state();
  ok(s.fills.photo.rotation === 0 && g?.text === 'Level' && s.buzzes === s0.buzzes + 1, 'turning back catches at exactly level, with one buzz', [s.fills.photo, g, s.buzzes - s0.buzzes]);

  await p.getByRole('button', { name: 'Crop photo' }).tap();
  await p.waitForTimeout(400);
  const box = await p.getByLabel('Straighten', { exact: true }).boundingBox();
  const y = box.y + box.height / 2, mid = box.x + box.width / 2;
  s0 = await t.state();
  await t.touch('touchStart', [[mid, y]]);
  for (let i = 1; i <= 8; i++) await t.touch('touchMove', [[mid + i * 6, y]]);
  g = await t.grid();
  const tilted = (await fill()).rotation;
  await t.shot('level-slider');
  for (let i = 8; i >= 0; i--) await t.touch('touchMove', [[mid + i * 6 + 1, y]]);
  const back = await t.grid();
  await t.touch('touchEnd', []);
  await p.waitForTimeout(150);
  s = await t.state();
  ok(tilted > 5 && g?.text === `${tilted}°` && back?.text === 'Level' && s.fills.photo.rotation === 0 && !(await t.grid()), 'the Straighten slider shows the grid and catches at level', [tilted, g, back, s.fills.photo]);
  ok(s.buzzes === s0.buzzes + 1, '...with one buzz', s.buzzes - s0.buzzes);
  await p.getByLabel('Straighten', { exact: true }).focus();
  await p.keyboard.press('ArrowRight');
  ok((await fill()).rotation === 0.5, 'arrow keys still make half-degree steps', await fill());
  const field = p.getByLabel('Straighten value');
  ok(await field.inputValue() === '0.5°', 'and the field shows the half degree', await field.inputValue());
}

async function freeform(b) {
  const t = await open(b, 'make');
  const { p } = t;
  await p.evaluate(() => {
    const s = window.__collage.store.getState();
    s.addElements([{ kind: 'shape', id: 'box', shape: 'rect', fill: '#d0633f', box: { x: 340, y: 420, w: 400, h: 300, rotation: 0 } }, { kind: 'shape', id: 'small', shape: 'rect', fill: '#26443a', box: { x: 500, y: 900, w: 80, h: 80, rotation: 0 } }]);
  });
  await sel(p, 'box');
  await p.waitForTimeout(300);
  const c = await t.at(540, 800);
  const el = async (id) => (await t.state()).doc.elements.find((e) => e.id === id).box;
  let g = await t.turn(c, [4], { spread: 1.3 });
  let e = await el('box');
  ok(e.rotation === 0 && e.w > 480 && !g, 'make your own: resizing an item keeps it level', [e, g]);
  g = await t.turn(c, [25], { hold: () => t.shot('level-item') });
  ok(near((await el('box')).rotation, 23) && g?.text === '23°', 'turning an item shows the angle', [await el('box'), g]);
  g = await t.turn(c, [-24]);
  ok((await el('box')).rotation === 0 && g?.text === 'Level', 'and it catches at level', [await el('box'), g]);
  await sel(p, 'small');
  await p.waitForTimeout(200);
  g = await t.turn(c, [92], { hold: () => t.shot('level-small') });
  ok((await el('small')).rotation === 90 && g?.text === '90°' && g.on, 'a small item catches at a quarter turn', [await el('small'), g]);

  // The rotate handle.
  await sel(p, 'box');
  await p.waitForTimeout(200);
  const h = await p.evaluate(() => {
    const s = window.Konva.stages.at(-1), r = s.container().getBoundingClientRect(), a = s.findOne('.rotater').getAbsolutePosition();
    return [r.left + a.x, r.top + a.y];
  });
  await t.touch('touchStart', [h]);
  for (let i = 1; i <= 8; i++) await t.touch('touchMove', [[h[0] + i * 10, h[1] + i * 3]]);
  g = await t.grid();
  await t.touch('touchEnd', []);
  await p.waitForTimeout(150);
  e = await el('box');
  ok(e.rotation > 5 && g?.text === `${Math.round(e.rotation)}°` && !(await t.grid()), 'the rotate handle shows the same grid', [e, g]);

  // Cropping a photo.
  await p.setInputFiles('[data-testid="photo-input"]', [await photo(p)]);
  await p.waitForFunction(() => window.__collage.store.getState().doc.elements.some((e) => e.kind === 'photo'));
  const id = await p.evaluate(() => { const s = window.__collage.store.getState(), id = s.doc.elements.find((e) => e.kind === 'photo').id; s.select(id); s.setCropId(id); return id; });
  await p.waitForTimeout(700);
  const b1 = (await t.state()).doc.elements.find((x) => x.id === id).box;
  const m = await t.at(b1.x + b1.w / 2, b1.y + b1.h / 2);
  const fit = async () => (await t.state()).doc.elements.find((x) => x.id === id).fit;
  await t.turn(m, [4], { spread: 1.4, r: 45 });
  const f1 = await fit();
  g = await t.turn(m, [15], { r: 45, hold: () => t.shot('level-crop') });
  ok(f1.rotation === 0 && f1.zoom > 1.2 && near((await fit()).rotation, 13) && g?.text === '13°' && g.on, 'cropping: a zoom stays level, a turn shows the angle', [f1, await fit(), g]);
}

(async () => {
  const b = await chromium.launch();
  await Promise.all([template, freeform].map((f) => f(b).catch((e) => ok(false, f.name, e.message.slice(0, 300)))));
  await b.close();
  console.log(bad ? `${bad} failed` : 'All good');
  process.exit(bad ? 1 : 0);
})();

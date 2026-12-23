// Browser check for saving, sending and opening templates, on a Pixel 7 screen.
//   npm run build && npm run preview     (in another terminal)
//   node scripts/check-saving.cjs        (needs Playwright with Chromium)
// BASE sets the app URL; SHOTS=dir saves screenshots.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
let failed = 0;
const ok = (c, m, got) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}${c ? '' : ` (${JSON.stringify(got)})`}`); };
const sample = (n) => ({ name: `${n}.webp`, mimeType: 'image/webp', buffer: fs.readFileSync(path.join(__dirname, '../templates/samples', `${n}.webp`)) });
const SECRET = 'GPS-51.5007N-0.1246W';
const DATE = '2024:03:09 18:20:05';

/** A JPEG as a camera writes one: the date it was taken, and more that must never travel. */
async function cameraPhoto(page) {
  const plain = Buffer.from(await page.evaluate(async () => {
    const c = new OffscreenCanvas(900, 600);
    const g = c.getContext('2d');
    g.fillStyle = '#2a7d4f'; g.fillRect(0, 0, 900, 600);
    g.fillStyle = '#f5d000'; g.beginPath(); g.arc(450, 300, 160, 0, 7); g.fill();
    return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer())];
  }));
  const tiff = Buffer.alloc(64);
  tiff.write('MM', 0); tiff.writeUInt16BE(42, 2); tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8); tiff.writeUInt16BE(0x8769, 10); tiff.writeUInt16BE(4, 12); tiff.writeUInt32BE(1, 14); tiff.writeUInt32BE(26, 18);
  tiff.writeUInt16BE(1, 26); tiff.writeUInt16BE(0x9003, 28); tiff.writeUInt16BE(2, 30); tiff.writeUInt32BE(20, 32); tiff.writeUInt32BE(44, 36);
  tiff.write(DATE + '\0', 44);
  const body = Buffer.concat([Buffer.from('Exif\0\0'), tiff, Buffer.from(SECRET)]);
  const head = Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]);
  return { name: 'camera.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([plain.subarray(0, 2), head, body, plain.subarray(2)]) };
}

async function open(browser, { scheme = 'light', width = 412 } = {}) {
  const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width, height: 839 }, colorScheme: scheme, acceptDownloads: true });
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
  const wait = (ms = 400) => p.waitForTimeout(ms);
  const go = async (hash) => { await p.goto(new URL(`?debug#${hash}`, BASE).href); await wait(); };
  const editor = async (hash) => { await go(hash); await p.waitForURL(/#\/p\//); await p.waitForSelector('canvas'); await wait(700); };
  const state = () => p.evaluate(() => { const g = window.__collage.store.getState(); return { doc: g.doc, fills: g.fills, sel: g.selectedId, meta: g.meta }; });
  const rows = (table) => p.evaluate((t) => window.__collage.db[t].toArray().then((a) => a.map((r) => (t === 'photos' ? { id: r.id } : r))), table);
  const fill = async (files) => {
    await p.setInputFiles('[data-testid="photo-input"]', files);
    await wait(300);
    await p.waitForFunction(() => !/Adding/.test(document.querySelector('.toast')?.textContent ?? ''));
    await wait(600);
  };
  const shot = (n) => OUT && p.screenshot({ path: `${OUT}/s-${n}-${scheme}-${width}.png` });
  const openSheet = async () => {
    await p.getByRole('button', { name: 'Settings', exact: true }).tap();
    await p.getByRole('button', { name: 'Save as template' }).tap();
    await p.waitForSelector('.tpl-sheet img');
    await wait(600);
  };
  const picker = async (files) => { await p.setInputFiles('[data-testid="template-input"]', files); await wait(900); };
  /** The button over the camera's photo, in the save sheet. */
  const camera = async () => {
    const id = await p.evaluate(async () => {
      const { db, store } = window.__collage;
      const first = (await db.photos.orderBy(':id').toArray()).find((x) => x.original.type === 'image/jpeg').id;
      const { doc, fills } = store.getState();
      return doc.elements.find((e) => (fills[e.id]?.blobId ?? e.blobId) === first).id;
    });
    return p.locator(`button.tpl-keep[data-id="${id}"]`);
  };
  const close = () => context.close();
  return { p, context, wait, go, editor, state, rows, fill, shot, openSheet, camera, picker, close };
}

/** Every control of an open sheet is whole on the screen and big enough to tap. */
const fits = (p) => p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const bad = [...d.querySelectorAll('button, input')].filter((e) => {
    const r = e.getBoundingClientRect();
    return !e.closest('.tpl-scroll') && (r.height < 44 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight);
  }).map((e) => e.textContent || e.getAttribute('aria-label'));
  return { bad, wide: d.scrollWidth > d.clientWidth, low: d.getBoundingClientRect().bottom <= innerHeight + 1 };
});

async function saving(browser, scheme, width) {
  const t = await open(browser, { scheme, width });
  const { p, wait, state, rows, fill, shot, openSheet, camera } = t;
  await t.editor('/new/prints-on-a-view-3');
  await fill([await cameraPhoto(p), sample('rome'), sample('juice'), sample('dunes')]);
  await openSheet();
  ok((await p.evaluate(() => document.activeElement.tagName)) === 'H2', 'the name is filled in and the keyboard stays down', await p.evaluate(() => document.activeElement.tagName));
  ok((await p.getByLabel('Template name').inputValue()) === 'Prints on a view', 'with the name of the project', await p.getByLabel('Template name').inputValue());
  ok((await p.locator('button.tpl-keep').count()) === 4, 'each photo of yours can be tapped');
  const buttons = () => p.locator('.tpl-sheet > .btn').allInnerTexts();
  ok((await buttons()).join() === 'Save template', 'a first save has one button', await buttons());
  let f = await fits(p);
  ok(!f.bad.length && !f.wide && f.low, `the sheet fits at ${width}px`, f);
  await shot('save-none');
  const before = await p.locator('.tpl-pic img').getAttribute('src');
  await (await camera()).tap();
  await wait(800);
  ok((await p.locator('button.tpl-keep[aria-pressed="true"]').count()) === 1, 'a tap keeps one');
  ok((await p.locator('.tpl-pic img').getAttribute('src')) !== before, 'and draws it at full strength');
  await shot('save');

  // A full phone: nothing saved, the sheet stays and says so.
  await p.evaluate(() => {
    window.__put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) { if (this.name === 'templates') throw new DOMException('full', 'QuotaExceededError'); return window.__put.apply(this, a); };
  });
  await p.getByRole('button', { name: 'Save template' }).tap();
  await wait();
  ok((await p.getByRole('alert').innerText()) === "Couldn't save. The phone may be out of space." && (await rows('templates')).length === 0, 'a full phone says so and keeps the sheet');
  await shot('save-full');
  await p.evaluate(() => { IDBObjectStore.prototype.put = window.__put; });

  // Two quick taps save one.
  const button = await p.getByRole('button', { name: 'Save template' }).boundingBox();
  const mid = [button.x + button.width / 2, button.y + button.height / 2];
  await p.evaluate(() => { const b = [...document.querySelectorAll('.tpl-sheet button')].find((e) => e.textContent === 'Save template'); b.click(); b.click(); });
  await wait(900);
  let saved = await rows('templates');
  ok(saved.length === 1 && Object.keys(saved[0].kept ?? {}).length === 1 && (await p.locator('dialog[open]').count()) === 0 && mid.length === 2, 'two quick taps on Save make one template, with the one photo', saved.length);
  ok((await p.locator('.toast').innerText()) === 'Saved to Templates.', 'and it says where it went');
  const first = saved[0];

  // Saving again from the same carousel.
  await openSheet();
  ok((await buttons()).join('|') === 'Save as new|Replace “Prints on a view”', 'saving again offers a new one first, then Replace by name', await buttons());
  ok((await p.getByLabel('Template name').inputValue()) === 'Prints on a view 2', 'with a free name', await p.getByLabel('Template name').inputValue());
  f = await fits(p);
  ok(!f.bad.length && !f.wide, 'both buttons fit', f);
  ok((await (await camera()).getAttribute('aria-pressed')) === 'true' && (await p.locator('button.tpl-keep[aria-pressed="true"]').count()) === 1, 'the photo you kept is still ticked');
  await shot('save-again');
  const warning = () => p.locator('#tpl-lost').allInnerTexts();
  ok((await warning()).length === 0, 'no warning while it is ticked');
  await (await camera()).tap();
  ok((await warning()).join() === 'The 1 photo kept before will be left out if you replace.', 'unticked, Replace says what it would leave out', await warning());
  await shot('save-drop');
  await (await camera()).tap();
  await p.getByRole('button', { name: /^Replace/ }).tap();
  await wait(900);
  saved = await rows('templates');
  ok(saved.length === 1 && saved[0].id === first.id && saved[0].name === first.name && saved[0].createdAt === first.createdAt && JSON.stringify(saved[0].kept) === JSON.stringify(first.kept), 'Replace keeps its name, its place and the kept photo', saved);
  await openSheet();
  await p.getByRole('button', { name: 'Save as new' }).tap();
  await wait(900);
  saved = await rows('templates');
  ok(saved.length === 2 && saved.some((x) => x.name === 'Prints on a view 2' && x.kept), 'Save as new makes a second', saved.map((x) => x.name));

  // Once the template is deleted elsewhere, Replace is not offered.
  const { meta } = await state();
  const gone = await p.evaluate(async (id) => { const t = await window.__collage.db.templates.get(id); await window.__collage.db.templates.delete(id); return t; }, meta.savedTemplateId);
  await openSheet();
  ok((await buttons()).join() === 'Save template', 'no Replace for a template that is gone', await buttons());
  await p.keyboard.press('Escape');
  await wait();
  await p.evaluate((x) => window.__collage.db.templates.put(x), gone);
  return { t };
}

async function sending(browser, scheme) {
  const { t } = await saving(browser, scheme, 412);
  const { p, wait, rows, shot, picker, state } = t;
  await p.evaluate(async () => {
    const all = await window.__collage.db.templates.toArray();
    const a = all.find((x) => x.name === 'Prints on a view 2');
    await window.__collage.db.templates.bulkDelete(all.filter((x) => x !== a).map((x) => x.id));
    // The one left keeps the camera's photo and stamps it.
    a.elements.filter((e) => a.kept?.[e.id]).forEach((e) => { e.stamp = true; });
    await window.__collage.db.templates.put(a);
  });
  // The carousel it came from goes, and clean-up runs on the home page: the kept photo stays.
  const kept = Object.values((await rows('templates'))[0].kept)[0].blobId;
  await p.evaluate(() => window.__collage.db.projects.clear());
  await t.go('/');
  await wait(1500);
  const photos = (await rows('photos')).map((x) => x.id);
  ok(photos.length === 1 && photos[0] === kept, 'clean-up keeps the photo a template holds, and only that', photos);

  await t.go('/templates');
  await p.waitForSelector('.template-card img');
  await wait(1200);
  ok((await p.locator('.template-group').allInnerTexts()).join() === 'Yours,Built in', 'yours come first', await p.locator('.template-group').allInnerTexts());
  ok(/4 photos/.test(await p.locator('.template-card small').first().innerText()), 'the card counts the frames to fill', await p.locator('.template-card small').first().innerText());
  await shot('yours');
  const menu = async (name) => { await p.getByRole('button', { name: `Rename, send or delete ${name}` }).tap(); await wait(500); };
  await menu('Prints on a view 2');
  ok((await p.locator('dialog .more-item').allInnerTexts()).join() === 'Rename,Send as a file,Delete', 'Rename, Send as a file, Delete', await p.locator('dialog .more-item').allInnerTexts());
  await shot('menu');
  await p.getByRole('button', { name: 'Rename', exact: true }).tap();
  await wait();
  await p.locator('.rename input').fill('Saturday market');
  await p.keyboard.press('Enter');
  await wait(900);
  ok((await rows('templates'))[0].name === 'Saturday market' && (await p.locator('.template-card strong').first().innerText()) === 'Saturday market', 'Rename renames it');

  await menu('Saturday market');
  await p.getByRole('button', { name: 'Send as a file' }).tap();
  await p.waitForSelector('.tpl-sheet img');
  await wait(900);
  ok((await p.locator('.tpl-goes li').allInnerTexts()).join('|').startsWith('1 photo you kept'), 'it says which photos go', await p.locator('.tpl-goes li').allInnerTexts());
  ok(/date stamp on a kept photo isn't sent/.test(await p.locator('.tpl-hint').first().innerText()), 'and that the stamp does not', await p.locator('.tpl-hint').first().innerText());
  ok((await p.locator('.tpl-sheet').innerText()).includes('Kept photos are sent whole, with any part you cropped off.'), 'and that a cropped photo goes whole');
  let f = await fits(p);
  ok(!f.bad.length && !f.wide, 'the send sheet fits', f);
  await shot('send');
  // Without sharing, it downloads.
  const [download] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save the file' }).tap()]);
  const file = fs.readFileSync(await download.path());
  ok(/^saturday-market-template-[\d-]+\.txt$/.test(download.suggestedFilename()), 'as a .txt named after it', download.suggestedFilename());
  const json = JSON.parse(file);
  const picture = Buffer.from(json.photos.p1.data, 'base64');
  const all = file.toString('latin1') + picture.toString('latin1');
  ok(!all.includes(SECRET) && !all.includes(DATE) && !/takenAt|Exif|EXIF|XMP|createdAt/.test(all), 'with no date, place or other hidden part of the photo', all.match(/takenAt|Exif|EXIF|XMP|createdAt|GPS/)?.[0]);
  ok(picture.toString('latin1', 0, 4) === 'RIFF' && picture.length > 100, 'and the picture itself');

  // Too much for another phone is said here, not found out there.
  const small = (await rows('templates'))[0];
  await p.evaluate((x) => window.__collage.db.templates.put({ ...x, id: 'u-heavy', name: 'Heavy', elements: [...x.elements, ...Array.from({ length: 200 }, (_, i) => ({ ...x.elements[0], id: `h${i}` }))] }), small);
  await t.go('/');
  await t.go('/templates');
  await p.waitForSelector('.template-card img');
  await menu('Heavy');
  await p.getByRole('button', { name: 'Send as a file' }).tap();
  await p.getByRole('alert').waitFor();
  ok((await p.getByRole('alert').innerText()) === 'This has too many items. Take some out, then save it again.' && await p.locator('dialog .btn-primary').isDisabled(), 'a template over a limit is not sent, and says why', await p.getByRole('alert').innerText());
  await p.keyboard.press('Escape');
  await p.evaluate(() => window.__collage.db.templates.delete('u-heavy'));
  await t.go('/');
  await t.go('/templates');
  await p.waitForSelector('.template-card img');

  // A long name keeps clear of the card's menu button.
  const covered = await p.evaluate(() => {
    const card = [...document.querySelectorAll('.template-card')].find((c) => c.querySelector('.tb-btn'));
    const [name, count] = [card.querySelector('strong'), card.querySelector('small')];
    const [was, b] = [name.textContent, card.querySelector('.tb-btn').getBoundingClientRect()];
    const out = [];
    for (const text of ['Saturday market with everyone', 'Saturday market with everyone we know and then some more', 'x'.repeat(80)]) {
      name.textContent = text;
      const r = card.querySelector('.tb-btn').getBoundingClientRect();
      for (const el of [name, count]) for (const line of el.getClientRects()) if (line.right > r.left + 1 && line.left < r.right && line.bottom > r.top + 1 && line.top < r.bottom) out.push([text.length, el.tagName]);
      if (document.documentElement.scrollWidth > innerWidth) out.push([text.length, 'wide']);
    }
    name.textContent = was;
    return out;
  });
  ok(covered.length === 0, 'the menu button covers no name or count', covered);

  // With sharing, the share sheet gets the file.
  await p.evaluate(() => {
    window.__shared = [];
    navigator.canShare = () => true;
    navigator.share = async (d) => { window.__shared.push(d.files.map((x) => [x.name, x.type])); };
  });
  await menu('Saturday market');
  await p.getByRole('button', { name: 'Send as a file' }).tap();
  await p.getByRole('button', { name: 'Send', exact: true }).tap();
  await wait();
  const shared = await p.evaluate(() => window.__shared);
  ok(JSON.stringify(shared) === JSON.stringify([[['saturday-market-template.txt', 'text/plain']]]), 'sharing hands over one text file', shared);

  // Opening files.
  const send = (name, text) => picker({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
  const said = () => p.locator('.templates [role="alert"]').innerText();
  const count = async () => [(await rows('templates')).length, (await rows('photos')).length];
  const had = await count();
  for (const [text, message] of [
    ['holiday notes', "This isn't a template file."],
    [JSON.stringify({ ...json, version: 9 }), 'Made by a newer version of the app.'],
    [JSON.stringify({ ...json, template: { ...json.template, slideCount: 99 } }), 'This file is damaged.'],
    [JSON.stringify({ ...json, photos: { p1: { data: Buffer.from('<svg/>').toString('base64') } } }), 'This file is damaged.'],
    ['x'.repeat(26 * 1024 * 1024), 'This file is too big.'],
  ]) {
    await send('bad.txt', text);
    ok((await said()) === message && (await p.locator('dialog[open]').count()) === 0, message, await said());
  }
  await shot('open-failed');
  await send('good.txt', file.toString());
  await p.waitForSelector('.tpl-sheet img');
  await wait(900);
  ok((await count()).join() === had.join(), 'nothing is stored before Add', await count());
  ok(/3 slides, 4 photos to add\. 1 photo comes with it\./.test(await p.locator('.tpl-sheet').innerText()), 'it says what it is', await p.locator('.tpl-sheet').innerText());
  f = await fits(p);
  ok(!f.bad.length && !f.wide, 'the received sheet fits', f);
  await shot('receive');
  await p.getByRole('button', { name: 'Cancel' }).tap();
  await wait();
  ok((await count()).join() === had.join(), 'Cancel stores nothing');
  await send('good.txt', file.toString());
  await p.waitForSelector('.tpl-sheet img');
  await p.evaluate(() => { const b = [...document.querySelectorAll('dialog button')].find((e) => e.textContent === 'Add to Templates'); b.click(); b.click(); });
  await wait(1200);
  ok((await count()).join() === [had[0] + 1, had[1] + 1].join() && (await p.locator('dialog[open]').count()) === 0, 'two taps on Add add it once', await count());
  const names = await p.locator('.template-card strong').allInnerTexts();
  ok(names[0] === 'Saturday market 2', 'it comes first, with a free name', names.slice(0, 3));
  await shot('yours-two');

  // A template opens like a built-in one.
  await p.locator('.template-card').first().locator('a').tap();
  await p.waitForURL(/#\/p\//);
  await p.waitForSelector('canvas');
  await wait(900);
  let s = await state();
  const frames = s.doc.elements.filter((e) => e.kind === 'photoFrame');
  ok(s.meta.mode === 'template' && Object.keys(s.fills).length === 1 && !s.doc.kept && frames.length === 5 && !s.doc.elements.some((e) => e.added), 'it starts with the kept photo in its frame and nothing loose', [s.fills, frames.length]);
  await shot('opened');
  const at = (id) => p.evaluate((id) => {
    const stage = window.Konva.stages.at(-1);
    const r = stage.findOne(`#${id}`).getClientRect();
    const c = stage.container().getBoundingClientRect();
    return [c.left + r.x + r.width / 2, c.top + r.y + r.height / 2];
  }, id);
  const chooser = p.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null);
  const empty = frames.find((e) => !s.fills[e.id] && e.box.w > 2000);
  // The backdrop: empty, and clear of the prints near its corner.
  await p.touchscreen.tap(50, 200);
  ok(!!(await chooser), 'an empty frame fills on a tap');
  // A swipe on one of its pieces moves along the slides, and the piece stays.
  const drag = async (from, to) => {
    const cdp = await t.context.newCDPSession(p);
    const point = (x, y) => ({ touchPoints: [{ x, y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', ...point(...from) });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', ...point(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait();
  };
  const x = () => p.evaluate(() => window.Konva.stages.at(-1).x());
  const [was, a] = [await x(), [300, 200]];
  await drag(a, [a[0] - 120, a[1]]);
  s = await state();
  ok((await x()) < was - 50 && JSON.stringify(s.doc.elements.find((e) => e.id === empty.id).box) === JSON.stringify(empty.box), 'a swipe on a saved piece scrolls and leaves it', [was, await x()]);
  await p.getByRole('button', { name: 'Add shape' }).tap();
  await p.getByRole('button', { name: 'Rounded' }).tap();
  await wait(600);
  s = await state();
  const added = s.doc.elements.at(-1);
  const b = await at(added.id);
  await drag(b, [b[0] + 50, b[1] - 30]);
  ok(added.added && (await state()).doc.elements.at(-1).box.x > added.box.x + 40, 'what is added next can move', [added.box, (await state()).doc.elements.at(-1).box]);

  // Delete asks first; then its photo goes once nothing else has it.
  await p.evaluate(() => window.__collage.db.projects.clear());
  await t.go('/templates');
  await p.waitForSelector('.template-card img');
  const before = await count();
  await menu('Saturday market 2');
  let asked = '';
  p.once('dialog', (d) => { asked = d.message(); void d.dismiss(); });
  await p.getByRole('button', { name: 'Delete', exact: true }).tap();
  await wait();
  ok(/can't be undone/.test(asked) && (await count()).join() === before.join(), 'Delete asks first', asked);
  await menu('Saturday market 2');
  p.once('dialog', (d) => d.accept());
  await p.getByRole('button', { name: 'Delete', exact: true }).tap();
  await wait(1500);
  ok((await count()).join() === [before[0] - 1, before[1] - 1].join(), 'deleted, its photo goes with it', [before, await count()]);
  // A kept photo that is gone from storage leaves its frame empty.
  await p.evaluate(async () => {
    const { db } = window.__collage;
    const one = (await db.templates.orderBy('createdAt').last());
    await db.photos.bulkDelete(Object.values(one.kept).map((f) => f.blobId));
    window.__gone = one.id;
  });
  const goneId = await p.evaluate(() => window.__gone);
  await t.editor(`/new/${goneId}`);
  await wait(900);
  s = await state();
  const words = await p.evaluate(() => window.Konva.stages.at(-1).find('Text').map((n) => n.text()));
  ok(Object.keys(s.fills).length === 0 && !words.includes('Loading…') && words.includes('+ Photo'), 'a lost photo leaves an empty frame, not a wait', [s.fills, words]);
  await t.close();
}

async function other(browser, scheme) {
  const t = await open(browser, { scheme, width: 384 });
  const { p, wait, shot, rows } = t;
  await t.go('/templates');
  await p.waitForSelector('.template-card img');
  ok((await p.locator('.template-group').count()) === 0, 'with none of yours, the page is as before');
  await p.getByRole('radio', { name: 'Yours' }).tap();
  ok(/None yet/.test(await p.locator('.templates section').innerText()) && (await p.getByRole('button', { name: 'Open a template file' }).count()) === 1, 'Yours says how to save one, and opens a file');
  await shot('none');
  // One saved before this update, additions marked, opens and looks the same.
  await p.evaluate(() => window.__collage.db.templates.put({
    schemaVersion: 1, id: 'u-old', name: 'Sunday lunch', tags: ['mine'], slideCount: 1, aspect: '4:5', createdAt: 1,
    background: { type: 'solid', color: '#22382b' },
    elements: [
      { kind: 'photoFrame', id: 'a', shape: 'rect', box: { x: 60, y: 260, w: 960, h: 600, rotation: 0 } },
      { kind: 'photoFrame', id: 'b', shape: 'rect', box: { x: 60, y: 900, w: 960, h: 380, rotation: 0 }, added: true },
      { kind: 'text', id: 't', text: 'Sunday lunch', box: { x: 60, y: 80, w: 960, h: 140, rotation: 0 }, size: 110, color: '#f3ecd9', align: 'center', font: { family: 'Fraunces', weight: 500, style: 'normal' } },
    ],
  }));
  await p.reload();
  await p.getByRole('radio', { name: 'Yours' }).tap();
  await p.waitForSelector('.template-card img');
  await wait(900);
  await shot('old');
  await p.locator('.template-card a').first().tap();
  await p.waitForSelector('canvas');
  await wait(900);
  const s = await t.state();
  ok(s.doc.elements.length === 3 && !s.doc.elements.some((e) => e.added), 'a template saved before opens, with every piece its own');
  // Twenty slides: the picture keeps its height and scrolls.
  await p.evaluate(() => { const g = window.__collage.store.getState(); for (let i = 0; i < 19; i++) g.addSlide(); });
  await t.openSheet();
  const pic = await p.evaluate(() => { const e = document.querySelector('.tpl-scroll'); return { h: e.querySelector('.tpl-pic').getBoundingClientRect().height, scrolls: e.scrollWidth > e.clientWidth, wide: document.querySelector('dialog').scrollWidth > document.querySelector('dialog').clientWidth }; });
  ok(pic.h >= 140 && pic.scrolls && !pic.wide, '20 slides scroll sideways in the picture', pic);
  ok((await p.locator('.tpl-hint').count()) === 0, 'no hint about photos when there are none');
  await shot('long');
  ok((await rows('templates')).length === 1, 'looking at the sheet saves nothing');
  await t.close();
}

(async () => {
  const browser = await chromium.launch();
  const run = (name, job) => job.catch((e) => ok(false, `${name} stopped: ${e.stack.split("\n").slice(0, 8).join(" ")}`));
  await Promise.all([
    run('light', sending(browser, 'light')),
    run('dark', sending(browser, 'dark')),
    run('small', saving(browser, 'light', 384).then(({ t }) => t.close())),
    run('other', other(browser, 'dark')),
  ]);
  await browser.close();
  console.log(failed ? `\n${failed} failed` : '\nAll passed');
  process.exit(failed ? 1 : 0);
})();

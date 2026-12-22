// Browser check for saving, photo placement, undo and closing menus, on a Pixel 7 screen.
//   npm run build && npm run preview     (in another terminal)
//   node scripts/check-editing.cjs       (needs Playwright with Chromium)
// BASE sets the app URL; SHOTS=dir saves screenshots.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
let failed = 0;
const ok = (c, m, got) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}${c ? '' : ` (${JSON.stringify(got)})`}`); };
const sample = (...n) => n.map((x) => ({ name: `${x}.webp`, mimeType: 'image/webp', buffer: fs.readFileSync(path.join(__dirname, '../templates/samples', `${x}.webp`)) }));
const bad = { name: 'bad.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') };

(async () => {
  const browser = await chromium.launch();
  const open = async (hash, colorScheme = 'light') => {
    const page = await (await browser.newContext({ ...devices['Pixel 7'], colorScheme })).newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
    await page.goto(new URL(`?debug#${hash}`, BASE).href);
    if (hash === '/make') await page.getByRole('button', { name: /Start with/ }).tap();
    await page.waitForURL(/#\/p\//); await page.waitForSelector('canvas'); await page.waitForTimeout(400);
    return page;
  };
  const state = (p) => p.evaluate(() => { const s = window.__collage.store, g = s.getState(); return { doc: g.doc, fills: g.fills, sel: g.selectedId, crop: g.cropId, typing: g.editingTextId, slide: g.viewSlide, steps: s.temporal.getState().pastStates.length }; });
  const projects = (p) => p.evaluate(() => window.__collage.db.projects.count());
  const pick = async (p, files) => { await p.setInputFiles('[data-testid="photo-input"]', files); await p.waitForFunction(() => /Adding/.test(document.querySelector('.toast')?.textContent ?? ''), null, { timeout: 1500 }).catch(() => {}); await p.waitForFunction(() => !/Adding/.test(document.querySelector('.toast')?.textContent ?? '')); await p.waitForTimeout(500); };
  const shot = (p, n) => OUT && p.screenshot({ path: `${OUT}/e-${n}.png` });

  const freeform = async () => {
    const p = await open('/make');
    ok((await projects(p)) === 0, 'an untouched new project is not saved');
    await p.reload(); await p.waitForSelector('canvas');
    ok(true, 'it survives a reload');
    await pick(p, sample('rome', 'juice', 'dunes'));
    let s = await state(p);
    ok(s.doc.elements.length === 3 && s.steps === 1, 'three photos are one undo step', s.steps);
    ok(s.sel === null && s.slide === 0, 'several photos leave nothing selected', s.sel);
    await p.reload(); await p.waitForSelector('canvas'); await p.waitForTimeout(300);
    ok((await state(p)).doc.elements.length === 3, 'photos are there after a reload');
    // Swipe to slide 3, add one: it goes there, selected.
    for (let i = 0; i < 2; i++) { await p.mouse.move(380, 300); await p.mouse.down(); await p.mouse.move(40, 300, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(150); }
    const at = (await state(p)).slide;
    await p.evaluate(() => window.__collage.store.getState().select(null)); // the drag may have started on a photo
    await pick(p, sample('pier'));
    s = await state(p); const el = s.doc.elements.at(-1);
    ok(at > 0 && Math.floor((el.box.x + el.box.w / 2) / 1080) === at && s.sel === el.id, `a photo goes to the slide on screen (${at + 1}), selected`, [at, el.box, s.sel]);
    await p.waitForTimeout(400); await shot(p, 'added');
    // Last change saved without waiting
    await p.getByRole('button', { name: 'Film' , exact: true }).tap(); await p.waitForTimeout(120);
    await p.reload(); await p.waitForSelector('canvas'); await p.waitForTimeout(300);
    ok((await state(p)).doc.elements.at(-1).look === 'film', 'a change made just before a reload is kept');
    // Escape / Back closes one thing at a time
    const id = el.id;
    await p.evaluate((i) => window.__collage.store.getState().select(i), id); await p.waitForTimeout(100);
    await p.getByRole('button', { name: 'More for this item' }).tap(); await p.waitForSelector('.dropup'); await p.waitForTimeout(350); await shot(p, 'more');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    s = await state(p); ok((await p.locator('.dropup').count()) === 0 && s.sel === id, 'Escape closes the menu and keeps the selection', s.sel);
    await p.getByRole('button', { name: 'Crop photo' }).tap(); await p.waitForSelector('.dropup'); await p.waitForTimeout(400); await shot(p, 'crop');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    s = await state(p); ok(!s.crop && s.sel === id, 'Escape closes the crop', s.crop);
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    ok((await state(p)).sel === null, 'then Escape clears the selection');
    await p.getByRole('button', { name: 'Project menu' }).tap(); await p.waitForSelector('.more-menu'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    ok((await p.locator('.more-menu').count()) === 0, 'Escape closes the project menu');
    await p.getByRole('button', { name: 'Background' }).tap(); await p.waitForTimeout(350); await shot(p, 'background');
    ok((await p.locator('.bg-chip.on').innerText()) === 'Black', 'the background menu marks the current one');
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Add shape' }).tap(); await p.waitForTimeout(350); await shot(p, 'shape');
    ok((await p.locator('.dropup .dropup-grab').count()) === 1, 'the shape menu has a handle');
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Add text' }).tap(); await p.waitForSelector('.text-edit'); await p.waitForTimeout(300); await shot(p, 'typing');
    await p.context().close();
  };

  const template = async () => {
    const p = await open('/new/this-or-that-2', 'dark');
    ok((await projects(p)) === 0, 'looking at a template saves nothing');
    const text = await p.evaluate(() => window.__collage.store.getState().doc.elements.find((e) => e.kind === 'text').id);
    await p.waitForTimeout(400);
    const edit = async () => { await p.evaluate((i) => window.__collage.store.getState().setEditingText(i), text); await p.waitForSelector('.text-edit'); return p.evaluate(() => { const t = document.querySelector('.text-edit'); return [t.selectionStart, t.selectionEnd, t.value.length]; }); };
    let r = await edit(); ok(r[0] === 0 && r[1] === r[2], 'sample words are selected, ready to replace', r);
    await p.keyboard.type('Mine'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    ok((await projects(p)) === 1, 'the first change saves the project');
    r = await edit(); ok(r[0] === r[1], 'your own words are not', r);
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__collage.store.getState().select(null));
    const frames = (await state(p)).doc.elements.filter((e) => e.kind === 'photoFrame').length;
    const names = ['rome', 'juice', 'dunes', 'pier'];
    await pick(p, [bad, ...sample(...Array.from({ length: frames }, (_, i) => names[i % 4]))]);
    const s = await state(p);
    ok(Object.keys(s.fills).length === frames, `an unreadable photo doesn't use up a frame (${frames} filled)`, Object.keys(s.fills).length);
    ok(/1 photo couldn't be read/.test(await p.locator('.toast').innerText()), 'and is reported');
    ok(s.sel === null, 'nothing is selected after filling several frames', s.sel);
    await shot(p, 'filled');
    const hint = await p.locator('.ab-hint-only').boundingBox(); const w = p.viewportSize().width;
    ok(Math.abs(hint.x + hint.width / 2 - w / 2) < 2, 'the hint is centred once every frame is full');
    await p.context().close();
  };
  await Promise.all([freeform(), template()]);
  await browser.close();
  console.log(failed ? `\n${failed} failed` : '\nAll passed');
  process.exit(failed ? 1 : 0);
})();

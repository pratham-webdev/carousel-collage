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
    await p.getByRole('button', { name: 'Film' , exact: true }).tap(); await p.getByRole('radio', { name: 'Reel' }).tap(); await p.waitForTimeout(120);
    await p.reload(); await p.waitForSelector('canvas'); await p.waitForTimeout(300);
    ok((await state(p)).doc.elements.at(-1).look === 'reel', 'a change made just before a reload is kept');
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
    await p.getByRole('button', { name: 'Settings' }).tap(); await p.waitForSelector('.more-menu'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    ok((await p.locator('.more-menu').count()) === 0, 'Escape closes Settings');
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
    const tools = await p.locator('.dock .tool span').allInnerTexts();
    ok(tools.join() === 'Photos,Text,Shape,Background', 'once every frame is full the tools are still there, with no count', tools);
    // Swap, then a look on every photo and off again
    const ids = s.doc.elements.filter((e) => e.kind === 'photoFrame').map((e) => e.id);
    const tapFrame = async (id) => { const c = await p.evaluate((i) => { const st = Konva.stages.at(-1), b = window.__collage.store.getState().doc.elements.find((e) => e.id === i).box, r = st.container().getBoundingClientRect(); return [r.x + st.x() + (b.x + b.w / 2) * st.scaleX(), r.y + st.y() + (b.y + b.h / 5) * st.scaleY()]; }, id); await p.touchscreen.tap(...c); await p.waitForTimeout(250); };
    await tapFrame(ids[0]);
    await p.getByRole('button', { name: 'Swap with another photo' }).tap(); await p.waitForTimeout(200); await shot(p, 'swap');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    ok((await p.getByText('Tap the photo to swap with').count()) === 0 && (await state(p)).sel === ids[0], 'Escape cancels a swap');
    await p.getByRole('button', { name: 'Swap with another photo' }).tap(); await tapFrame(ids[1]);
    let t = await state(p);
    ok(t.fills[ids[0]].blobId === s.fills[ids[1]].blobId && t.fills[ids[1]].blobId === s.fills[ids[0]].blobId && t.steps === s.steps + 1, 'two taps swap the photos, one undo step', t.fills);
    ok(t.sel === ids[1], 'the photo stays selected where it went', t.sel);
    const film = p.getByRole('button', { name: 'Film', exact: true });
    const look = (name) => p.getByRole('radio', { name, exact: true }), all = p.locator('.look-all');
    await film.tap(); await look('Reel').tap(); await all.tap();
    ok((await state(p)).doc.elements.filter((e) => e.look === 'reel').length === frames, 'a look goes on every photo');
    await look('Off').tap(); await p.waitForTimeout(300); await shot(p, 'film-off'); await all.tap();
    ok((await state(p)).doc.elements.every((e) => !e.look), 'and comes off every photo');
    await p.getByRole('button', { name: 'Crop photo' }).tap(); await p.waitForTimeout(400); await shot(p, 'crop');
    ok((await p.getByRole('button', { name: 'Reset crop' }).count()) === 1, 'Reset is in Crop');
    await p.keyboard.press('Escape');
    // Rename in the editor, then from the project list
    const name = p.locator('#project-name');
    await p.locator('.tb-title').tap(); await p.waitForTimeout(350); await shot(p, 'rename');
    await name.fill('Lisbon, April'); await name.press('Enter'); await p.waitForTimeout(200);
    ok((await p.locator('.tb-name').innerText()) === 'Lisbon, April' && (await p.locator('dialog').count()) === 0, 'the title renames the project');
    await p.getByRole('link', { name: 'Back to home' }).tap(); await p.waitForSelector('.project-card'); await p.waitForTimeout(500);
    const more = p.getByRole('button', { name: /^Rename, duplicate or delete/ });
    await more.first().tap(); await p.waitForTimeout(400); await shot(p, 'project-menu');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    ok((await p.locator('dialog').count()) === 0, 'Escape closes the project menu on the home page');
    await more.first().tap(); await p.getByRole('button', { name: 'Duplicate', exact: true }).tap(); await p.waitForTimeout(400);
    ok((await p.locator('.project-name').allInnerTexts()).join() === 'Lisbon, April copy,Lisbon, April', 'Duplicate adds a copy', await p.locator('.project-name').allInnerTexts());
    await more.first().tap(); await p.getByRole('button', { name: 'Rename', exact: true }).tap(); await name.fill('Porto'); await p.getByRole('button', { name: 'Save' }).tap(); await p.waitForTimeout(300);
    ok((await p.locator('.project-name').first().innerText()) === 'Porto', 'Rename works from the list');
    p.once('dialog', (d) => d.accept());
    await more.first().tap(); await p.getByRole('button', { name: 'Delete', exact: true }).tap(); await p.waitForTimeout(400);
    ok((await p.locator('.project-card').count()) === 1, 'Delete removes one');
    await p.context().close();
  };
  const pages = async () => {
    const p = await open('/make');
    // A long carousel of your own, saved as a template
    await p.evaluate(() => { const s = window.__collage.store.getState(); for (let i = 0; i < 6; i++) s.addSlide(); });
    await p.getByRole('button', { name: 'Add shape' }).tap(); await p.getByRole('button', { name: 'Rounded' }).tap();
    await p.getByRole('button', { name: 'Settings' }).tap(); await p.getByRole('button', { name: 'Save as template' }).tap();
    await p.getByLabel('Template name').fill('Nine wide'); await p.getByRole('button', { name: 'Save template' }).tap(); await p.waitForSelector('.toast');
    await p.goto(new URL('?debug#/templates', BASE).href); await p.waitForSelector('.template-card img');
    const names = () => p.locator('.template-card strong').allInnerTexts();
    ok((await names())[0] === 'Nine wide', 'your own templates come first', await names());
    await p.waitForTimeout(300); await shot(p, 'picker');
    const h = await p.locator('.template-pic').first().evaluate((e) => e.getBoundingClientRect().height);
    ok(h >= 109, 'a long carousel keeps a readable height', h);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page does not scroll sideways');
    await p.getByRole('radio', { name: '4 or more' }).tap(); ok((await names()).join() === 'Nine wide', 'filter by slides', await names());
    await p.getByRole('radio', { name: 'Film' }).tap(); ok((await names()).includes('Film reel') && !(await names()).includes('This or that'), 'filter by film', await names());
    await p.getByRole('radio', { name: 'All' }).tap();
    await p.getByRole('button', { name: 'Search' }).tap(); await p.keyboard.type('9:16');
    ok((await names()).join() === 'Film frame,Photo booth', 'search finds shapes, and the field has the focus', await names());
    await p.getByRole('button', { name: 'Close search' }).tap(); ok((await names()).length === 17, 'closing search clears it');
    await p.getByRole('button', { name: 'Rename, send or delete Nine wide' }).tap();
    p.once('dialog', (d) => d.accept());
    await p.getByRole('button', { name: 'Delete', exact: true }).tap(); await p.waitForTimeout(300); ok((await names()).length === 16, 'delete your own template');
    await p.goto(new URL('?debug#/', BASE).href); await p.locator('.home-strip a').first().tap(); await p.waitForURL(/#\/p\//); await p.waitForSelector('canvas');
    ok((await p.locator('.tb-name').innerText()) === 'That was 2026', 'a template on the home page opens');
    await p.context().close();
  };
  await Promise.all([freeform(), template(), pages()]);
  await browser.close();
  console.log(failed ? `\n${failed} failed` : '\nAll passed');
  process.exit(failed ? 1 : 0);
})();

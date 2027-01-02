// Browser check for the editor's tray (PLAN.md §5.7): reach, tabs, menus,
// undo, the slide indicator and both themes, on a Pixel 7 screen.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-tray.cjs        (needs Playwright with Chromium)
// BASE sets the app URL; SHOTS=dir saves a screenshot of each state.
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.SHOTS;
let failed = 0;
const ok = (c, m) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };
const shot = (page, name) => (OUT ? page.screenshot({ path: `${OUT}/${name}.png` }) : Promise.resolve());
(async () => {
  const browser = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], colorScheme: scheme });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.goto(BASE);
    const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1000; const x = c.getContext('2d'); const g = x.createLinearGradient(0,0,0,1000); g.addColorStop(0,'#2b2f63'); g.addColorStop(.45,'#c8577a'); g.addColorStop(.6,'#f6a65b'); g.addColorStop(.61,'#5a3d6b'); g.addColorStop(1,'#1d1b3b'); x.fillStyle = g; x.fillRect(0,0,1600,1000); return c.toDataURL('image/jpeg').split(',')[1]; });
    await page.goto(new URL('?debug#/make', BASE).href);
    await page.getByRole('button', { name: /Start with/ }).click();
    await page.waitForURL(/#\/p\//); await page.waitForTimeout(400);
    const vh = page.viewportSize().height;
    const S = () => page.evaluate(() => window.__collage.store.getState());
    const hist = () => page.evaluate(() => window.__collage.store.temporal.getState().pastStates.length);
    const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.tray')).backgroundColor);
    console.log(`--- ${scheme}: tray background ${bg}`);
    await page.setInputFiles('[data-testid="photo-input"]', [{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }]);
    await page.waitForFunction(() => window.__collage.store.getState().doc.elements.some(e => e.kind === 'photo'));
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Add text' }).click();
    await page.waitForSelector('.text-edit'); await page.keyboard.type('Summer notes');
    await page.getByRole('button', { name: 'Done' }).click();
    await page.waitForTimeout(300);
    // Dock fits: never scrolls sideways
    const fits = await page.evaluate(() => { const d = document.querySelector('.dock'); return d.scrollWidth <= d.clientWidth + 1; });
    ok(fits, 'dock fits without sideways scrolling (text selected)');
    const tools = await page.locator('.dock .tool').count();
    ok(tools === 5, `text dock has 5 tools (${tools})`);
    // Undo lives in the tray, not the top bar
    ok(await page.locator('.toolbar [aria-label="Undo"]').count() === 0 && await page.locator('.tray [aria-label="Undo"]').count() === 1, 'undo is in the tray, not the top bar');
    // The bottom bar: same place whatever is selected, thumb-sized, and Done is clear of the tools
    const corner = () => page.locator('.project-bar button').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }));
    const row = () => page.evaluate(() => { const r = document.querySelector('.tray-row'); const k = [...r.children].map(c => c.getBoundingClientRect()); return r.scrollWidth <= r.clientWidth && k.every((b, i) => !i || b.left >= k[i - 1].right - 0.5) && k.at(-1).right <= innerWidth; });
    const trayTop = () => page.evaluate(() => Math.round(document.querySelector('.tray').getBoundingClientRect().top));
    const picked = await corner(), pickedTop = await trayTop();
    ok(picked.length === 3 && picked.every(b => b[1] > vh * 0.9 && b[2] >= 100 && b[3] >= 44), `Slides, Settings and Export are at the very bottom (${JSON.stringify(picked)})`);
    const gap = await page.evaluate(() => document.querySelector('.dock .tool').getBoundingClientRect().top - document.querySelector('.tray-done').getBoundingClientRect().bottom);
    ok(gap >= 8, `Done is clear of the tools below it (${gap} px)`);
    ok(vh - pickedTop <= 160, `the three bars take ${vh - pickedTop} px`);
    ok(await row(), 'the row above the tools fits (text selected)');
    await shot(page, `t-${scheme}-main`);
    // Every menu: in thumb reach, joined tab, no title/X, tab closes it
    for (const [name, file] of [['Text style', 'style'], ['Text colour', 'colour'], [/^Font:/, 'font'], ['More for this text', 'more']]) {
      const btn = page.getByRole('button', { name });
      await btn.click(); await page.waitForSelector('.dropup'); await page.waitForTimeout(350);
      const box = await page.locator('.dropup').boundingBox();
      const controls = await page.locator('.dropup button, .dropup input').evaluateAll(els => els.map(e => e.getBoundingClientRect().top).filter(t => t > 0));
      const highest = Math.min(...controls);
      ok(highest > vh * 0.55, `${file}: every control in the bottom 45% (highest at ${Math.round(highest / vh * 100)}% down)`);
      ok(box.height < vh * 0.45, `${file}: menu height ${Math.round(box.height / vh * 100)}% of screen`);
      ok(await page.locator('.dropup h3, .dropup [aria-label^="Close"]').count() === 0, `${file}: no title bar or close button`);
      ok(await btn.getAttribute('aria-expanded') === 'true' && (await btn.getAttribute('class')).includes('tool-open'), `${file}: its dock button is marked as open`);
      const sel = (await S()).selectedId; const el = (await S()).doc.elements.find(e => e.id === sel);
      await shot(page, `t-${scheme}-${file}`);
      ok(await page.locator('.project-bar').isHidden(), `${file}: the bottom bar is hidden while the menu is open`);
      if (file === 'colour') ok(await page.getByText('From your photos').count() === 1, 'colour: shows colours from your photos');
      if (file === 'style') {
        const h0 = await hist();
        const r = page.locator('.slider', { hasText: 'Line height' }).locator('input[type=range]');
        const bb = await r.boundingBox();
        await page.mouse.move(bb.x + bb.width * 0.2, bb.y + bb.height / 2); await page.mouse.down();
        for (let i = 1; i <= 8; i++) await page.mouse.move(bb.x + bb.width * (0.2 + i * 0.05), bb.y + bb.height / 2);
        await page.mouse.up();
        ok((await hist()) - h0 === 1, `style: one drag is one undo step (${(await hist()) - h0})`);
        await page.getByRole('radio', { name: 'Align centre' }).click();
        ok((await S()).doc.elements.find(e => e.kind === 'text').align === 'center', 'style: alignment is in Style');
      }
      if (file === 'font') {
        const inView = () => page.locator('.font-row').evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }).length);
        const rows = await page.locator('.font-rows > div').count(), seen = await inView();
        ok(rows === 2 && seen >= 5, `font: two rows, ${seen} names fully in view`);
        const widths = () => page.locator('.font-row').evaluateAll(els => els.map(e => e.offsetWidth).join());
        const w0 = await widths(), asked = () => page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').length);
        const early = await asked();
        await page.locator('.font-rows').evaluate(async (s) => { for (let x = 0; x <= s.scrollWidth; x += 200) { s.scrollLeft = x; await new Promise(r => setTimeout(r, 50)); } });
        await page.waitForTimeout(600);
        ok(await asked() > early, `font: files load as names come near (${early}, then ${await asked()})`);
        ok(await widths() === w0, 'font: no tile changes width when its font arrives');
        const over = await page.locator('.font-row').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent));
        ok(over.length === 0, `font: every name fits its tile (${over})`);
        await page.getByRole('tab', { name: 'Serif' }).click();
        ok(await page.locator('.font-rows').evaluate(s => s.scrollLeft) === 0, 'font: another kind starts at its beginning');
        await page.getByRole('tab', { name: 'All' }).click();
        await page.locator('.font-row').nth(3).click();
        ok(true, `font: picked ${(await S()).doc.elements.find(e => e.kind === 'text').font.family}`);
      }
      if (file === 'more') {
        const n0 = (await S()).doc.elements.length;
        await page.getByRole('button', { name: 'Duplicate' }).click();
        ok((await S()).doc.elements.length === n0 + 1, 'more: Duplicate works and closes the menu');
        ok(await page.locator('.dropup').count() === 0, 'more: closed after Duplicate');
        // Undo from the tray. It can slide in where Duplicate was, and there a second tap at once is ignored.
        await page.waitForTimeout(450);
        await page.locator('.tray [aria-label="Undo"]').click();
        ok((await S()).doc.elements.length === n0, 'tray undo removes the duplicate');
        continue;
      }
      await btn.click(); await page.waitForTimeout(150);
      ok(await page.locator('.dropup').count() === 0, `${file}: tapping the tab again closes it`);
    }
    // Swipe down closes
    const textId = (await S()).doc.elements.find(e => e.kind === 'text').id;
    await page.evaluate((id) => window.__collage.store.getState().select(id), textId);
    await page.getByRole('button', { name: 'Text style' }).click(); await page.waitForSelector('.dropup');
    const g = await page.locator('.dropup-grab').boundingBox();
    await page.mouse.move(g.x + g.width / 2, g.y + 8); await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(g.x + g.width / 2, g.y + 8 + i * 15);
    await page.mouse.up(); await page.waitForTimeout(200);
    ok(await page.locator('.dropup').count() === 0, 'swipe down on the handle closes a menu');
    // By touch: a short pull, a flick, and one that starts a little low. A tiny move or a change of mind keeps it.
    const touch = await page.context().newCDPSession(page);
    const pull = async (offset, path, ms) => {
      await page.getByRole('button', { name: 'Text style' }).click(); await page.waitForSelector('.dropup'); await page.waitForTimeout(450);
      const r = await page.locator('.dropup-grab').boundingBox(), x = r.x + r.width / 2, y = r.y + 10 + offset;
      // The touches carry their own times: a busy computer would make a flick too slow to be one.
      const from = Date.now() / 1000;
      const send = (type, at, after = 0) => touch.send('Input.dispatchTouchEvent', { type, timestamp: from + after / 1000, touchPoints: at === undefined ? [] : [{ x, y: y + at }] });
      await send('touchStart', 0);
      for (const [i, to] of path.entries()) { await page.waitForTimeout(ms / path.length); await send('touchMove', to, (ms * (i + 1)) / path.length); }
      await send('touchEnd', undefined, ms + 5); await page.waitForTimeout(300);
      const open = await page.locator('.dropup').count() === 1;
      if (open) { await page.keyboard.press('Escape'); await page.waitForTimeout(100); }
      return open;
    };
    ok(!await pull(0, [15, 30, 45], 300), 'a short pull on the handle closes it');
    ok(!await pull(0, [12, 24, 32], 45), 'a quick flick closes it');
    ok(!await pull(14, [20, 40, 60], 300), 'so does one that starts just under the handle');
    ok(!await pull(-20, [20, 40, 60], 300), 'or just above it');
    ok(await pull(0, [4, 8], 200), 'a tiny move does not');
    ok(await pull(0, [30, 70, 60, 40, 15, 4], 180), 'nor does pulling down and back up');
    // Photo dock fits too
    await page.keyboard.press('Escape');
    const photoId = (await S()).doc.elements.find(e => e.kind === 'photo').id;
    await page.evaluate((id) => window.__collage.store.getState().select(id), photoId);
    await page.waitForTimeout(200);
    const pf = await page.evaluate(() => { const d = document.querySelector('.dock'); return [d.scrollWidth <= d.clientWidth + 1, d.querySelectorAll('.tool').length]; });
    ok(pf[0], `photo dock fits (${pf[1]} tools)`);
    await page.getByRole('button', { name: 'More for this item' }).click(); await page.waitForTimeout(300);
    ok(await page.getByRole('button', { name: 'Rounded' }).count() === 1 && await page.getByRole('button', { name: 'Shadow' }).count() === 1, 'photo More has Shadow and Rounded');
    await shot(page, `t-${scheme}-photo-more`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100); // closes the menu
    await page.keyboard.press('Escape'); // then clears the selection
    ok(JSON.stringify(await corner()) === JSON.stringify(picked) && await trayTop() === pickedTop, 'the bottom bar and the tray stay put when nothing is selected');
    // The fullest row: zoomed in beside Done, with the Film menu over it, down to a 384 px phone
    await page.evaluate(() => { const { doc, addElements, select, setLook } = window.__collage.store.getState(); const p = doc.elements.find(e => e.kind === 'photo'); addElements(Array.from({ length: 11 }, (_, i) => ({ ...p, id: 'many' + i }))); select(p.id); setLook([p.id], 'film'); });
    await page.getByRole('button', { name: 'Film', exact: true }).click(); await page.waitForSelector('.look-row');
    // Zoom now sits where Film was: a tap this soon on the same spot is taken for a double tap and ignored.
    await page.waitForTimeout(450); await page.getByRole('button', { name: 'Zoom in' }).click(); await page.waitForTimeout(400);
    for (const width of [412, 390, 384]) { await page.setViewportSize({ width, height: vh }); await page.waitForTimeout(150); ok(await row() && await page.locator('.dropup button').evaluateAll((els, h) => els.every((e) => e.getBoundingClientRect().top > h * 0.55), vh), `the row fits and Film is in thumb reach, 12 photos, at ${width} px`);
      ok((await page.locator('.look-all').textContent()).trim() === 'Use on all 12', `Film offers all 12 at ${width} px`); if (width !== 390) await shot(page, `t-${scheme}-film-${width}`); }
    await page.setViewportSize({ width: 412, height: vh });
    await page.getByRole('button', { name: /^Fit the slide/ }).click(); await page.waitForTimeout(400);
    await page.locator('.tray [aria-label="Undo"]').click(); await page.locator('.tray [aria-label="Undo"]').click();
    await page.evaluate(() => window.__collage.store.getState().select(null)); await page.waitForTimeout(100);
    // Slide indicator follows panning
    const before = await page.locator('.project-bar button').first().textContent();
    await page.mouse.move(200, 300); await page.mouse.wheel(900, 0); await page.waitForTimeout(250);
    const after = await page.locator('.project-bar button').first().textContent();
    ok(before !== after, `slide indicator follows the canvas ("${before}" → "${after}")`);
    // Appearance switch
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.waitForSelector('.dropup'); await page.waitForTimeout(350);
    const tops = await page.locator('.dropup button').evaluateAll(els => els.map(e => e.getBoundingClientRect().top));
    ok(Math.min(...tops) > vh * 0.55, `settings: every control in the bottom 45% (highest at ${Math.round(Math.min(...tops) / vh * 100)}% down)`);
    const other = scheme === 'light' ? 'Dark' : 'Light';
    await page.getByRole('radio', { name: other }).click();
    const attr = await page.evaluate(() => document.documentElement.dataset.theme);
    const bg2 = await page.evaluate(() => getComputedStyle(document.querySelector('.tray')).backgroundColor);
    ok(attr === other.toLowerCase() && bg2 !== bg, `appearance switch to ${other} (${bg2})`);
    await shot(page, `t-${scheme}-appearance`);
    await page.getByRole('radio', { name: 'Auto' }).click();
    ok(await page.evaluate(() => !document.documentElement.dataset.theme && !localStorage.getItem('theme')), 'Auto follows the phone again');
    // Slides: go to one, add one, remove it again
    await page.getByRole('button', { name: /^Slides,/ }).click(); await page.waitForSelector('.slides img'); await page.waitForTimeout(400);
    const at = async () => (await S()).viewSlide, count = async () => (await S()).doc.slideCount;
    await page.getByRole('button', { name: 'Slide 1', exact: true }).click(); await page.waitForTimeout(500); ok(await at() === 0, 'Slides: tapping one goes to it');
    const n1 = await count();
    await page.getByRole('button', { name: 'Add slide' }).click(); await page.waitForTimeout(700); ok(await count() === n1 + 1 && await at() === n1, `Slides: Add makes a new last slide and goes to it (${await at()})`);
    await shot(page, `t-${scheme}-slides`);
    const st = await page.locator('.dropup button').evaluateAll(els => els.map(e => e.getBoundingClientRect().top)); ok(Math.min(...st) > vh * 0.55, 'Slides: every control in the bottom 45%');
    await page.getByRole('button', { name: 'Remove last slide' }).click(); await page.waitForTimeout(300); ok(await count() === n1 && await at() === n1 - 1, 'Slides: Remove last takes it away again');
    await page.keyboard.press('Escape');
    // While typing or cropping, the bottom bar waits; one Done, always in the same corner
    const done = () => page.locator('.tray-done').evaluate(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)].join(); });
    const pid = (await S()).doc.elements.find(e => e.kind === 'photo').id;
    await page.evaluate(id => window.__collage.store.getState().select(id), pid); await page.waitForTimeout(150); const d0 = await done();
    await page.getByRole('button', { name: 'Crop photo' }).click(); await page.waitForTimeout(300);
    const d1 = await done();
    ok(d1.split(',')[0] === d0.split(',')[0] && await page.locator('.project-bar').isHidden() && await page.getByRole('button', { name: 'Done' }).count() === 1, 'cropping: one Done on the same side, the bottom bar is gone');
    ok(await page.getByText(/pinch to zoom/).count() === 1, 'cropping: one hint');
    await shot(page, `t-${scheme}-crop`);
    await page.getByRole('button', { name: 'Done' }).click(); ok((await S()).cropId === null && (await S()).selectedId === pid, 'cropping: Done ends the crop only');
    await page.getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(100);
    // The bars move as a menu opens and closes: a quick second tap must not press what slid under it
    const tap = async (loc) => { const b = await loc.boundingBox(); const at = [b.x + b.width / 2, b.y + b.height / 2]; await page.touchscreen.tap(...at); return at; };
    const again = async (at) => { await page.waitForTimeout(80); await page.touchscreen.tap(...at); await page.waitForTimeout(500); };
    const look = () => page.evaluate(() => { const s = window.__collage.store.getState(); return JSON.stringify([s.selectedId, s.viewZoom, s.layersSlide, window.__collage.store.temporal.getState().pastStates.length, document.querySelector('.dropup')?.getAttribute('aria-label') ?? null, !!document.querySelector('dialog[open]')]); });
    const textNow = (await S()).doc.elements.find(e => e.kind === 'text').id;
    await page.evaluate(id => window.__collage.store.getState().select(id), textNow); await page.waitForTimeout(500);
    for (const name of ['Text colour', 'Text style', /^Font:/]) {
      const at = await tap(page.getByRole('button', { name })); await again(at);
      const now = JSON.parse(await look());
      ok(now[0] === textNow && now[1] === 1 && now[2] === null && now[4] !== null, `double tap on ${name} opens its menu and presses nothing else (${now})`);
      const off = await tap(page.getByRole('button', { name })); await again(off);
      const shut = JSON.parse(await look());
      ok(shut[0] === textNow && shut[4] === null && !shut[5] && await page.locator('.project-bar').isVisible(), `double tap closing ${name} presses nothing in the bottom bar (${shut})`);
    }
    await tap(page.getByRole('button', { name: 'Text style' })); await page.waitForTimeout(500);
    const off = await tap(page.locator('.tray-done')); await again(off);
    const done2 = JSON.parse(await look());
    ok(done2[0] === null && done2[4] === null, `double tap on Done presses nothing else (${done2})`);
    // The canvas stays exactly where it is when the bar hides
    const view = async () => (await page.screenshot({ clip: { x: 0, y: 70, width: 412, height: 420 } })).toString('base64');
    await page.waitForTimeout(500); const v0 = await view();
    await page.getByRole('button', { name: 'Add shape' }).click(); await page.waitForTimeout(500);
    ok(await page.locator('.project-bar').isHidden() && await view() === v0, 'the canvas does not move or resize when the bottom bar hides');
    await page.getByRole('button', { name: 'Add shape' }).click(); await page.waitForTimeout(500);
    ok(await view() === v0, 'nor when it returns');
    // The bottom bar stays for Slides, Settings and Layers
    for (const name of [/^Slides,/, 'Settings', 'Layers']) {
      await page.getByRole('button', { name }).click(); await page.waitForTimeout(350);
      ok(await page.locator('.project-bar').isVisible(), `the bottom bar stays for ${name}`);
      await page.getByRole('button', { name }).click(); await page.waitForTimeout(350);
    }
    // A custom colour: only the bar's Done, which keeps it; Cancel puts the old one back
    const colour = async () => (await S()).doc.elements.find(e => e.kind === 'text').color;
    const openPicker = async () => {
      await page.evaluate(id => window.__collage.store.getState().select(id), textNow); await page.waitForTimeout(500);
      await page.getByRole('button', { name: 'Text colour' }).click();
      await page.getByRole('button', { name: 'Pick any colour' }).click();
    };
    await openPicker();
    ok(await page.getByRole('button', { name: 'Done' }).count() === 1, 'picker: one Done');
    await page.getByLabel('Colour code').fill('#123456');
    ok(await page.locator('.dropup [aria-label="Back to swatches"]').count() === 0, 'picker: only the code and Cancel');
    await page.getByRole('button', { name: 'Text colour' }).click();
    ok(await page.locator('.swatch-grid').count() === 1 && await colour() === '#123456', 'picker: its tool again goes back to the swatches and keeps the colour');
    // The colour is now the project's own, in every colour menu
    const yours = () => page.getByRole('radiogroup', { name: 'Your colours' }).getByRole('radio').evaluateAll(els => els.map(e => e.getAttribute('aria-label') + (e.getAttribute('aria-checked') === 'true' ? '*' : '')).join());
    ok(await yours() === '#123456*', `a picked colour is listed under Your colours (${await yours()})`);
    const menuFits = () => page.locator('.dropup').evaluate(p => { const b = p.querySelector('.dropup-body'); return { inside: b.scrollHeight <= b.clientHeight + 1, top: Math.min(...[...p.querySelectorAll('button')].map(e => e.getBoundingClientRect().top)) / innerHeight }; });
    await page.waitForTimeout(350);
    const room = await menuFits();
    ok(room.inside && room.top > 0.55, `with both rows it fits without scrolling, in reach (${JSON.stringify(room)})`);
    await shot(page, `t-${scheme}-yours`);
    await page.getByRole('button', { name: 'Pick any colour' }).click();
    await page.getByLabel('Colour code').fill('#654321');
    await page.getByRole('button', { name: 'Cancel' }).click();
    ok(await colour() === '#123456', 'picker: Cancel puts the old colour back');
    await page.getByRole('button', { name: 'Pick any colour' }).click();
    await page.getByLabel('Colour code').fill('#abcdef');
    await page.getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(500);
    ok(await colour() === '#abcdef' && await page.locator('.dropup').count() === 0, 'picker: Done keeps the colour');
    await openPicker();
    await page.getByLabel('Colour code').fill('#aa0011'); await page.keyboard.press('Tab');
    await page.evaluate(() => document.activeElement.blur());
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Text colour' }).click();
    ok(await yours() === '#abcdef*,#123456', `newest first, without the cancelled and the undone one (${await yours()})`);
    await page.getByRole('radio', { name: '#123456' }).click();
    ok(await colour() === '#123456', 'one of them is a tap away');
    await page.getByRole('radio', { name: '#abcdef' }).click();
    await page.getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Background' }).click(); await page.getByRole('radio', { name: 'Custom' }).click();
    await page.getByRole('button', { name: 'Background' }).click();
    ok(await page.locator('.bg-row').count() === 1, 'background picker: its tool again goes back to the choices');
    await page.getByRole('radio', { name: 'Custom' }).click();
    await page.getByLabel('Colour code').fill('#336699');
    await page.getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(500);
    ok((await S()).doc.background.color === '#336699' && await page.locator('.dropup').count() === 0 && await page.getByRole('button', { name: 'Done' }).count() === 0, 'background picker: Done keeps the colour and closes');
    await page.getByRole('button', { name: 'Background' }).click(); await page.waitForTimeout(350);
    ok(await yours() === '#336699*,#abcdef,#123456' && await page.getByRole('radio', { name: 'Custom' }).getAttribute('aria-checked') === 'false', `the background menu lists them too (${await yours()})`);
    await shot(page, `t-${scheme}-yours-background`);
    await page.getByRole('radio', { name: '#123456' }).click(); await page.waitForTimeout(350);
    ok((await S()).doc.background.color === '#123456' && await page.locator('.dropup').count() === 0, 'and a tap sets the background and closes');
    // A menu goes with the selection: selecting again doesn't bring it back
    const pickText = async (id) => { await page.evaluate(id => window.__collage.store.getState().select(id), id); await page.waitForTimeout(450); };
    await pickText(textNow); await page.getByRole('button', { name: /^Font:/ }).click(); await page.waitForTimeout(450);
    await pickText(null); await pickText(textNow);
    ok(await page.locator('.dropup').count() === 0, 'an old menu does not reopen by itself');
    // The weight row opens on a whole button, the chosen weight clear of the fade
    const weights = () => page.locator('.seg-scroll').evaluate(row => { const v = row.getBoundingClientRect(); const b = [...row.children].map(c => ({ on: c.classList.contains('on'), l: c.getBoundingClientRect().left - v.left, r: c.getBoundingClientRect().right - v.left })); const first = b.find(c => c.r > 4.5); const on = b.find(c => c.on); return { whole: first.l > -0.5, on: on.l > -0.5 && on.r <= v.width + 0.5, scroll: row.scrollLeft }; });
    for (const weight of [300, 400, 600, 900]) {
      await page.evaluate(([id, w]) => { const s = window.__collage.store.getState(); s.updateElement(id, { font: { family: 'Inter', weight: w, style: 'normal' } }); }, [textNow, weight]);
      for (const size of [16, 20.8]) {
        await page.evaluate(px => document.documentElement.style.fontSize = `${px}px`, size);
        await page.getByRole('button', { name: /^Font:/ }).click(); await page.waitForTimeout(500);
        const w = await weights();
        ok(w.whole && w.on, `weight row at ${weight}, ${Math.round(size / 0.16)}% text: whole buttons and the chosen one in view (${JSON.stringify(w)})`);
        await page.getByRole('button', { name: /^Font:/ }).click(); await page.waitForTimeout(450);
      }
    }
    await page.evaluate(() => document.documentElement.style.fontSize = '');
    // A mouse wheel turns the rows sideways; with Ctrl it is the browser's zoom
    await page.getByRole('button', { name: /^Font:/ }).click(); await page.waitForTimeout(450);
    const wheeled = await page.locator('.font-rows').evaluate(box => { const send = (init) => { const e = new WheelEvent('wheel', { cancelable: true, bubbles: true, ...init }); box.dispatchEvent(e); return [e.defaultPrevented, box.scrollLeft]; }; box.scrollLeft = 0; return [send({ deltaY: 100, ctrlKey: true }), send({ deltaX: 80, deltaY: 10 }), send({ deltaY: 100 })]; });
    ok(JSON.stringify(wheeled) === '[[false,0],[false,0],[true,100]]', `font: the wheel scrolls sideways, zoom and trackpad left alone (${JSON.stringify(wheeled)})`);
    // A name still in the stand-in face is whole, not cut through a letter
    const over = await page.locator('.font-row').evaluateAll(els => els.filter(e => { const n = e.firstElementChild.getBoundingClientRect(), t = e.getBoundingClientRect(); return n.left < t.left - 0.5 || n.right > t.right + 0.5; }).map(e => e.textContent));
    ok(over.length === 0, `font: every name is inside its tile, loaded or not (${over})`);
    // A sideways phone: one row, and the weights in full
    await page.evaluate(id => window.__collage.store.getState().updateElement(id, { font: { family: 'Inter', weight: 900, style: 'normal' } }), textNow); await page.waitForTimeout(300);
    await page.setViewportSize({ width: 839, height: 412 }); await page.waitForTimeout(500);
    const low = await page.evaluate(() => { const body = document.querySelector('.dropup-body'), w = document.querySelector('.font-style').getBoundingClientRect(), row = document.querySelector('.tray-row').getBoundingClientRect(); return { rows: document.querySelectorAll('.font-rows > div').length, fits: body.scrollHeight <= body.clientHeight + 1, clear: w.bottom <= row.top + 0.5, top: document.querySelector('.dropup').getBoundingClientRect().top }; });
    ok(low.rows === 1 && low.fits && low.clear && low.top >= 0, `sideways: one row of fonts and the whole weight row (${JSON.stringify(low)})`);
    const turned = await weights();
    ok(turned.whole && turned.on, `sideways: the weight row is placed again (${JSON.stringify(turned)})`);
    await shot(page, `t-${scheme}-sideways`);
    await page.setViewportSize({ width: 412, height: vh }); await page.waitForTimeout(400);
    // The bars drop from where they were
    await page.getByRole('button', { name: /^Font:/ }).click(); await page.waitForTimeout(500);
    for (const size of [16, 20.8]) {
      await page.evaluate(px => document.documentElement.style.fontSize = `${px}px`, size); await page.waitForTimeout(200);
      const jump = await page.evaluate(async () => { const dock = () => document.querySelector('.dock'); const was = dock().getBoundingClientRect().top; const tool = [...document.querySelectorAll('.dock button')].find(b => b.textContent === 'Style'); tool.click(); await Promise.resolve(); await new Promise(r => setTimeout(r)); const a = dock().getAnimations()[0]; if (!a) return 'no slide'; a.pause(); a.currentTime = 0; const start = dock().getBoundingClientRect().top; a.finish(); tool.click(); await new Promise(r => setTimeout(r, 60)); return start - was; });
      ok(Math.abs(jump) < 0.5, `the dock starts its slide where it was at ${Math.round(size / 0.16)}% text (${jump})`);
    }
    await page.evaluate(() => document.documentElement.style.fontSize = ''); await page.waitForTimeout(450);
    // Leaving typing moves the bars too: a double tap on Done presses nothing else
    await page.getByRole('button', { name: 'Edit text' }).click(); await page.waitForSelector('.text-edit'); await page.waitForTimeout(450);
    const typed = await tap(page.locator('.tray-done')); await again(typed);
    const after3 = JSON.parse(await look());
    ok(after3[4] === null && !after3[5] && after3[2] === null && await page.locator('.text-edit').count() === 0, `double tap on Done while typing presses nothing else (${after3})`);
    // A new, short text box keeps its side and turn handles only
    await pickText(null); await page.getByRole('button', { name: 'Add text' }).click(); await page.waitForSelector('.text-edit');
    await page.getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(500);
    const handles = await page.evaluate(() => { const tr = window.Konva.stages.at(-1).findOne('Transformer'); return tr.find('Rect').filter(a => a.isVisible() && a.name().includes('_anchor')).map(a => a.name().split(' ')[0]).sort(); });
    ok(handles.join() === 'middle-left,middle-right,rotater', `a new text box has side and turn handles only (${handles})`);
    await pickText(null);
    // One menu at a time, and Export opens its preview
    await page.getByRole('button', { name: 'Settings' }).click(); await page.waitForTimeout(450);
    await page.getByRole('button', { name: 'Add shape' }).click(); ok(await page.locator('.dropup').count() === 1 && await page.getByRole('dialog', { name: 'Add shape' }).count() === 1 && await page.locator('.project-bar').isHidden(), 'opening a tool closes Settings and hides the bottom bar');
    await page.keyboard.press('Escape');
    await page.locator('.tray').getByRole('button', { name: 'Export' }).click(); await page.waitForSelector('dialog[open]'); ok(true, 'Export opens the export preview');
    ok(errors.length === 0, errors.length ? `console errors: ${errors.join(' | ')}` : 'no console errors');
    await ctx.close();
  }
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();

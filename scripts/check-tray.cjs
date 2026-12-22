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
      ok(await btn.getAttribute('aria-expanded') === 'true' && (await btn.getAttribute('class')).includes('tool-open'), `${file}: its dock button is the open tab`);
      const sel = (await S()).selectedId; const el = (await S()).doc.elements.find(e => e.id === sel);
      await shot(page, `t-${scheme}-${file}`);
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
        await page.locator('.font-row').nth(3).click();
        ok(true, `font: picked ${(await S()).doc.elements.find(e => e.kind === 'text').font.family}`);
      }
      if (file === 'more') {
        const n0 = (await S()).doc.elements.length;
        await page.getByRole('button', { name: 'Duplicate' }).click();
        ok((await S()).doc.elements.length === n0 + 1, 'more: Duplicate works and closes the menu');
        ok(await page.locator('.dropup').count() === 0, 'more: closed after Duplicate');
        // Undo from the tray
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
    // Slide indicator follows panning
    const before = await page.locator('.tray-where').textContent();
    await page.mouse.move(200, 300); await page.mouse.wheel(900, 0); await page.waitForTimeout(250);
    const after = await page.locator('.tray-where').textContent();
    ok(before !== after, `slide indicator follows the canvas ("${before}" → "${after}")`);
    // Appearance switch
    await page.getByRole('button', { name: 'Project menu' }).click();
    const other = scheme === 'light' ? 'Dark' : 'Light';
    await page.getByRole('radio', { name: other }).click();
    const attr = await page.evaluate(() => document.documentElement.dataset.theme);
    const bg2 = await page.evaluate(() => getComputedStyle(document.querySelector('.tray')).backgroundColor);
    ok(attr === other.toLowerCase() && bg2 !== bg, `appearance switch to ${other} (${bg2})`);
    await shot(page, `t-${scheme}-appearance`);
    await page.getByRole('radio', { name: 'Auto' }).click();
    ok(await page.evaluate(() => !document.documentElement.dataset.theme && !localStorage.getItem('theme')), 'Auto follows the phone again');
    ok(errors.length === 0, errors.length ? `console errors: ${errors.join(' | ')}` : 'no console errors');
    await ctx.close();
  }
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();

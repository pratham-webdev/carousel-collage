// Browser check for the development diary (content/story.md): unfolding, full screen
// with its swipe, arrows and zoom, Back, keeping your place (also over a reload),
// pictures that can't load, and no sideways overflow on the page or on any slide.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-diary.cjs
// BASE sets the app URL. SHOTS saves screenshots to that folder.
const { chromium, devices } = require('playwright');
const B = process.env.BASE ?? 'http://localhost:4173/';
let bad = 0;
const ok = (c, n, x = '') => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' ' + JSON.stringify(x)}`); };

async function open(b, { scheme = 'light', device = devices['Pixel 7'], text = 100, at = '' } = {}) {
  const p = await (await b.newContext({ ...device, colorScheme: scheme, serviceWorkers: 'block' })).newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => ok(false, 'page error', e.message));
  p.on('response', (r) => r.status() >= 400 && ok(false, 'missing file', r.url()));
  await p.goto(`${B}#/docs/story${at}`);
  await p.waitForSelector('.diary');
  if (text !== 100) await p.addStyleTag({ content: `html { font-size: ${text}% }` });
  await p.waitForTimeout(300);
  return p;
}
const shot = async (p, n) => { if (process.env.SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
const top = (p) => p.evaluate(() => document.querySelector('.doc-scroll').scrollTop);
/** Scroll the page so this element sits a little below the day heading. */
const bring = (p, sel) => p.evaluate((sel) => {
  const s = document.querySelector('.doc-scroll');
  s.scrollTop += document.querySelector(sel).getBoundingClientRect().top - s.getBoundingClientRect().top - 80;
}, sel);
const viewer = (p) => p.evaluate(() => {
  const d = document.querySelector('.diary-viewer[open]');
  if (!d) return null;
  const t = d.querySelector('.diary-track');
  const [previous, next] = d.querySelectorAll('[data-step]');
  return {
    name: d.querySelector('h2').textContent, count: d.querySelector('.diary-count').textContent, modal: d.matches(':modal'),
    previous: !previous.disabled, next: !next.disabled, at: t.scrollLeft / t.clientWidth,
    text: d.querySelectorAll('.diary-slide')[Math.round(t.scrollLeft / t.clientWidth)].textContent,
    wide: t.querySelectorAll('.diary-slide')[0].scrollWidth - t.clientWidth,
  };
});
const settle = (p) => p.waitForTimeout(700);

async function phone(b) {
  const p = await open(b);
  const named = await p.locator('.doc-bar-title').textContent();
  ok(named === 'Development diary', 'the page is called Development diary', named);
  const found = await p.evaluate(() => ({
    contents: [...document.querySelectorAll('.doc-menu li')].map((l) => l.textContent),
    days: [...document.querySelectorAll('.diary-day')].map((d) => d.textContent),
    first: getComputedStyle(document.querySelector('.diary-first'), '::before').borderTopStyle,
  }));
  ok(found.contents.join() === 'The bars,What blue means,The templates,The cover,This story,The app icon,The look,Tools for a life of one', 'contents lists the big points', found.contents);
  ok(found.days.join() === '23 December,22 December,21 December' && found.first === 'solid', 'three days, a hollow first point', found);

  const naming = () => p.evaluate(() => [document.querySelector('.doc-where-section').textContent, document.querySelectorAll('.doc-outline [aria-current]').length]);
  ok((await naming()).join() === 'Development diary,0', 'above the first heading the page is named, not a section', await naming());
  // Contents opens over the sticky day headings, wherever the page is
  await p.getByRole('button', { name: 'Contents' }).tap(); await settle(p);
  const covered = await p.evaluate(() => {
    const s = document.querySelector('.doc-scroll'), menu = document.querySelector('.doc-menu'), from = s.scrollTop, at = [];
    for (let y = 0; y < s.scrollHeight; y += 60) {
      s.scrollTop = y;
      for (const li of menu.querySelectorAll('li')) {
        const r = li.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (hit && r.top > 60 && hit.closest('.doc-scroll')) { at.push(y); break; }
      }
    }
    s.scrollTop = from;
    return at;
  });
  ok(covered.length === 0, 'nothing on the page covers the Contents menu', covered);
  await p.getByRole('button', { name: 'Contents' }).tap(); await settle(p);

  const thumbs = await p.locator('.diary-thumbs img').evaluateAll((l) => l.map((i) => {
    const r = i.getBoundingClientRect();
    return { src: i.getAttribute('src'), h: r.height, off: Math.abs(r.width / r.height - i.width / i.height) };
  }));
  ok(thumbs.every((t) => t.h >= 44), 'small pictures are at least 44 px high', thumbs.filter((t) => t.h < 44));
  await bring(p, '#the-cover');
  await p.waitForFunction(() => [...document.querySelectorAll('#the-cover .diary-thumbs img')].every((i) => i.complete && i.naturalWidth));
  const covers = await p.locator('#the-cover .diary-thumbs img').evaluateAll((l) => l.map((i) => i.naturalWidth / i.naturalHeight / (i.clientWidth / i.clientHeight)));
  ok(covers.length === 3 && covers.every((c) => Math.abs(c - 1) < 0.05), 'the cover pictures are shown whole', covers);

  await bring(p, '#what-blue-means');
  await p.waitForTimeout(300);
  ok(await p.locator('.doc-where-section').textContent() === 'What blue means', 'the section follows scrolling', await p.locator('.doc-where-section').textContent());
  await shot(p, 'timeline');

  // Full screen, from the title, and back where we were.
  const before = await top(p);
  await p.locator('#the-bars .diary-title').scrollIntoViewIfNeeded();
  await bring(p, '#the-bars');
  const place = await top(p);
  await p.locator('#the-bars .diary-title').tap();
  await settle(p);
  let v = await viewer(p);
  ok(v?.modal && v.count === '7/8' && v.text.includes('tasteful line borders'), 'opens on the slide with the headline', v);
  const reach = () => p.evaluate(() => [...document.querySelectorAll('.diary-viewer[open] .diary-slide')].flatMap((s, i) => (s.inert ? [] : [i])));
  ok((await reach()).join() === '6', 'only the slide in view can be reached', await reach());
  await shot(p, 'full');
  await p.getByRole('button', { name: 'Next' }).filter({ visible: true }).tap();
  await settle(p);
  v = await viewer(p);
  ok(v.count === '8/8' && !v.next && v.previous && v.text.includes('What changed in release 18'), 'next, dimmed at the end, and what changed', v);
  await p.keyboard.press('Escape'); // the same close request as Android's Back
  await p.waitForTimeout(300);
  ok(!(await viewer(p)) && Math.abs(await top(p) - place) < 2 && p.url().endsWith('#/docs/story'), 'Back closes it and the page stays put', [await top(p), place, before, p.url()]);

  // A small picture opens its own slide; a swipe moves one.
  await p.locator('#the-bars [data-slide="1"]').tap();
  await settle(p);
  ok((await viewer(p)).count === '2/8', 'a small picture opens its slide', await viewer(p));
  const c = await p.context().newCDPSession(p);
  const touch = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 420 }] });
  await touch('touchStart', 340);
  for (let x = 320; x >= 80; x -= 20) await touch('touchMove', x);
  await touch('touchEnd');
  await settle(p);
  v = await viewer(p);
  ok(v.count === '3/8' && Math.abs(v.at - 2) < 0.02, 'a swipe moves one slide and snaps', v);
  ok((await reach()).join() === '2', 'and takes the reach with it', await reach());
  const zoom = p.locator('.diary-viewer[open] .diary-slide[aria-label="3 of 8"] .diary-zoom');
  const width = () => zoom.locator('img').evaluate((i) => i.getBoundingClientRect().width);
  const small = await width();
  const box = await zoom.locator('img').boundingBox();
  await p.touchscreen.tap(box.x + box.width * 0.7, box.y + box.height * 0.5);
  const offCentre = await zoom.evaluate((z) => {
    const i = z.querySelector('img').getBoundingClientRect(), r = z.getBoundingClientRect();
    return Math.abs(i.left + i.width * 0.7 - (r.left + r.width / 2));
  });
  ok(offCentre < 4, 'the zoom centres on the tapped point', offCentre);
  ok(await width() > small * 2, 'a tap zooms the sketch', [small, await width()]);
  await shot(p, 'zoomed');
  await zoom.tap();
  ok(Math.abs(await width() - small) < 1, 'and another puts it back');
  const whole = await zoom.locator('img').evaluate((i) => Math.abs(i.width / i.height - i.naturalWidth / i.naturalHeight));
  ok(whole < 0.05, 'sketches are whole, not cropped', whole);
  await p.getByRole('button', { name: 'Close' }).filter({ visible: true }).tap();
  ok(!(await viewer(p)), 'the cross closes it');
  await p.locator('#the-bars .diary-title').tap();
  await settle(p);
  ok((await viewer(p)).count === '7/8', 'and it opens on the headline again', await viewer(p));
  await p.getByRole('button', { name: 'Close' }).filter({ visible: true }).tap();

  // Unfold, visit the Guide, come back.
  await bring(p, '#what-broke');
  await p.locator('#what-broke summary').tap();
  ok(await p.locator('#what-broke .diary-body').isVisible(), 'a small point unfolds in place');
  await shot(p, 'unfolded');
  const left = await top(p);
  await p.getByRole('button', { name: 'How to use it' }).tap();
  await p.waitForSelector('.doc-bar-title:text("How to use it")');
  ok(await top(p) === 0, 'the Guide starts at its top', await top(p));
  await p.getByRole('button', { name: 'Development diary' }).tap();
  await p.waitForURL(/docs\/story/);
  await p.waitForTimeout(300);
  ok(Math.abs(await top(p) - left) < 2 && await p.locator('#what-broke .diary-body').isVisible(), 'the diary keeps its place and what was unfolded', [await top(p), left]);
  // The Diagram takes the reader off the page; a reload starts the app again.
  await p.getByRole('link', { name: 'How it works' }).tap();
  await p.waitForURL(/how-it-works/);
  await p.goBack();
  await p.waitForSelector('.diary');
  await p.waitForTimeout(400);
  const kept = async () => Math.abs(await top(p) - left) < 2 && await p.locator('#what-broke .diary-body').isVisible();
  ok(await kept(), 'the place and the open row are there after the Diagram', [await top(p), left]);
  await p.reload();
  await p.waitForSelector('.diary');
  await p.waitForTimeout(600);
  ok(await kept(), 'and after a reload', [await top(p), left]);
  await p.goto(`${B}#/docs/story?at=the-cover`);
  await p.waitForTimeout(600);
  ok(Math.abs(await top(p) - left) > 100 && (await p.locator('#the-cover').boundingBox()).y < 200, 'a link to a section wins over the kept place', [await top(p), left]);
  await p.context().close();

  const old = await open(b, { at: '?at=what-broke' });
  ok(await old.locator('#what-broke .diary-body').isVisible(), 'an old link to a section opens it');
  await old.context().close();

  // With the large pictures out of reach.
  const off = await open(b);
  await off.route(/\/docs\/diary\/[^/]+\.webp$/, (r) => r.abort());
  await off.locator('#the-bars [data-slide="1"]').tap();
  await settle(off);
  const slide = off.locator('.diary-viewer[open] .diary-slide[aria-label="2 of 8"]');
  ok(await slide.getByText('Needs a connection the first time').isVisible() && !(await slide.locator('img').isVisible()) && await slide.getByText('Top left as it was').isVisible(), 'a picture that cannot load says so, with its caption');
  await shot(off, 'no-connection');
  await off.context().close();
}

/** What sticks out of each slide of one big point, looked at one by one. */
const sticksOut = (p, id) => p.evaluate(async (id) => {
  const track = document.querySelector(`#${id} .diary-track`);
  const found = [];
  for (const [i, slide] of [...track.querySelectorAll('.diary-slide')].entries()) {
    track.scrollTo({ left: i * track.clientWidth, behavior: 'instant' });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const frame = slide.getBoundingClientRect();
    const wide = [...slide.querySelectorAll('*')].find((e) => {
      const r = e.getBoundingClientRect();
      return !e.closest('.doc-table table') && r.width && (r.right > frame.right + 1 || r.left < frame.left - 1);
    });
    if (slide.scrollWidth > slide.clientWidth || wide) found.push(`${id} ${i + 1} ${wide?.tagName ?? ''}`);
  }
  return found;
}, id);

/** Nothing wider than the screen, on the page or in any slide, with everything unfolded. */
async function fits(b, name, options) {
  const p = await open(b, options);
  await p.evaluate(() => document.querySelectorAll('.diary details').forEach((d) => (d.open = true)));
  const page = await p.evaluate(() => {
    const s = document.querySelector('.doc-scroll');
    return s.scrollWidth - s.clientWidth;
  });
  const slides = [];
  for (const id of await p.locator('.diary-big').evaluateAll((l) => l.map((x) => x.id))) {
    await p.locator(`#${id} .diary-open`).evaluate((o) => o.click());
    slides.push(...await sticksOut(p, id));
    const nav = await p.evaluate((id) => document.querySelector(`#${id} .diary-nav`).getBoundingClientRect().bottom - innerHeight, id);
    if (nav > 1) slides.push(`${id} buttons off screen`);
    await p.keyboard.press('Escape');
  }
  ok(page <= 0 && !slides.length, `${name}: no sideways overflow`, [page, slides]);
  await p.evaluate(() => document.querySelectorAll('.diary details').forEach((d) => (d.open = false)));
  await bring(p, '.diary');
  await shot(p, `${name}-timeline`);
  await p.locator('#the-bars .diary-open').evaluate((o) => o.click());
  await settle(p);
  await shot(p, `${name}-full`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch();
  const narrow = { ...devices['Pixel 7'], viewport: { width: 384, height: 800 } };
  const desktop = { viewport: { width: 1280, height: 900 } };
  await phone(b);
  await Promise.all([
    fits(b, '412-dark', { scheme: 'dark' }),
    fits(b, '384-light', { device: narrow }),
    fits(b, '384-130', { device: narrow, text: 130 }),
    fits(b, '384-200-dark', { device: narrow, text: 200, scheme: 'dark' }),
    fits(b, 'desktop', { device: desktop }),
  ]);
  await b.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

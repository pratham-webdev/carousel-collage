// Browser check for the development diary: the tabs for its story, timeline and
// changelog, links between them, keeping your place (also over a reload), pictures, and no
// sideways overflow.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-diary.cjs
// BASE sets the app URL. SHOTS saves screenshots to that folder.
const { chromium, devices } = require('playwright');
const B = process.env.BASE ?? 'http://localhost:4173/';
let bad = 0;
const ok = (c, n, x = '') => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' ' + JSON.stringify(x)}`); };

async function open(b, slug, { scheme = 'light', device = devices['Pixel 7'], text = 100 } = {}) {
  const p = await (await b.newContext({ ...device, colorScheme: scheme, serviceWorkers: 'block' })).newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => ok(false, 'page error', e.message));
  p.on('response', (r) => r.status() >= 400 && ok(false, 'missing file', r.url()));
  await p.goto(`${B}#/docs/${slug}`);
  await p.waitForSelector('.doc h1');
  if (text !== 100) await p.addStyleTag({ content: `html { font-size: ${text}% }` });
  await p.waitForTimeout(300);
  return p;
}
const shot = async (p, n) => { if (process.env.SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
const top = (p) => p.evaluate(() => document.querySelector('.doc-scroll').scrollTop);
const title = (p) => p.locator('.doc-bar-title').textContent();
const current = (p) => p.locator('.doc-dock [aria-current]').getAttribute('aria-label');
/** Wait for a smooth scroll to end. */
const still = async (p) => { for (let a = -1, b = await top(p); a !== b; ) { await p.waitForTimeout(300); a = b; b = await top(p); } };
const settle = (p) => p.waitForTimeout(500);

async function phone(b) {
  const p = await open(b, 'story');
  ok(await title(p) === 'Development diary', 'the page is called Development diary', await title(p));
  const tools = await p.locator('.doc-dock .doc-tool').allTextContents();
  ok(tools.join() === 'Contents,Guide,Diary,Diagram', 'they share one place in the bar', tools);
  const parts = p.locator('.doc-parts');
  const part = () => parts.locator('[aria-current]').textContent();
  const go = async (name) => { await parts.getByRole('button', { name }).tap(); await settle(p); };
  ok((await parts.locator('button').allTextContents()).join() === 'Story,Timeline,Changelog' && await part() === 'Story', 'tabs for the three pages', await part());
  await shot(p, 'diary');
  await p.evaluate(() => (document.querySelector('.doc-scroll').scrollTop = 600));
  await go('Timeline');
  ok(await part() === 'Timeline' && await title(p) === 'Development diary' && await current(p) === 'Development diary' && await top(p) === 0, 'the timeline opens at its top, still in the diary', [await part(), await title(p), await top(p)]);
  const days = await p.locator('.doc h2').allTextContents();
  ok(days.join() === '23 December,22 December,21 December', 'three days, newest first', days);
  await shot(p, 'timeline');

  // Contents reaches any entry, and lists no rounds.
  await p.getByRole('button', { name: 'Contents' }).tap();
  ok(!(await p.locator('.doc-menu li').allTextContents()).some((t) => /^Round/.test(t)), 'contents lists entries, not rounds');
  await shot(p, 'contents');
  await p.locator('.doc-menu').getByRole('button', { name: 'What broke' }).tap();
  await still(p);
  const y = (await p.getByRole('heading', { name: 'What broke' }).boundingBox()).y;
  ok(y > 0 && y < 200, 'and goes to it', y);
  const place = await top(p);
  await p.reload(); await p.waitForSelector('.doc h1'); await settle(p);
  ok(Math.abs(await top(p) - place) < 2, 'a reload keeps the place', [await top(p), place]);

  // To a release and back.
  await p.locator('.doc a[href*="release-10-"]').tap(); await settle(p);
  const release = await p.getByRole('heading', { name: 'Release 10' }).boundingBox();
  ok(await part() === 'Changelog' && release.y > 0 && release.y < 200, 'a release link opens the changelog there', [await part(), release]);
  await shot(p, 'changelog');
  await p.goBack(); await settle(p);
  ok(await part() === 'Timeline' && await top(p) > 1000, 'Back returns to the same place in the timeline', [await part(), await top(p)]);
  await go('Story');
  ok(Math.abs(await top(p) - 600) < 2, 'the story kept its place too', await top(p));
  ok(await p.getByRole('link', { name: 'Back to home' }).isVisible(), 'the arrow leads home');
  await p.getByRole('button', { name: 'How to use it' }).tap(); await settle(p);
  ok(!(await parts.isVisible()) && await p.locator('.doc-where').isVisible(), 'the Guide has no such row');
  await p.context().close();

  // Every link inside the reader leads somewhere.
  const all = await open(b, 'timeline');
  const links = await all.locator('.doc a[href*="?at="]').evaluateAll((l) => l.map((a) => new URLSearchParams(a.hash.split('?')[1]).get('at')));
  await all.goto(`${B}#/docs/changelog`); await settle(all);
  const lost = await all.evaluate((ids) => ids.filter((id) => !document.getElementById(id)), links);
  ok(links.length > 9 && !lost.length, 'every release link has its release', [links.length, lost]);
  const releases = (await all.locator('.doc h3').allTextContents()).map((t) => Number(/Release (\d+)/.exec(t)[1]));
  ok(releases.every((n, i) => n === releases.length - i), 'every release is listed once, newest first', releases);
  await all.context().close();
}

/** Nothing wider than the screen, and every picture loads whole. */
async function fits(b, name, options) {
  for (const slug of ['story', 'timeline', 'changelog']) {
    const p = await open(b, slug, options);
    const found = await p.evaluate(async () => {
      const s = document.querySelector('.doc-scroll');
      const pictures = [...s.querySelectorAll('.doc img')].filter((i) => getComputedStyle(i).display !== 'none');
      pictures.forEach((i) => (i.loading = 'eager'));
      await Promise.all(pictures.map((i) => i.decode().catch(() => {})));
      const edge = s.getBoundingClientRect().left + s.clientWidth + 1;
      return {
        over: Math.max(...[s, ...document.querySelectorAll('.doc-parts, .doc-parts button, .doc-bar')].map((e) => e.scrollWidth - e.clientWidth)),
        wide: [...s.querySelectorAll('.doc *')].filter((e) => !e.closest('.doc-table table') && e.getBoundingClientRect().right > edge).map((e) => e.outerHTML.slice(0, 80)),
        broken: pictures.filter((i) => !i.naturalWidth || Math.abs(i.clientWidth / i.clientHeight - i.naturalWidth / i.naturalHeight) > 0.05).map((i) => i.src),
      };
    });
    ok(found.over <= 0 && !found.wide.length && !found.broken.length, `${name} ${slug}: fits, pictures whole`, found);
    await shot(p, `${name}-${slug}`);
    await p.context().close();
  }
}

(async () => {
  const b = await chromium.launch();
  const narrow = { ...devices['Pixel 7'], viewport: { width: 384, height: 800 } };
  await Promise.all([
    phone(b),
    fits(b, '412-dark', { scheme: 'dark' }),
    fits(b, '384-130', { device: narrow, text: 130 }),
    fits(b, '384-200-dark', { device: narrow, text: 200, scheme: 'dark' }),
    fits(b, 'desktop', { device: { viewport: { width: 1280, height: 900 } } }),
  ]);
  await b.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

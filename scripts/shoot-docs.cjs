// Retakes the guide's pictures in public/docs/, in light and dark, on a Pixel 7
// screen, with painted sample photos.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/shoot-docs.cjs        (needs Playwright with Chromium)
const { chromium, devices } = require('playwright');
const { writeFileSync } = require('node:fs');
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const PAINT = () => {
  const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
    const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 14; d.data[i] += n; d.data[i+1] += n; d.data[i+2] += n; } x.putImageData(d, 0, 0);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]; };
  const lin = (x, x0, y0, x1, y1, stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  const ridge = (x, w, h, base, amp, col, seed) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 8) x.lineTo(i, base + Math.sin(i / 90 + seed) * amp + Math.sin(i / 37 + seed * 3) * amp * 0.35 + Math.sin(i / 13 + seed) * amp * 0.08); x.lineTo(w, h); x.fill(); };
  return [
    mk(1600, 1200, (x, w, h) => { x.fillStyle = lin(x, 0, 0, 0, h * 0.62, [[0, '#2b2f63'], [0.45, '#c8577a'], [0.8, '#f6a65b'], [1, '#ffd89a']]); x.fillRect(0, 0, w, h);
      const s = x.createRadialGradient(w * 0.62, h * 0.6, 10, w * 0.62, h * 0.6, 260); s.addColorStop(0, 'rgba(255,240,200,1)'); s.addColorStop(0.25, 'rgba(255,214,150,.8)'); s.addColorStop(1, 'rgba(255,180,120,0)'); x.fillStyle = s; x.fillRect(0, 0, w, h);
      x.fillStyle = lin(x, 0, h * 0.62, 0, h, [[0, '#d77b63'], [0.3, '#5a3d6b'], [1, '#1d1b3b']]); x.fillRect(0, h * 0.62, w, h);
      for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,${200 + Math.random() * 40},160,${0.15 + Math.random() * 0.35})`; const yy = h * 0.63 + Math.random() * h * 0.3; x.fillRect(w * 0.62 - 140 + Math.random() * 280 * (1 - (yy - h * 0.63) / h), yy, 30 + Math.random() * 120, 3); } }),
    mk(1600, 1200, (x, w, h) => { x.fillStyle = lin(x, 0, 0, 0, h, [[0, '#9cc7e6'], [0.5, '#dfe9ef'], [1, '#f3efe6']]); x.fillRect(0, 0, w, h);
      ridge(x, w, h, h * 0.42, 120, '#8aa0b8', 1); ridge(x, w, h, h * 0.55, 90, '#5e7690', 4); ridge(x, w, h, h * 0.68, 70, '#3b5168', 2); ridge(x, w, h, h * 0.82, 50, '#223345', 7); }),
    mk(1600, 1200, (x, w, h) => { x.fillStyle = lin(x, 0, 0, 0, h * 0.5, [[0, '#f1c7a2'], [1, '#f7e2c4']]); x.fillRect(0, 0, w, h);
      ridge(x, w, h, h * 0.5, 60, '#e1a46e', 2); ridge(x, w, h, h * 0.62, 80, '#cf8650', 5); ridge(x, w, h, h * 0.76, 70, '#b5683a', 1); ridge(x, w, h, h * 0.9, 50, '#8f4c28', 3); }),
    mk(1600, 1200, (x, w, h) => { x.fillStyle = lin(x, 0, 0, 0, h, [[0, '#0b1026'], [0.7, '#27265a'], [1, '#3a2d5c']]); x.fillRect(0, 0, w, h);
      let px = 0; while (px < w) { const bw = 60 + Math.random() * 120, bh = 250 + Math.random() * 600; x.fillStyle = `hsl(240,25%,${8 + Math.random() * 8}%)`; x.fillRect(px, h - bh, bw, bh);
        for (let yy = h - bh + 14; yy < h - 10; yy += 22) for (let xx = px + 8; xx < px + bw - 10; xx += 16) if (Math.random() < 0.38) { x.fillStyle = Math.random() < 0.8 ? '#ffd27a' : '#9fd4ff'; x.fillRect(xx, yy, 8, 11); }
        px += bw + 4; } }),
    mk(1600, 1200, (x, w, h) => { x.fillStyle = lin(x, 0, 0, 0, h, [[0, '#cfe3c5'], [0.5, '#7fa173'], [1, '#2e4a2d']]); x.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) for (let i = 0; i < 26; i++) { const tx = Math.random() * w, ty = h * (0.35 + k * 0.17), th = 220 + k * 120; x.fillStyle = ['#5d7f57', '#456a44', '#2f5131', '#1d3820'][k]; x.beginPath(); x.moveTo(tx, ty - th * 0.6); x.lineTo(tx - th * 0.18, ty + th * 0.4); x.lineTo(tx + th * 0.18, ty + th * 0.4); x.fill(); } }),
    mk(1600, 1200, (x, w, h) => { x.fillStyle = lin(x, 0, 0, 0, h * 0.45, [[0, '#7cc4e4'], [1, '#c8eaf2']]); x.fillRect(0, 0, w, h);
      x.fillStyle = lin(x, 0, h * 0.45, 0, h * 0.7, [[0, '#1f8fb0'], [1, '#55c2c9']]); x.fillRect(0, h * 0.45, w, h);
      x.fillStyle = '#f0e0c0'; x.beginPath(); x.moveTo(0, h * 0.72); for (let i = 0; i <= w; i += 10) x.lineTo(i, h * 0.72 + Math.sin(i / 140) * 22 + i * 0.08); x.lineTo(w, h); x.lineTo(0, h); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 5; x.beginPath(); for (let i = 0; i <= w; i += 10) x.lineTo(i, h * 0.715 + Math.sin(i / 140) * 22 + i * 0.08); x.stroke(); }),
  ];
};
const at = (path) => new URL(path, BASE).href;
async function shoot(browser, scheme) {
  const page = await (await browser.newContext({ ...devices['Pixel 7'], colorScheme: scheme })).newPage();
  await page.goto(BASE);
  const photos = await page.evaluate(PAINT);
  const files = [0, 1, 4, 2].map((i) => ({ name: `IMG_${i}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(photos[i], 'base64') }));
  const save = async (name) => {
    const png = (await page.screenshot()).toString('base64');
    const webp = await page.evaluate(async (src) => {
      const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
      const c = document.createElement('canvas'); c.width = 560; c.height = Math.round((560 * img.height) / img.width);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', 0.85).split(',')[1];
    }, png);
    writeFileSync(`public/docs/${name}-${scheme}.webp`, Buffer.from(webp, 'base64'));
  };
  await page.goto(at('?debug#/make')); await page.waitForSelector('.make-start'); await page.waitForTimeout(300); await save('make');
  await page.goto(at('?debug#/new/good-things-3')); await page.waitForURL(/#\/p\//); await page.waitForSelector('canvas');
  await page.setInputFiles('[data-testid="photo-input"]', files);
  await page.waitForFunction(() => Object.keys(window.__collage.store.getState().fills).length === 4);
  const select = (kind) => page.evaluate((k) => { const s = window.__collage.store.getState(); s.select(s.doc.elements.find((e) => e.kind === k).id); }, kind);
  await select('text'); await page.getByRole('button', { name: 'Text colour' }).click(); await page.waitForTimeout(700); await save('colour');
  await select('photoFrame'); await page.getByRole('button', { name: 'Crop photo' }).click(); await page.waitForTimeout(700); await save('crop');
  await page.getByRole('button', { name: 'Film', exact: true }).click(); await page.locator('.look', { hasText: 'Reel' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.look').length === 8 && !document.querySelector('.look.busy')); await page.waitForTimeout(700); await save('film');
  await page.getByRole('button', { name: 'Undo' }).click(); await page.getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Settings' }).click(); await page.getByRole('button', { name: 'Save as template' }).click();
  await page.waitForSelector('.save-pic, [role=dialog], dialog[open]'); await page.waitForTimeout(1200); await save('save');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('button', { name: 'Choose…' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.pick img').length === 3 && document.querySelector('.xp-slide img'));
  await page.locator('.picks').getByText('Slide 3', { exact: true }).click(); await page.waitForTimeout(500); await save('export');
}
(async () => {
  const browser = await chromium.launch();
  await Promise.all(['light', 'dark'].map((s) => shoot(browser, s)));
  await browser.close();
})();

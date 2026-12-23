// Writes src/fonts/nameWidths.ts: how wide each bundled font's name is in its own
// face, in ems, so the font menu can size a tile before the face has loaded.
// Run after adding a font:  node scripts/measure-font-names.cjs
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
(async () => {
  const source = fs.readFileSync(path.join(root, 'src/fonts/bundled.ts'), 'utf8');
  // The imports and entries gen-bundled-fonts.mjs writes: each family's upright face file nearest weight 400.
  const files = Object.fromEntries([...source.matchAll(/^import (f\d+) from "(.+?)\?url";/gm)].map(([, v, p]) => [v, path.join(root, 'node_modules', p)]));
  const fonts = [...source.matchAll(/\{ family: "(.+?)".*?weights: \[(.*?)\].*?faces: \[([\s\S]*?)\n  \] \},/g)].map(([, family, list, faces]) => {
    const weight = list.split(',').map(Number).reduce((a, b) => (Math.abs(b - 400) < Math.abs(a - 400) ? b : a));
    const face = [...faces.matchAll(/style: "normal", weight: "(.+?)", url: (f\d+)/g)]
      .find(([, range]) => { const [lo, hi = lo] = range.split(' ').map(Number); return weight >= lo && weight <= hi; });
    return { family, weight, range: face[1], file: files[face[2]] };
  });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const widths = {};
  for (const { family, weight, range, file } of fonts) {
    const data = fs.readFileSync(file).toString('base64');
    widths[family] = await page.evaluate(async ({ family, weight, range, data }) => {
      const face = new FontFace(family, `url(data:font/woff2;base64,${data})`, { weight: range });
      document.fonts.add(await face.load());
      // At the size the menu uses, as some fonts change shape with size.
      const span = document.body.appendChild(document.createElement('span'));
      span.style.cssText = `font: ${weight} 18px "${family}"; white-space: nowrap`;
      span.textContent = family;
      const width = span.getBoundingClientRect().width;
      span.remove();
      return Math.ceil((width / 18) * 100) / 100;
    }, { family, weight, range, data });
  }
  await browser.close();
  const rows = Object.entries(widths).map(([f, w]) => `  ${JSON.stringify(f)}: ${w},`).join('\n');
  fs.writeFileSync(path.join(root, 'src/fonts/nameWidths.ts'),
    `// Made by scripts/measure-font-names.cjs. Each name's width in its own face, in ems.\nexport const NAME_WIDTHS: Record<string, number> = {\n${rows}\n};\n`);
  console.log(`${fonts.length} fonts measured`);
})();

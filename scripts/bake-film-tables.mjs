// Makes the film looks' colour tables in src/photos/tables (CC BY-SA 4.0, see NOTICE.md there).
//   node scripts/bake-film-tables.mjs <folder with the source tables>
// NOTICE.md names each source table, its SHA-256 and every change made here.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../src/photos/tables/", import.meta.url));
const from = process.argv[2];
if (!from) throw new Error("Give the folder that holds the source tables");

/** A source table is 33 points a side, red changing fastest, three bytes a point. */
const N = 33;

/** The source table's colour at r, g, b, each 0 to 1, blended from the eight points around it. */
function look(table, r, g, b) {
  const p = [r, g, b].map((c) => Math.min(1, Math.max(0, c)) * (N - 1));
  const i = p.map((v) => Math.min(N - 2, v | 0));
  const f = p.map((v, k) => v - i[k]);
  const out = [0, 0, 0];
  for (let corner = 0; corner < 8; corner++) {
    const [x, y, z] = [corner & 1, (corner >> 1) & 1, corner >> 2];
    const weight = (x ? f[0] : 1 - f[0]) * (y ? f[1] : 1 - f[1]) * (z ? f[2] : 1 - f[2]);
    const at = (((i[2] + z) * N + i[1] + y) * N + i[0] + x) * 3;
    for (let c = 0; c < 3; c++) out[c] += weight * table[at + c];
  }
  return out;
}

/** The source tables take scene light in this logarithmic coding. */
const code = (light) => (685 + 300 * Math.log10(0.9892 * light + 0.0108)) / 1023;
const grey = (table, light) => look(table, code(light), code(light), code(light));
const mean = (c) => (c[0] + c[1] + c[2]) / 3;

/** `curve`: the scene light for each input level, from another film. */
function bake(table, curve) {
  // Change 1: one level stretch, the same for all three channels. The source stops at about 218.
  const [lo, hi] = [mean(grey(table, 0)), mean(grey(table, 16))];
  const floor = lo > 6 ? 5 : 0;
  const stretch = (v) => Math.min(255, Math.max(0, ((v - lo) * (252 - floor)) / (hi - lo) + floor));

  // Change 2: a phone's photo already has a tone curve. Find the scene light that
  // makes each grey come out as it went in, with a soft toe and shoulder.
  const light = [0];
  for (let i = 0; i < 4000; i++) light.push(10 ** (-4 + (i / 3999) * (Math.log10(16) + 4)));
  light[4000] = 16;
  const comesOut = light.map((x) => mean(grey(table, x).map(stretch)));
  for (let i = 1; i < comesOut.length; i++) comesOut[i] = Math.max(comesOut[i], comesOut[i - 1]);
  const black = comesOut[0];
  const lightFor = (v) => {
    let j = 0;
    while (j < comesOut.length - 1 && comesOut[j + 1] <= v) j++;
    if (v < comesOut[0] || j === comesOut.length - 1) return light[j];
    return light[j] + ((v - comesOut[j]) * (light[j + 1] - light[j])) / (comesOut[j + 1] - comesOut[j]);
  };
  const inputs = curve ?? Array.from({ length: N }, (_, i) => {
    let v = (i * 255) / (N - 1);
    if (v < 40) v = black + 1 + (40 - black - 1) * (v / 40) ** (40 / (40 - black - 1));
    if (v > 200) {
      const s = (v - 200) / 55;
      v = 200 + 55 * (s - 0.2 * s * s);
    }
    return code(lightFor(v));
  });

  // Change 3: every other point is kept, 17 a side.
  const out = new Uint8Array(17 ** 3 * 3);
  let at = 0;
  for (let b = 0; b < N; b += 2) {
    for (let g = 0; g < N; g += 2) {
      for (let r = 0; r < N; r += 2) {
        for (const v of look(table, inputs[r], inputs[g], inputs[b])) out[at++] = Math.min(255, stretch(v) + 0.5);
      }
    }
  }
  return { table: out, curve: inputs };
}

/** Change 4, Sunburn only: a small warm style of our own, not the film's. */
const warm = (table) => table.map((v, i) => Math.floor(8 + (Math.min(255, v * [1.03, 1, 0.92][i % 3]) * 247) / 255 + 0.5));

/**
 * Change 6: a look pushed past its film. `push` multiplies what the film does to a
 * colour, then `colour` and `contrast`; `black` and `white` are where the ends go.
 */
const PUSHED = {
  bold: { push: 1.25 },
  deep: { push: 1.3, colour: 1.12, contrast: 0.2 },
  faded: { push: 1.3, colour: 0.85, black: 22, white: 246, cool: [0, 4, 8] },
};
const bright = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const unit = (v) => Math.min(1, Math.max(0, v / 255));

function pushed(table, { push, colour = 1, contrast = 0, black = 0, white = 255, cool = [0, 0, 0] }) {
  const out = new Uint8Array(table.length);
  for (let i = 0; i < table.length; i += 3) {
    const n = i / 3;
    const was = [n % 17, ((n / 17) | 0) % 17, (n / 289) | 0].map((v) => (v * 255) / 16);
    let c = was.map((v, k) => v + (table[i + k] - v) * push);
    const y = bright(c);
    c = c.map((v) => {
      const x = unit(y + (v - y) * colour);
      return black + (x + contrast * (x * x * (3 - 2 * x) - x)) * (white - black);
    });
    const dark = 1 - unit(bright(c));
    c.forEach((v, k) => (out[i + k] = Math.min(255, Math.max(0, v + cool[k] * dark) + 0.5)));
  }
  return out;
}

// The sources are listed once, in the notice: | table | source file | profile | SHA-256 |
const rows = [...readFileSync(path.join(OUT, "NOTICE.md"), "utf8").matchAll(/^\| `(\w+)\.bin` \| `([\w.]+)` \| `\w+` \| `([0-9a-f]{64})` \|$/gm)];
if (rows.length !== 7) throw new Error(`NOTICE.md lists ${rows.length} tables, not 7`);
let reelCurve; // Reel is listed first.
for (const [, name, file, sha] of rows) {
  const source = readFileSync(path.join(from, file));
  if (createHash("sha256").update(source).digest("hex") !== sha) throw new Error(`${file} is not the listed file`);
  // Change 5: Bold and Deep keep their film's own contrast, measured against Reel's.
  const { table, curve } = bake(source, name === "bold" || name === "deep" ? reelCurve : undefined);
  if (name === "reel") reelCurve = curve;
  writeFileSync(path.join(OUT, `${name}.bin`), name === "sunburn" ? warm(table) : name in PUSHED ? pushed(table, PUSHED[name]) : table);
  console.log(`${name}.bin`);
}

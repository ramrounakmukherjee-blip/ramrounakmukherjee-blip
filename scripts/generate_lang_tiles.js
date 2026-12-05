// Retro pixel-art language tiles matching the git-butterfly style: dark indigo
// boxes, shaded 1px pixel frames, 3x3 language color squares, and 3x5 bitmap text.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { escapeXml, fetchGitHubData } from './lib/github.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = path.join(path.resolve(__dirname, '..'), 'cards');

const SCALE = 3;
const GLYPH_W = 3;
const GLYPH_H = 5;
const TAG_H = GLYPH_H + 4; // 9 logical px tall
const PER_ROW = 3;
const GAP_X = 2;
const GAP_Y = 2;
const PAD_X = 2;
const PAD_Y = 2;
const MAX_LANGUAGES = 6;
const MIN_PERCENT = 3;

const TILE_BG = '#261430';
const TILE_TEXT = '#fff4e1';

// 3x5 pixel bitmap font (A-Z, 0-9, and symbols used in language names).
const GLYPHS = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
  E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
  Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010',
  8: '111101111101111', 9: '111101111001110',
  '+': '000010111010000', '#': '101111101111101', '-': '000000111000000',
  '.': '000000000000010', '/': '001001010100100', _: '000000000000111',
  ' ': '000000000000000',
};

// Fallback used when the GitHub API is unreachable so tiles still render.
const FALLBACK_LANGUAGES = [
  { name: 'TypeScript', percent: 51.74, color: '#3178c6' },
  { name: 'JavaScript', percent: 43.24, color: '#f1e05a' },
  { name: 'Python', percent: 5.02, color: '#3572A5' },
];

function hexToRgb(hex) {
  const clean = (hex || '#888888').replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
}

function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
}

function mix(a, b, t) {
  return [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t));
}

function hashHue(name) {
  return parseInt(createHash('md5').update(name).digest('hex').slice(0, 4), 16) / 65535;
}

function rgbToHsv([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToRgb(h, s, v) {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const [r, g, b] = [
    [v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q],
  ][((i % 6) + 6) % 6];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

// Keep swatches vivid enough to pop on the dark tile background, matching git-butterfly.
function prettify(hex, name = '') {
  let [h, s, v] = rgbToHsv(hexToRgb(hex));
  if (s < 0.12) h = hashHue(name);
  s = Math.min(Math.max(s, 0.5), 0.9);
  v = Math.max(v, 0.74);
  return hsvToRgb(h, s, v);
}

function tilePalette(lang) {
  const swatchRgb = prettify(lang.color || '#888888', lang.name);
  const borderRgb = mix(swatchRgb, [60, 10, 70], 0.3);
  return {
    swatch: rgbToHex(swatchRgb),
    border: rgbToHex(borderRgb),
  };
}

function formatLabel(name) {
  return String(name || '').slice(0, 10).toUpperCase();
}

function textWidth(text) {
  return text.length ? text.length * (GLYPH_W + 1) - 1 : 0;
}

function tileWidth(label) {
  return 7 + textWidth(label) + 3;
}

function textPathData(text, startX, startY) {
  const segs = [];
  let cx = startX;
  for (const ch of text) {
    const g = GLYPHS[ch] ?? GLYPHS[' '];
    for (let row = 0; row < GLYPH_H; row++) {
      let col = 0;
      while (col < GLYPH_W) {
        if (g[row * GLYPH_W + col] === '1') {
          let run = 1;
          while (col + run < GLYPH_W && g[row * GLYPH_W + col + run] === '1') run += 1;
          segs.push(`M${cx + col} ${startY + row}h${run}v1h-${run}z`);
          col += run;
        } else {
          col += 1;
        }
      }
    }
    cx += GLYPH_W + 1;
  }
  return segs.join('');
}

function pickLanguages(stats) {
  const primary = (stats?.primaryLanguages || []).filter(l => l.percent >= MIN_PERCENT);
  if (primary.length) return primary.slice(0, MAX_LANGUAGES);

  const bytes = (stats?.languages || []).filter(l => l.percent >= 5);
  if (bytes.length) return bytes.slice(0, MAX_LANGUAGES);

  return FALLBACK_LANGUAGES;
}

function generateTiles(languages) {
  const items = languages.slice(0, MAX_LANGUAGES).map(lang => {
    const label = formatLabel(lang.name);
    return { lang, label, w: tileWidth(label) };
  });

  const rows = [];
  for (let i = 0; i < items.length; i += PER_ROW) {
    const slice = items.slice(i, i + PER_ROW);
    const width = slice.reduce((sum, t) => sum + t.w, 0) + GAP_X * (slice.length - 1);
    rows.push({ slice, width });
  }

  const maxRowW = rows.reduce((max, r) => Math.max(max, r.width), 0);
  const logicalW = maxRowW + PAD_X * 2;
  const logicalH = PAD_Y * 2 + rows.length * TAG_H + Math.max(0, rows.length - 1) * GAP_Y;

  const rects = [];
  const textPaths = [];

  rows.forEach((row, rowIdx) => {
    let x = Math.round((logicalW - row.width) / 2);
    const y = PAD_Y + rowIdx * (TAG_H + GAP_Y);
    for (const { lang, label, w } of row.slice) {
      const { swatch, border } = tilePalette(lang);
      rects.push(`<rect x="${x}" y="${y}" width="${w}" height="${TAG_H}" fill="${border}"/>`);
      rects.push(`<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${TAG_H - 2}" fill="${TILE_BG}"/>`);
      rects.push(`<rect x="${x + 2}" y="${y + 3}" width="3" height="3" fill="${swatch}"/>`);
      const p = textPathData(label, x + 7, y + 2);
      if (p) textPaths.push(p);
      x += w + GAP_X;
    }
  });

  const textEl = textPaths.length ? `<path fill="${TILE_TEXT}" d="${textPaths.join('')}"/>` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${logicalW * SCALE}" height="${logicalH * SCALE}" viewBox="0 0 ${logicalW} ${logicalH}" shape-rendering="crispEdges" role="img" aria-label="Languages as pixel tiles">
<title>Languages as pixel tiles</title>
<desc>${escapeXml(items.map(t => t.lang.name).join(', '))}</desc>
${rects.join('')}${textEl}
</svg>
`;
}

async function main() {
  const stats = await fetchGitHubData();
  const languages = pickLanguages(stats);
  console.log('Languages:', languages.map(l => `${l.name} (${l.percent}%)`).join(', '));

  fs.mkdirSync(CARDS_DIR, { recursive: true });
  const svg = generateTiles(languages);
  for (const theme of ['dark', 'light']) {
    fs.writeFileSync(path.join(CARDS_DIR, `lang-tiles-${theme}.svg`), svg, 'utf8');
    console.log(`Wrote cards/lang-tiles-${theme}.svg`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

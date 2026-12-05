// Pixel-art language tiles for the koi card: chunky pixel frames, an 8x8 gem
// in each language's color, and the name + percentage in monospace.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { THEMES, escapeXml, fetchGitHubData } from './lib/github.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = path.join(path.resolve(__dirname, '..'), 'cards');

const WIDTH = 400;
const TAG_HEIGHT = 24;
const ROW_GAP = 6;
const PAD = 12;
const MAX_LANGUAGES = 6;

// Used when the API is unreachable so the tiles never render empty.
const FALLBACK_LANGUAGES = [
  { name: 'TypeScript', percent: 60.08, color: '#3178c6' },
  { name: 'JavaScript', percent: 17.94, color: '#f1e05a' },
  { name: 'Python', percent: 13.15, color: '#3572A5' },
  { name: 'HTML', percent: 4.66, color: '#e34c26' },
  { name: 'CSS', percent: 3.43, color: '#663399' },
  { name: 'Jupyter Notebook', percent: 0.52, color: '#DA5B0B' },
];

function rgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
}

function toHex(channels) {
  return `#${channels.map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
}

function shade(hex, factor) {
  return toHex(rgb(hex).map(c => (factor >= 1 ? c + (255 - c) * (factor - 1) : c * factor)));
}

// Classic stepped pixel border: 2px sides with the four corner pixels cut out.
function pixelFrame(x, y, w, h, color) {
  return [
    `<rect x="${x + 2}" y="${y}" width="${w - 4}" height="2" fill="${color}"/>`,
    `<rect x="${x + 2}" y="${y + h - 2}" width="${w - 4}" height="2" fill="${color}"/>`,
    `<rect x="${x}" y="${y + 2}" width="2" height="${h - 4}" fill="${color}"/>`,
    `<rect x="${x + w - 2}" y="${y + 2}" width="2" height="${h - 4}" fill="${color}"/>`,
  ].join('');
}

// 8x8 pixel gem with a lit top-left and a shaded bottom-right.
const GEM = [
  '...##...',
  '..####..',
  '.######.',
  '########',
  '########',
  '.######.',
  '..####..',
  '...##...',
];

function gem(x, y, color) {
  const light = shade(color, 1.35);
  const dark = shade(color, 0.65);
  const parts = [];
  GEM.forEach((row, ry) => {
    [...row].forEach((cell, rx) => {
      if (cell !== '#') return;
      const tone = rx + ry < 7 ? light : rx + ry > 9 ? dark : color;
      parts.push(`<rect x="${x + rx}" y="${y + ry}" width="1" height="1" fill="${tone}"/>`);
    });
  });
  return parts.join('');
}

function tagWidth(lang) {
  const label = `${lang.name} ${Math.round(lang.percent)}%`;
  return Math.round((22 + label.length * 6.6 + 8) * 10) / 10;
}

function generateTiles(languages, themeName) {
  const theme = THEMES[themeName];
  const tags = languages.slice(0, MAX_LANGUAGES);

  const rows = [];
  let row = [];
  let rowWidth = 0;
  for (const lang of tags) {
    const w = tagWidth(lang);
    if (row.length && rowWidth + w + ROW_GAP > WIDTH - PAD * 2) {
      rows.push(row);
      row = [];
      rowWidth = 0;
    }
    row.push({ lang, w });
    rowWidth += w + ROW_GAP;
  }
  if (row.length) rows.push(row);

  const height = PAD * 2 + rows.length * TAG_HEIGHT + (rows.length - 1) * ROW_GAP;

  const body = rows.map((items, ri) => {
    const y = PAD + ri * (TAG_HEIGHT + ROW_GAP);
    let x = PAD;
    return items.map(({ lang, w }) => {
      const label = `${lang.name} ${Math.round(lang.percent)}%`;
      const color = lang.color || '#888888';
      const tag =
        pixelFrame(x, y, w, TAG_HEIGHT, color) +
        gem(x + 7, y + 8, color) +
        `<text x="${x + 19}" y="${y + 16}" font-family="'Courier New',Consolas,monospace" font-size="11" fill="${theme.textColor}">${escapeXml(label)}</text>`;
      x += w + ROW_GAP;
      return tag;
    }).join('');
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="Languages as pixel tiles">
<title>Languages as pixel tiles</title>
<desc>${escapeXml(tags.map(l => `${l.name} ${l.percent}%`).join(', '))}</desc>
${body}
</svg>
`;
}

async function main() {
  const stats = await fetchGitHubData();
  const languages = (stats?.languages?.length ? stats.languages : FALLBACK_LANGUAGES);
  console.log('Languages:', languages.map(l => `${l.name} ${l.percent}%`).join(', '));

  fs.mkdirSync(CARDS_DIR, { recursive: true });
  for (const theme of ['dark', 'light']) {
    const svg = generateTiles(languages, theme);
    fs.writeFileSync(path.join(CARDS_DIR, `lang-tiles-${theme}.svg`), svg, 'utf8');
    console.log(`Wrote cards/lang-tiles-${theme}.svg`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

// Builds assets/tech-<group>-<theme>.svg: one self-hosted, seamlessly
// scrolling ticker per stack category. Replaces the old shields.io badge rows
// with inline SVGs that match the rest of the profile.
//
// Logos come from Simple Icons (CC0 1.0); the paths live in lib/icons.js so
// the generated files make no external requests at all.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TECH_ICONS, TECH_GROUPS } from './lib/icons.js';
import { THEMES, escapeXml } from './lib/github.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const WIDTH = 900;
const HEIGHT = 72;
const ICON = 26;
const ICON_Y = 12;
const LABEL_BASELINE = 56;
const DOT_Y = 25;
const TARGET_ROW = 940; // spread each group so one copy spans the window
const MIN_GAP = 28;
const SPEED = 42; // px per second

const BY_NAME = new Map(TECH_ICONS.map(icon => [icon.name, icon]));

function isDarkColor(hex) {
  const value = parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.2;
}

// Rough advance width for the 11px label, used only for centring and spacing.
function labelWidth(name) {
  return name.length * 6.1 + 4;
}

function itemWidth(icon, gap) {
  return Math.max(ICON, labelWidth(icon.name)) + gap;
}

// Pick the gap for this group so one full pass is at least as wide as the
// 900px window. That keeps a single copy on screen instead of showing the same
// logos twice at once.
function gapFor(icons) {
  const natural = icons.reduce((sum, icon) => sum + Math.max(ICON, labelWidth(icon.name)), 0);
  return Math.max(MIN_GAP, (TARGET_ROW - natural) / icons.length);
}

function renderIcon(item, x, t, dark) {
  const color = dark && isDarkColor(item.color) ? t.textColor : item.color;

  if (item.monogram) {
    return `<g transform="translate(${x.toFixed(1)} ${ICON_Y})">
          <rect width="${ICON}" height="${ICON}" rx="6" fill="${color}"/>
          <text x="${ICON / 2}" y="${ICON / 2 + 3}" text-anchor="middle" font-family="'Segoe UI', Ubuntu, Sans-Serif" font-size="7.5" font-weight="700" fill="#111111">${item.monogram}</text>
        </g>`;
  }

  const scale = ICON / 24;
  return `<g transform="translate(${x.toFixed(1)} ${ICON_Y}) scale(${scale.toFixed(4)})">
          <path d="${item.path}" fill="${color}"/>
        </g>`;
}

function buildRow(icons, t, dark, gap) {
  let cursor = 0;

  return icons.map(item => {
    const width = itemWidth(item, gap);
    const center = cursor + (width - gap) / 2;
    const iconX = center - ICON / 2;
    const dotX = cursor + width - gap / 2;

    const icon = renderIcon(item, iconX, t, dark);
    const label = `<text x="${center.toFixed(1)}" y="${LABEL_BASELINE}" text-anchor="middle" font-family="'Segoe UI', Ubuntu, Sans-Serif" font-size="11" font-weight="500" fill="${t.textColor}" opacity="0.9">${item.name}</text>`;
    const dot = `<circle cx="${dotX.toFixed(1)}" cy="${DOT_Y}" r="1.4" fill="${dark ? '#ffffff' : '#1f2328'}" opacity="0.12"/>`;

    cursor += width;
    return `${icon}
        ${label}
        ${dot}`;
  }).join('\n        ');
}

function rowWidthOf(icons, gap) {
  return icons.reduce((sum, icon) => sum + itemWidth(icon, gap), 0);
}

function generate(group, themeName) {
  const t = THEMES[themeName];
  const dark = themeName === 'dark';
  const icons = group.names.map(name => {
    const icon = BY_NAME.get(name);
    if (!icon) throw new Error(`Unknown icon "${name}" in group "${group.id}"`);
    return icon;
  });

  const gap = gapFor(icons);
  const row = buildRow(icons, t, dark, gap);
  const rowWidth = rowWidthOf(icons, gap);
  const duration = (rowWidth / SPEED).toFixed(1);

  // Repeat the row enough times that the 900px window is always covered,
  // then animate by exactly one row so the loop has no visible seam.
  const copies = Math.ceil(1 + WIDTH / rowWidth);
  const uses = Array.from({ length: copies }, (_, i) =>
    `<use href="#row" x="${(i * rowWidth).toFixed(1)}"/>`
  ).join('\n      ');

  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="titleId descId">
  <title id="titleId">${escapeXml(group.title)} ticker</title>
  <desc id="descId">Scrolling row of ${escapeXml(group.title.toLowerCase())}: ${escapeXml(icons.map(i => i.name).join(', '))}.</desc>
  <style>
    .track { animation: scroll ${duration}s linear infinite; }
    @keyframes scroll { from { transform: translateX(0); } to { transform: translateX(-${rowWidth.toFixed(1)}px); } }
    @media (prefers-reduced-motion: reduce) { .track { animation: none; } }
  </style>

  <defs>
    <g id="row">
        ${row}
    </g>
    <linearGradient id="edge" x1="0" y1="0" x2="${WIDTH}" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#000000"/>
      <stop offset="0.06" stop-color="#ffffff"/>
      <stop offset="0.94" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#000000"/>
    </linearGradient>
    <mask id="edgeMask">
      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#edge)"/>
    </mask>
  </defs>

  <g mask="url(#edgeMask)">
    <g class="track">
      ${uses}
    </g>
  </g>
</svg>
`;
}

function main() {
  for (const group of TECH_GROUPS) {
    for (const theme of ['dark', 'light']) {
      const file = path.join(ROOT, 'assets', `tech-${group.id}-${theme}.svg`);
      fs.writeFileSync(file, generate(group, theme), 'utf8');
      console.log(`Wrote ${path.relative(ROOT, file)}`);
    }
  }
}

main();

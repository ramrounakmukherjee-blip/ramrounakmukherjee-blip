// Builds assets/monsoon.svg: a night paddy field where every raindrop is a
// contribution, and each rice clump grows with that week's activity.
//
// The scene is a self-contained animated SVG (CSS animations, no JavaScript),
// so it stays crisp at any size and weighs a fraction of a GIF.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { fetchGitHubData, escapeXml } from './lib/github.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(path.resolve(__dirname, '..'), 'assets', 'monsoon.svg');

const WIDTH = 900;
const HEIGHT = 300;
const SEED = 20261202;

// Small deterministic PRNG so the scene is stable between runs.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function terrace(top, height, fill, edge) {
  const y = top;
  const d = `M0 ${y} C150 ${y - 5} 300 ${y + 4} 450 ${y - 2} S750 ${y - 6} 900 ${y + 1} L900 ${y + height} L0 ${y + height} Z`;
  const line = `M0 ${y} C150 ${y - 5} 300 ${y + 4} 450 ${y - 2} S750 ${y - 6} 900 ${y + 1}`;
  return `<path d="${d}" fill="${fill}"/>
    <path d="${line}" fill="none" stroke="${edge}" stroke-width="1.2" opacity="0.55"/>`;
}

function buildRain(days, random) {
  const plan = [];
  let totalDrops = 0;

  for (const day of days) {
    if (day.count === 0) continue;
    // Weight the rain by contributions: a 122-commit day becomes a storm cell,
    // a one-commit day is a single thin streak. Capped so the SVG stays light.
    const n = Math.min(day.count, 18);
    totalDrops += n;
    plan.push({ day, n });
  }

  const drops = [];
  let index = 0;

  for (const { day, n } of plan) {
    for (let d = 0; d < n; d += 1) {
      // Space drops by contribution order, not by calendar day, so a year with
      // bursts still reads as one continuous monsoon instead of a dry sky.
      const x = 6 + (index / Math.max(1, totalDrops - 1)) * 888 + (random() - 0.5) * 3.2;
      const length = 5 + Math.min(day.count, 20) * 0.3 + random() * 4;
      const opacity = 0.12 + Math.min(day.count, 20) * 0.022 + random() * 0.08;
      const duration = (1.4 + random() * 1.3).toFixed(2);
      const delay = (-random() * 3).toFixed(2);

      drops.push(
        `<rect class="drop" x="${x.toFixed(1)}" y="-18" width="1.1" height="${length.toFixed(1)}" rx="0.55" fill="#8fe3d0" opacity="${opacity.toFixed(2)}" style="animation-duration:${duration}s;animation-delay:${delay}s"/>`
      );
      index += 1;
    }
  }

  return drops.join('\n      ');
}

function buildField(weeks, random) {
  const spacing = 880 / Math.max(1, weeks.length - 1);
  const rows = [];

  weeks.forEach((total, w) => {
    const x = 10 + w * spacing;
    const height = 16 + Math.min(total, 30) * 1.9;

    // Back row: two short, near-vertical stalks in the middle distance.
    for (let b = 0; b < 2; b += 1) {
      const bx = x + (b - 0.5) * 3 + (random() - 0.5) * 1.2;
      const bh = height * (0.3 + random() * 0.12);
      rows.push(
        `<path d="M${bx.toFixed(1)} 272 Q${(bx - 0.8).toFixed(1)} ${(272 - bh * 0.6).toFixed(1)} ${(bx - 0.5).toFixed(1)} ${(272 - bh).toFixed(1)}" stroke="#2c6f5b" stroke-width="1" fill="none" opacity="0.6"/>`
      );
    }

    // Front row: three clean curved stalks per weekly clump.
    const baseY = 298;
    for (let s = 0; s < 3; s += 1) {
      const offset = (s - 1) * 3 + (random() - 0.5) * 1.4;
      const stalkHeight = height * (0.82 + random() * 0.18);
      const lean = offset * 0.55;
      rows.push(
        `<path d="M${(x + offset).toFixed(1)} ${baseY} Q${(x + offset + lean).toFixed(1)} ${(baseY - stalkHeight * 0.55).toFixed(1)} ${(x + offset + lean * 1.5).toFixed(1)} ${(baseY - stalkHeight).toFixed(1)}" stroke="${s === 1 ? '#5cc08f' : '#46a87d'}" stroke-width="1.25" fill="none" opacity="${(0.62 + random() * 0.28).toFixed(2)}"/>`
      );
    }

    // A golden ear cluster on strong weeks.
    if (height > 44) {
      for (let e = 0; e < 3; e += 1) {
        const ex = x + (e - 1) * 2.2 + (random() - 0.5) * 1.6;
        const ey = baseY - height * (0.94 + random() * 0.06);
        rows.push(
          `<ellipse cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" rx="1.2" ry="2.8" fill="#c9b45c" opacity="${(0.6 + random() * 0.3).toFixed(2)}"/>`
        );
      }
    }
  });

  return rows.join('\n      ');
}

function buildStars(random) {
  return Array.from({ length: 46 }, () => {
    const x = 12 + random() * (WIDTH - 24);
    const y = 10 + random() * 150;
    const r = (0.5 + random() * 0.9).toFixed(2);
    const opacity = (0.12 + random() * 0.5).toFixed(2);
    const twinkle = random() > 0.72
      ? ` class="twinkle" style="animation-delay:${(-random() * 4).toFixed(1)}s;animation-duration:${(2.5 + random() * 3).toFixed(1)}s"`
      : '';
    return `<circle${twinkle} cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#d7f0ea" opacity="${opacity}"/>`;
  }).join('\n      ');
}

function buildFireflies(random) {
  return Array.from({ length: 11 }, () => {
    const x = 30 + random() * 840;
    const y = 250 + random() * 40;
    const delay = (-random() * 6).toFixed(1);
    const duration = (4 + random() * 4).toFixed(1);
    return `<circle class="firefly" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1 + random() * 1.2).toFixed(1)}" fill="#ffd479" opacity="0.35" style="animation-delay:${delay}s;animation-duration:${duration}s"/>`;
  }).join('\n      ');
}

function buildRipples(random) {
  return Array.from({ length: 12 }, () => {
    const x = 20 + random() * 860;
    const y = 288 + random() * 8;
    const rx = 5 + random() * 10;
    const delay = (-random() * 4).toFixed(1);
    return `<ellipse class="ripple" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="1.8" fill="none" stroke="#7fd6b8" stroke-width="0.9" opacity="0" style="animation-delay:${delay}s"/>`;
  }).join('\n      ');
}

function generate(stats) {
  const random = mulberry32(SEED);
  const days = (stats.days || []).slice(-365);
  const activeDays = days.filter(day => day.count > 0).length;

  // 52-ish weekly clumps; the last partial week is folded in.
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7).reduce((sum, day) => sum + day.count, 0));
  }

  const streak = stats.streaks?.longest ?? 0;
  const firstDate = days[0]?.date || '';
  const lastDate = days[days.length - 1]?.date || '';
  const range = firstDate && lastDate ? `${firstDate} to ${lastDate}` : 'the last year';

  const label = [
    'MONSOON',
    `${stats.totalContributions} contributions across ${days.length} days`,
    `${activeDays} active days / best streak ${streak} days`,
  ];

  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="titleId descId">
  <title id="titleId">Monsoon — a year of commits as rain over a paddy field</title>
  <desc id="descId">${escapeXml(range)}. ${stats.totalContributions} contributions on ${activeDays} active days. Each raindrop is a contribution; each rice clump grows with that week's activity.</desc>
  <style>
    .drop { animation-name: fall; animation-timing-function: linear; animation-iteration-count: infinite; }
    .ripple { transform-box: fill-box; transform-origin: center; animation: ripple 3.6s ease-out infinite; }
    .firefly { animation: drift 6s ease-in-out infinite; }
    .twinkle { animation: twinkle 4s ease-in-out infinite; }
    @keyframes fall { from { transform: translateY(-16px); } to { transform: translateY(330px); } }
    @keyframes ripple { 0% { transform: scale(0.35); opacity: 0.5; } 100% { transform: scale(1.7); opacity: 0; } }
    @keyframes drift { 0%, 100% { transform: translate(0, 0); opacity: 0.2; } 50% { transform: translate(7px, -12px); opacity: 0.95; } }
    @keyframes twinkle { 0%, 100% { opacity: 0.15; } 50% { opacity: 0.7; } }
    .tag { font: 600 12px 'Segoe UI', Ubuntu, Sans-Serif; letter-spacing: 5px; fill: #8fe3d0; }
    .meta { font: 400 12px 'Segoe UI', Ubuntu, Sans-Serif; fill: #74ab9f; }
    @media (prefers-reduced-motion: reduce) {
      .drop { animation: none !important; transform: translateY(150px) !important; }
      .ripple, .firefly, .twinkle { animation: none !important; }
    }
  </style>

  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="220" gradientUnits="userSpaceOnUse">
      <stop stop-color="#06151b"/>
      <stop offset="0.55" stop-color="#0a2429"/>
      <stop offset="1" stop-color="#0e3336"/>
    </linearGradient>
    <radialGradient id="moonGlow" cx="0.5" cy="0.5" r="0.5">
      <stop stop-color="#f2e6c4" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#f2e6c4" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="water" x1="0" y1="284" x2="0" y2="300" gradientUnits="userSpaceOnUse">
      <stop stop-color="#1d5c4d"/>
      <stop offset="1" stop-color="#0b2a28"/>
    </linearGradient>
    <radialGradient id="horizon" cx="0.5" cy="0.5" r="0.5">
      <stop stop-color="#2a8a74" stop-opacity="0.3"/>
      <stop offset="1" stop-color="#2a8a74" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#sky)"/>
  <circle cx="756" cy="66" r="70" fill="url(#moonGlow)"/>
  <circle cx="756" cy="66" r="25" fill="#f2e6c4" opacity="0.92"/>
  <circle cx="748" cy="60" r="4.5" fill="#e3d3a8" opacity="0.55"/>
  <circle cx="763" cy="73" r="3" fill="#e3d3a8" opacity="0.45"/>
  <circle cx="758" cy="55" r="2.2" fill="#e3d3a8" opacity="0.4"/>

  <g>
      ${buildStars(random)}
  </g>

  <ellipse cx="620" cy="214" rx="430" ry="68" fill="url(#horizon)"/>
  <ellipse cx="430" cy="226" rx="470" ry="16" fill="#8fe3d0" opacity="0.035"/>

  <path d="M0 206 C120 188 220 201 330 192 S520 176 640 193 S800 181 900 197 L900 224 L0 224 Z" fill="#14413c"/>
  <path d="M0 216 C140 205 260 214 380 207 S600 199 720 210 S840 204 900 212 L900 236 L0 236 Z" fill="#103533" opacity="0.92"/>

  <g>
      ${buildRain(days, random)}
  </g>

  <g>
      ${terrace(232, 28, '#123f37', '#2b7a63')}
      ${terrace(256, 26, '#174d42', '#328a6d')}
      ${terrace(280, 20, '#1d5c4d', '#3d9b7b')}
  </g>

  <rect x="0" y="284" width="${WIDTH}" height="16" fill="url(#water)"/>
  <g opacity="0.2">
      <ellipse cx="756" cy="290" rx="34" ry="1.4" fill="#f2e6c4"/>
      <ellipse cx="748" cy="294" rx="20" ry="1" fill="#f2e6c4"/>
      <ellipse cx="762" cy="297" rx="12" ry="0.8" fill="#f2e6c4"/>
  </g>
  <g>
      ${buildRipples(random)}
  </g>

  <g>
      ${buildField(weeks, random)}
  </g>

  <g>
      ${buildFireflies(random)}
  </g>

  <text class="tag" x="26" y="38">${label[0]}</text>
  <text class="meta" x="26" y="57">${escapeXml(label[1])}</text>
  <text class="meta" x="26" y="74">${escapeXml(label[2])}</text>
  <text class="meta" x="26" y="91" opacity="0.65">${escapeXml(range)}</text>
</svg>
`;
}

async function main() {
  console.log('Fetching contribution calendar for the monsoon artwork...');
  const stats = await fetchGitHubData();

  if (!stats || !stats.days || stats.days.length === 0) {
    console.warn('No contribution data available — keeping the existing artwork untouched.');
    process.exit(0);
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const svg = generate(stats);
  fs.writeFileSync(OUT_FILE, svg, 'utf8');

  const kb = (fs.statSync(OUT_FILE).size / 1024).toFixed(0);
  console.log(`Wrote ${path.relative(process.cwd(), OUT_FILE)} (${kb} KB, ${stats.days.filter(d => d.count > 0).length} rainy days)`);
}

main().catch(err => {
  console.error('Fatal error while generating the monsoon artwork:', err);
  process.exit(1);
});

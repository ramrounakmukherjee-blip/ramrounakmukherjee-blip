import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BASELINE,
  THEMES,
  escapeXml,
  fetchGitHubData,
  istParts,
  relativeTime,
  truncate,
} from './lib/github.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = path.join(path.resolve(__dirname, '..'), 'cards');

const WIDTH = 880;
const HEIGHT = 128;

function wrapLines(text, lineLength, maxLines) {
  const words = truncate(text, lineLength * maxLines).split(' ');
  const lines = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (`${current} ${word}`.length <= lineLength) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
    if (lines.length === maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.slice(0, maxLines);
}

function generateNowCard(stats, themeName, now = new Date()) {
  const t = THEMES[themeName];
  const clock = istParts(now);

  const streak = stats.streaks?.current ?? 0;
  const best = stats.streaks?.longest ?? 0;
  const focus = stats.focus;
  const repoName = focus ? truncate(focus.name, 17) : '—';
  const pushed = focus ? relativeTime(focus.pushedAt, now) : '—';
  const commitLines = wrapLines(focus?.message || 'No recent commit found', 26, 2);

  const streakValue = streak === 1 ? '1 day' : `${streak} days`;
  const bestLabel = best > 0 ? `personal best ${best} ${best === 1 ? 'day' : 'days'}` : 'no streak yet';

  const commitText = commitLines
    .map((line, i) => `<text class="commit" x="688" y="${64 + i * 19}">${escapeXml(line)}</text>`)
    .join('\n        ');

  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="titleId descId">
  <title id="titleId">Right now — Ram Rounak Mukherjee</title>
  <desc id="descId">${clock.time} IST on ${clock.weekday} ${clock.day} ${clock.month}. Current streak ${streakValue}, ${bestLabel}. Focus: ${escapeXml(repoName)}, pushed ${pushed}. Latest commit: ${escapeXml(commitLines.join(' '))}</desc>
  <style>
    .label { font: 600 10px 'Segoe UI', Ubuntu, Sans-Serif; letter-spacing: 1.7px; fill: ${t.mutedColor}; }
    .value { font: 700 26px 'Segoe UI', Ubuntu, Sans-Serif; fill: ${t.textColor}; }
    .value-sm { font: 700 20px 'Segoe UI', Ubuntu, Sans-Serif; fill: ${t.textColor}; }
    .sub { font: 400 11.5px 'Segoe UI', Ubuntu, Sans-Serif; fill: ${t.mutedColor}; }
    .commit { font: 500 12.5px 'Segoe UI', Ubuntu, Sans-Serif; fill: ${t.textColor}; }
    .divider { stroke: ${t.dividerColor}; stroke-width: 1; }
    .live { fill: #3fb950; }
    .dot { animation: pulse 2s ease-in-out infinite; transform-origin: 34px 33px; }
    .ring { animation: ripple 2.4s ease-out infinite; transform-origin: 34px 33px; fill: none; stroke: #3fb950; }
    .shine { animation: shimmer 7s linear infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
    @keyframes ripple { 0% { r: 5; opacity: 0.5; } 100% { r: 15; opacity: 0; } }
    @keyframes shimmer { 0% { transform: translateX(-140px); } 100% { transform: translateX(880px); } }
    @media (prefers-reduced-motion: reduce) { .dot, .ring, .shine { animation: none; } }
  </style>

  <defs>
    <linearGradient id="accent" x1="0" y1="0" x2="140" y2="0" gradientUnits="userSpaceOnUse">
      <stop stop-color="${t.titleColor}" stop-opacity="0"/>
      <stop offset="0.5" stop-color="${t.titleColor}"/>
      <stop offset="1" stop-color="${t.titleColor}" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="card-clip">
      <rect x="1" y="1" width="${WIDTH - 2}" height="${HEIGHT - 2}" rx="11"/>
    </clipPath>
  </defs>

  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="12" stroke="${t.dividerColor}"/>
  <g clip-path="url(#card-clip)">
    <rect class="shine" x="0" y="0" width="140" height="2" fill="url(#accent)"/>
  </g>

  <circle class="ring" cx="34" cy="33" r="5"/>
  <circle class="dot live" cx="34" cy="33" r="4.5"/>
  <text class="label" x="48" y="37">RIGHT NOW</text>
  <text class="value" x="28" y="79">${clock.time}<tspan class="sub" dx="6">IST</tspan></text>
  <text class="sub" x="28" y="99">${clock.weekday}, ${clock.day} ${clock.month} ${clock.year}</text>

  <line class="divider" x1="232" y1="24" x2="232" y2="104"/>
  <text class="label" x="260" y="37">CURRENT STREAK</text>
  <text class="value" x="260" y="79">${streakValue}</text>
  <text class="sub" x="260" y="99">${bestLabel}</text>

  <line class="divider" x1="452" y1="24" x2="452" y2="104"/>
  <text class="label" x="480" y="37">FOCUS</text>
  <text class="value-sm" x="480" y="76">${escapeXml(repoName)}</text>
  <text class="sub" x="480" y="96">pushed ${pushed}</text>

  <line class="divider" x1="660" y1="24" x2="660" y2="104"/>
  <text class="label" x="688" y="37">LATEST COMMIT</text>
  ${commitText}
</svg>
`;
}

function main() {
  console.log('Fetching GitHub data for the right-now card...');

  return fetchGitHubData().then(remote => {
    const stats = remote || {
      ...BASELINE,
      languages: [],
      days: [],
      streaks: { current: 0, longest: 0 },
      focus: null,
    };

    const now = new Date();
    fs.mkdirSync(CARDS_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(CARDS_DIR, 'now-dark.svg'),
      generateNowCard(stats, 'dark', now).trim() + '\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(CARDS_DIR, 'now-light.svg'),
      generateNowCard(stats, 'light', now).trim() + '\n',
      'utf8'
    );

    console.log(`Wrote cards/now-{dark,light}.svg — ${stats.streaks.current}-day streak, focus ${stats.focus?.name || 'none'}`);
  });
}

main().catch(err => {
  console.error('Fatal error while generating the right-now card:', err);
  process.exit(1);
});

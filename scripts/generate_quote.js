// Self-hosted daily dev quote card generator (dark & light SVGs, zero network calls).
// Rotates deterministically by UTC day so nightly Actions updates it automatically.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { escapeXml } from './lib/github.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = path.join(path.resolve(__dirname, '..'), 'cards');

const WIDTH = 600;
const MAX_CHARS = 62;

const QUOTES = [
  { text: 'Programs must be written for people to read, and only incidentally for machines to execute.', author: 'Harold Abelson' },
  { text: 'Simplicity is prerequisite for reliability.', author: 'Edsger W. Dijkstra' },
  { text: 'Make it work, make it right, make it fast.', author: 'Kent Beck' },
  { text: 'Talk is cheap. Show me the code.', author: 'Linus Torvalds' },
  { text: 'First, solve the problem. Then, write the code.', author: 'John Johnson' },
  { text: 'The best way to predict the future is to invent it.', author: 'Alan Kay' },
  { text: 'Premature optimization is the root of all evil.', author: 'Donald Knuth' },
  { text: 'Any fool can write code that a computer can understand. Good programmers write code that humans can understand.', author: 'Martin Fowler' },
  { text: 'Before software can be reusable it first has to be usable.', author: 'Ralph Johnson' },
  { text: 'Simplicity is about subtracting the obvious and adding the meaningful.', author: 'John Maeda' },
  { text: 'Deleted code is debugged code.', author: 'Jeff Sickel' },
  { text: 'One accurate measurement is worth a thousand expert opinions.', author: 'Grace Hopper' },
  { text: 'Focused, hard work is the real key to success. Keep your eyes on the goal, and just keep taking the next step.', author: 'John Carmack' },
  { text: 'Clear is better than clever.', author: 'Rob Pike' },
  { text: 'Controlling complexity is the essence of computer programming.', author: 'Brian Kernighan' },
  { text: 'When in doubt, use brute force.', author: 'Ken Thompson' },
  { text: 'Software is a great combination between artistry and engineering.', author: 'Bill Gates' },
  { text: 'Simple things should be simple, complex things should be possible.', author: 'Alan Kay' },
  { text: 'Perfection is achieved not when there is nothing more to add, but rather when there is nothing more to take away.', author: 'Antoine de Saint-Exupery' },
  { text: 'If you cannot measure it, you cannot improve it.', author: 'Lord Kelvin' },
  { text: 'Good design adds value faster than it adds cost.', author: 'Thomas C. Gale' },
  { text: 'Testing shows the presence, not the absence of bugs.', author: 'Edsger W. Dijkstra' },
  { text: 'Simplicity does not precede complexity, but follows it.', author: 'Alan Perlis' },
  { text: 'It is not enough for code to work.', author: 'Robert C. Martin' },
  { text: 'Done is better than perfect, as long as it is reliable.', author: 'Engineering Principle' },
];

const PALETTES = {
  dark: {
    bg: '#141321',
    border: '#fe428e',
    borderOpacity: '0.45',
    quoteMark: '#fe428e',
    text: '#a9fef7',
    author: '#f8d847',
  },
  light: {
    bg: '#ffffff',
    border: '#4a32a6',
    borderOpacity: '0.28',
    quoteMark: '#4a32a6',
    text: '#1f2328',
    author: '#4a32a6',
  },
};

function wrapLines(text, maxChars) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function dailyQuote(date = new Date()) {
  const dayIndex = Math.floor(date.getTime() / 86400000);
  return QUOTES[dayIndex % QUOTES.length];
}

function generateQuoteSvg(quote, themeName) {
  const p = PALETTES[themeName];
  const lines = wrapLines(quote.text, MAX_CHARS);
  const lineHeight = 22;
  const topPad = 34;
  const height = topPad + lines.length * lineHeight + 36;

  const textEls = lines
    .map((line, i) => {
      const y = topPad + i * lineHeight;
      return `<text x="54" y="${y}" class="quote">${escapeXml(line)}</text>`;
    })
    .join('\n  ');

  const authorY = topPad + lines.length * lineHeight + 12;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" fill="none" role="img" aria-labelledby="titleId descId">
  <title id="titleId">Daily Dev Quote</title>
  <desc id="descId">${escapeXml(quote.text)} — ${escapeXml(quote.author)}</desc>
  <style>
    .mark { font: 700 34px Georgia, serif; fill: ${p.quoteMark}; }
    .quote { font: 500 14.5px 'Segoe UI', Ubuntu, "Helvetica Neue", Sans-Serif; fill: ${p.text}; }
    .author { font: 600 13px 'Segoe UI', Ubuntu, "Helvetica Neue", Sans-Serif; fill: ${p.author}; }
  </style>
  <rect x="1" y="1" width="${WIDTH - 2}" height="${height - 2}" rx="8" fill="${p.bg}" stroke="${p.border}" stroke-opacity="${p.borderOpacity}" stroke-width="1.5"/>
  <text x="24" y="42" class="mark">“</text>
  ${textEls}
  <text x="${WIDTH - 28}" y="${authorY}" text-anchor="end" class="author">— ${escapeXml(quote.author)}</text>
</svg>
`;
}

function main() {
  const quote = dailyQuote();
  console.log(`Daily quote: "${quote.text}" — ${quote.author}`);

  fs.mkdirSync(CARDS_DIR, { recursive: true });
  for (const theme of ['dark', 'light']) {
    const out = path.join(CARDS_DIR, `quote-${theme}.svg`);
    fs.writeFileSync(out, generateQuoteSvg(quote, theme), 'utf8');
    console.log(`Wrote cards/quote-${theme}.svg`);
  }
}

main();

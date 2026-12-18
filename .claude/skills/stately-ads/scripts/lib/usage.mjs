// The credit ledger: every paid generation on any platform (Higgsfield, ElevenLabs, ...) is one row in
// usage/credits.csv at the repo root, and usage/SUMMARY.md is rebuilt from it after every change.
// Both are in git, so the team sees what each ad cost.

import fs from 'node:fs';
import path from 'node:path';
import { SKILL_DIR } from './common.mjs';

export const REPO = path.resolve(SKILL_DIR, '..', '..', '..');
export const USAGE_DIR = path.join(REPO, 'usage');
export const LEDGER = path.join(USAGE_DIR, 'credits.csv');
export const SUMMARY = path.join(USAGE_DIR, 'SUMMARY.md');
export const COLUMNS = ['date', 'platform', 'project', 'item', 'model', 'amount', 'unit', 'via', 'job', 'balance_after', 'note'];

// Units each platform bills in. A new platform needs one line here.
export const PLATFORMS = {
  higgsfield: 'credits',
  elevenlabs: 'credits',
};

const esc = (v) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function readLedger() {
  if (!fs.existsSync(LEDGER)) return [];
  const [head, ...rows] = parseCsv(fs.readFileSync(LEDGER, 'utf8')).filter((r) => r.some((c) => c !== ''));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

export function addUsage(entry) {
  const platform = String(entry.platform ?? '').toLowerCase();
  if (!PLATFORMS[platform]) throw new Error(`Unknown platform "${entry.platform}". Known: ${Object.keys(PLATFORMS).join(', ')} (add new ones to PLATFORMS in scripts/lib/usage.mjs).`);
  const amount = Number(entry.amount);
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`amount must be a number >= 0, got "${entry.amount}".`);
  const row = {
    date: entry.date ?? new Date().toISOString().slice(0, 10),
    unit: PLATFORMS[platform],
    via: 'connector',
    ...entry,
    platform,
    amount,
  };
  fs.mkdirSync(USAGE_DIR, { recursive: true });
  if (!fs.existsSync(LEDGER)) fs.writeFileSync(LEDGER, COLUMNS.join(',') + '\n');
  fs.appendFileSync(LEDGER, COLUMNS.map((c) => esc(row[c])).join(',') + '\n');
  writeSummary();
  return row;
}

const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US');

export function writeSummary() {
  const rows = readLedger();
  const sum = (keyFn) => {
    const m = new Map();
    for (const r of rows) {
      const k = keyFn(r);
      const v = m.get(k) ?? { amount: 0, n: 0 };
      v.amount += Number(r.amount) || 0; v.n++;
      m.set(k, v);
    }
    return [...m.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  };
  const table = (title, head, entries) => [
    `## ${title}`, '', `| ${head} | Generations | Spent |`, `|${head.split('|').map(() => '---|').join('')}---:|---:|`,
    ...entries.map(([k, v]) => `| ${k.split('\u0000').join(' | ')} | ${v.n} | ${fmt(v.amount)} |`), '',
  ];
  const balances = {};
  for (const r of rows) if (r.balance_after !== '') balances[r.platform] = { balance: r.balance_after, date: r.date };
  const out = [
    '# AI credit usage',
    '',
    'Built from `credits.csv` by `scripts/usage.mjs`; do not edit by hand. Each row of the CSV is one paid generation.',
    'Generations made on a website with unlimited plans are logged at 0.',
    '',
    ...table('By platform', 'Platform | Unit', sum((r) => `${r.platform}\u0000${r.unit}`)),
    ...table('By project', 'Project | Platform', sum((r) => `${r.project || '(none)'}\u0000${r.platform}`)),
    ...table('By month', 'Month | Platform', sum((r) => `${r.date.slice(0, 7)}\u0000${r.platform}`)),
    '## Last known balance', '',
    ...(Object.keys(balances).length
      ? Object.entries(balances).map(([p, b]) => `- **${p}:** ${b.balance} ${PLATFORMS[p] ?? ''} (${b.date})`)
      : ['- none logged yet']),
    '',
  ];
  fs.mkdirSync(USAGE_DIR, { recursive: true });
  fs.writeFileSync(SUMMARY, out.join('\n'));
}

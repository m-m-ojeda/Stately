#!/usr/bin/env node
// The inspiration library: other brands' ads, kept in a shared folder, turned into idea cards
// (references/inspiration/*.md). See references/inspiration.md.
//
// Usage: node inspiration.mjs scan [--dir "<folder>"]   list the files with no card yet and prepare them:
//                                                       contact sheet, transcript, cut list
//        node inspiration.mjs index                     check the cards and rebuild references/inspiration/INDEX.md
//
//   --dir   the shared folder on this computer. Remembered after the first time.
//
// Files are matched by content, not by name: renaming one never creates a second card.
// Work files stay in tools/inspiration/ (not in git). The source videos are only read.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { SKILL_DIR, die, probe, round3 } from './lib/common.mjs';
import { contactSheet } from './lib/sheet.mjs';

const CARDS = path.join(SKILL_DIR, 'references', 'inspiration');
const WORK = path.join(SKILL_DIR, 'tools', 'inspiration');
const CONFIG = path.join(WORK, 'config.json');
const VIDEO = /\.(mp4|mov|webm|m4v|mkv)$/i, IMAGE = /\.(png|jpe?g|webp)$/i;
const FIELDS = {
  title: null, source: null, sha: null, type: ['video', 'image'], length: null,
  audience: ['women', 'men', 'mixed'], fit: ['high', 'medium', 'low'], mode: ['branded', 'native', 'either'],
  personas: ['the-executive', 'the-dating-dude', 'the-effort-minimizer', 'the-perfect-fit-finder', 'the-casualist'],
  take: null, tags: null, footage: null, idea: null,
};

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };

function readCards() {
  if (!fs.existsSync(CARDS)) return [];
  return fs.readdirSync(CARDS).filter((f) => f.endsWith('.md') && f !== 'INDEX.md').sort().map((f) => {
    const m = fs.readFileSync(path.join(CARDS, f), 'utf8').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n/);
    const c = { file: f };
    for (const line of (m?.[1] ?? '').split('\n')) { const i = line.indexOf(':'); if (i > 0) c[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
    return c;
  });
}

function scan() {
  const saved = fs.existsSync(CONFIG) ? JSON.parse(fs.readFileSync(CONFIG, 'utf8')).dir : null;
  const dir = opt('--dir') ?? saved;
  if (!dir) die('Give the shared folder once: node inspiration.mjs scan --dir "G:/My Drive/Stately reference ads"');
  if (!fs.existsSync(dir)) die(`Folder not found: ${dir}\nIs Google Drive for desktop running? Give another path with --dir.`);
  fs.mkdirSync(WORK, { recursive: true });
  fs.writeFileSync(CONFIG, JSON.stringify({ dir }, null, 2));

  const known = new Map(readCards().map((c) => [c.sha, c]));
  const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => VIDEO.test(f) || IMAGE.test(f)).sort();
  const seen = new Set();
  let fresh = 0;
  for (const f of files) {
    const abs = path.join(dir, f);
    const sha = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex').slice(0, 12);
    if (seen.has(sha)) { console.log(`DUPLICATE  ${f}`); continue; }
    seen.add(sha);
    if (known.has(sha)) continue;
    fresh++;
    const out = path.join(WORK, sha);
    fs.mkdirSync(out, { recursive: true });
    const info = { file: f, sha };
    if (IMAGE.test(f)) Object.assign(info, { type: 'image', look: abs });
    else {
      const p = probe(abs);
      Object.assign(info, { type: 'video', size: `${p.width}x${p.height}`, length: round3(p.duration), audio: p.hasAudio });
      const sheet = path.join(out, 'sheet.jpg');
      // About one frame every 0.6 s, from the very first one: hooks and cuts have to be visible.
      const n = Math.min(40, Math.max(8, Math.ceil(p.duration / 0.6)));
      if (!fs.existsSync(sheet)) contactSheet(abs, sheet, { count: n, cols: 10, times: Array.from({ length: n }, (_, i) => round3(Math.min(p.duration - 0.1, 0.05 + (i * p.duration) / n))) });
      const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', abs, '-an', '-vf', "select='gt(scene,0.28)',showinfo", '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
      info.cuts = [...(r.stderr ?? '').matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(Number(m[1]).toFixed(1)));
      info.averageShot = round3(p.duration / (info.cuts.length + 1));
      info.look = sheet;
      if (p.hasAudio) {
        const srt = path.join(out, `${path.basename(f).replace(/\.[^.]+$/, '')}.srt`);
        if (!fs.existsSync(srt)) {
          const t = spawnSync(process.execPath, [path.join(SKILL_DIR, 'scripts', 'transcribe.mjs'), abs, '--out', out, '--len', '0'], { encoding: 'utf8' });
          if (t.status !== 0) info.transcriptError = (t.stderr || t.stdout).trim().split('\n').slice(0, 2).join(' ');
        }
        if (fs.existsSync(srt)) info.speech = fs.readFileSync(srt, 'utf8').split(/\r?\n/).filter((l) => l && !/^\d+$/.test(l) && !l.includes('-->')).join(' ').replace(/\s+/g, ' ').trim();
      }
    }
    fs.writeFileSync(path.join(out, 'info.json'), JSON.stringify(info, null, 2));
    console.log(`\nNEW  ${f}\n${Object.entries(info).filter(([k]) => k !== 'file').map(([k, v]) => `     ${k}: ${Array.isArray(v) ? v.join(' ') : v}`).join('\n')}`);
  }
  const missing = [...known.values()].filter((c) => !seen.has(c.sha));
  console.log(`\n${files.length} file(s) in the folder, ${known.size} card(s), ${fresh} new.`);
  if (missing.length) console.log(`Cards whose source is no longer in the folder (keep them): ${missing.map((c) => c.file).join(', ')}`);
}

function index() {
  const cards = readCards(), errors = [], shas = new Map();
  for (const c of cards) {
    for (const [k, allowed] of Object.entries(FIELDS)) {
      if (!c[k]) errors.push(`${c.file}: "${k}" is missing.`);
      else if (allowed) for (const v of c[k].split(',').map((x) => x.trim())) if (!allowed.includes(v) && !(k === 'personas' && v === 'none')) errors.push(`${c.file}: ${k} "${v}" is not one of ${allowed.join(', ')}.`);
    }
    if (shas.has(c.sha)) errors.push(`${c.file}: same source as ${shas.get(c.sha)}.`);
    shas.set(c.sha, c.file);
  }
  if (errors.length) die(`${errors.length} problem(s):\n  - ${errors.join('\n  - ')}`);
  const cell = (s) => s.replace(/\|/g, '\\|');
  const row = (c) => `| [${cell(c.title)}](${c.file}) | ${cell(c.idea)} | ${c.personas.replaceAll('the-', '')} | ${c.mode} | ${c.audience} | ${cell(c.footage)} | ${cell(c.tags)} |`;
  const head = '| Card | Idea for Stately | Personas | Mode | Original audience | Footage it needs | Tags |\n|---|---|---|---|---|---|---|';
  const parts = ['high', 'medium', 'low'].map((f) => [f, cards.filter((c) => c.fit === f)]).filter(([, l]) => l.length)
    .map(([f, l]) => `## Fit for Stately: ${f}${f === 'low' ? ' (don\'t suggest these)' : ''}\n\n${head}\n${l.map(row).join('\n')}`);
  fs.writeFileSync(path.join(CARDS, 'INDEX.md'), `# Inspiration index\n\nBuilt from the cards by \`scripts/inspiration.mjs index\`; do not edit by hand. How to use it: \`../inspiration.md\`.\n\n${parts.join('\n\n')}\n`);
  console.log(`OK  ${cards.length} cards → references/inspiration/INDEX.md`);
}

if (args[0] === 'scan') scan();
else if (args[0] === 'index') index();
else die('Usage: node inspiration.mjs scan [--dir "<folder>"]  |  node inspiration.mjs index');

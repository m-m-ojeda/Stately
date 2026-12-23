#!/usr/bin/env node
// Builds timeline.json from a cut plan (cut.json): the talking-head + B-roll edit used by most Native ads.
//
// Usage: node build-cut.mjs projects/<ad>/cut.json [--out timeline.json] [--dry]
//
// What it does:
//   1. Lays the dialogue segments back to back (the voice track, cut on word boundaries).
//   2. Fills the picture with A-roll (the same takes, in lip sync) except where a B-roll section covers it.
//   3. Splits each B-roll section evenly into its shots, then moves every B-roll cut to the nearest music
//      accent (from beats.mjs; run automatically if the .beats.json is missing).
//   4. With music.in "auto", first picks the music in-point that lines the most accents up with those cuts.
//
// Section boundaries are anchored to dialogue so they survive re-timing:
//   "d5"        start of dialogue segment d5
//   "d5.end"    end of d5
//   "d5+0.8"    0.8 s after the start of d5 (also "d5.end-0.3")
//   13.13       a fixed program time in seconds
// See references/timeline-spec.md, "cut.json", for the full format.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { die, probe, SKILL_DIR } from './lib/common.mjs';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const cutFile = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--out'));
if (!cutFile) die('Usage: node build-cut.mjs projects/<ad>/cut.json [--out timeline.json] [--dry]');
const dir = path.dirname(path.resolve(cutFile));
const cut = JSON.parse(fs.readFileSync(cutFile, 'utf8'));
const rel = (p) => path.resolve(dir, p);

const FPS = 30;
const fr = (t) => Math.round(t * FPS) / FPS;
const r3 = (n) => Math.round(n * 1000) / 1000;
const isStill = (f) => /\.(jpe?g|png|webp)$/i.test(f);
const MIN_ACCENT = cut.snap?.minStrength ?? 0.3;
const WIN_INNER = cut.snap?.window ?? 0.25;   // how far an inner B-roll cut may move to reach an accent
const WIN_EDGE = cut.snap?.edgeWindow ?? 0.2; // same for the cuts in and out of a B-roll section

// ---------------------------------------------------------------- dialogue
if (!Array.isArray(cut.dialogue) || !cut.dialogue.length) die('cut.json needs a "dialogue" list (the voice segments).');
let t = 0;
const dialogue = cut.dialogue.map((d, i) => {
  if (!d.src || d.in === undefined || d.out === undefined) die(`dialogue[${i}] needs src, in and out.`);
  if (!fs.existsSync(rel(d.src))) die(`dialogue[${i}]: ${d.src} not found.`);
  const seg = { ...d, id: d.id ?? `d${i + 1}`, start: t };
  t += fr(d.out - d.in);
  seg.end = t;
  return seg;
});
const body = t;
const byId = Object.fromEntries(dialogue.map((d) => [d.id, d]));

function at(v, what) {
  if (typeof v === 'number') return v;
  const m = /^([A-Za-z0-9_]+?)(\.end)?([+-]\d+(\.\d+)?)?$/.exec(String(v).trim());
  if (!m || !byId[m[1]]) die(`${what}: "${v}" is not a number or a dialogue anchor like "d5", "d5.end" or "d5+0.8".`);
  const d = byId[m[1]];
  return (m[2] ? d.end : d.start) + Number(m[3] ?? 0);
}

// ---------------------------------------------------------------- B-roll sections (nominal cuts)
const sections = (cut.broll ?? []).map((s, i) => {
  const from = at(s.from, `broll[${i}].from`), to = at(s.to, `broll[${i}].to`);
  if (!(to > from)) die(`broll[${i}]: "to" must come after "from" (${from.toFixed(2)} → ${to.toFixed(2)}).`);
  if (!s.shots?.length) die(`broll[${i}] has no shots.`);
  s.shots.forEach((sh, k) => {
    const where = `broll[${i}].shots[${k}]`;
    const files = typeof sh.src === 'string' ? [sh.src] : Object.values(sh.src ?? {}); // one file, or one per format
    if (!files.length) die(`${where} needs src.`);
    for (const f of files) if (!fs.existsSync(rel(f))) die(`${where}: ${f} not found.`);
    sh.still = isStill(files[0]);
    if (!sh.still && sh.in === undefined) die(`${where} needs in (the source moment to show).`);
  });
  return { ...s, from, to, label: s.label ?? `broll ${i + 1}` };
}).sort((a, b) => a.from - b.from);
sections.forEach((s, i) => { if (i && s.from < sections[i - 1].to - 1e-6) die(`B-roll sections "${sections[i - 1].label}" and "${s.label}" overlap.`); if (s.to > body + 1e-6) die(`"${s.label}" ends after the dialogue (${body.toFixed(2)} s).`); });
const nominal = (s) => Array.from({ length: s.shots.length + 1 }, (_, k) => s.from + ((s.to - s.from) * k) / s.shots.length);

// ---------------------------------------------------------------- music and accents
const music = cut.music ? { gainDb: -14, fadeIn: 0, fadeOut: 2.0, duck: true, ...cut.music } : null;
let accents = [];
if (music) {
  const src = rel(music.src);
  if (!fs.existsSync(src)) die(`music: ${music.src} not found.`);
  const beatsFile = src.replace(/\.[^.]+$/, '.beats.json');
  if (!fs.existsSync(beatsFile)) execFileSync(process.execPath, [path.join(SKILL_DIR, 'scripts', 'beats.mjs'), src], { stdio: 'inherit' });
  const beats = JSON.parse(fs.readFileSync(beatsFile, 'utf8'));
  const raw = beats.accents.filter((a) => a.strength >= MIN_ACCENT);
  if (music.in === 'auto' || music.in === undefined) {
    // Pick the in-point that lines the most accent strength up with the nominal B-roll cuts.
    const targets = sections.flatMap(nominal);
    const total = probe(src).duration;
    const maxIn = Math.min(music.searchTo ?? Infinity, total - body - 3);
    const downs = new Set(beats.beats.filter((b) => b.downbeat).map((b) => b.t.toFixed(2)));
    let best = { score: -1, in: 0 };
    for (let mi = 0; mi <= maxIn; mi += 0.01) {
      let score = downs.has(mi.toFixed(2)) ? 0.3 : 0;
      for (const T of targets) {
        let b = 0;
        for (const a of raw) { const d = Math.abs(a.t - mi - T); if (d <= 0.3) b = Math.max(b, a.strength * (1 - (d / 0.3) * 0.5)); }
        score += b;
      }
      if (score > best.score) best = { score, in: mi };
    }
    music.in = r3(best.in);
    console.log(`music.in auto: ${music.in} s (alignment score ${best.score.toFixed(2)}, tempo ${beats.tempo} BPM)`);
  }
  accents = raw.map((a) => ({ t: a.t - music.in, s: a.strength }));
}
function snap(T, win) {
  let best = null;
  for (const a of accents) {
    const d = Math.abs(a.t - T);
    if (d > win) continue;
    const score = a.s * (1 - (d / win) * 0.5);
    if (!best || score > best.score) best = { score, t: a.t };
  }
  return fr(best ? best.t : T);
}

// ---------------------------------------------------------------- picture
const arollFraming = cut.aroll?.framing;
const clips = [];
function aroll(from, to) {
  for (const d of dialogue) {
    const a = Math.max(from, d.start), b = Math.min(to, d.end);
    if (b - a < 1 / FPS / 2) continue;
    const inS = d.in + (a - d.start);
    clips.push({ src: d.src, in: r3(inS), out: r3(inS + (b - a)), ...(d.framing ?? arollFraming ? { framing: d.framing ?? arollFraming } : {}), note: `A-roll ${d.id}` });
  }
}
let cursor = 0, prevEdge = null;
const report = [];
for (const s of sections) {
  const n = s.shots.length, nom = nominal(s);
  const cuts = nom.map((T, k) => {
    if (k === 0 && prevEdge && Math.abs(prevEdge.nominal - T) < 1e-6) return prevEdge.snapped; // contiguous sections share a cut
    return snap(T, k === 0 || k === n ? WIN_EDGE : WIN_INNER);
  });
  for (let k = 1; k <= n; k++) if (cuts[k] - cuts[k - 1] < 0.4) die(`"${s.label}": shot ${k} would be ${(cuts[k] - cuts[k - 1]).toFixed(2)} s. Use fewer shots or a longer section.`);
  if (cuts[0] > cursor) aroll(cursor, cuts[0]);
  s.shots.forEach((sh, k) => {
    const len = cuts[k + 1] - cuts[k];
    // Photos have no source time: they get a duration and, usually, a zoom or pan.
    const time = sh.still ? { duration: r3(len), ...(sh.motion ? { motion: sh.motion } : {}) } : { in: sh.in, out: r3(sh.in + len) };
    clips.push({ src: sh.src, ...time, ...(sh.framing ? { framing: sh.framing } : {}), note: sh.note ?? s.label });
  });
  report.push(`${s.label.padEnd(28)} ${cuts.map((c) => c.toFixed(2)).join(' | ')}`);
  cursor = cuts[n];
  prevEdge = { nominal: nom[n], snapped: cuts[n] };
}
aroll(cursor, body);
clips.forEach((c, i) => { c.id = `c${i + 1}`; });

// ---------------------------------------------------------------- timeline
const tl = {
  ad: cut.ad, version: cut.version ?? 'V01', mode: cut.mode, persona: cut.persona,
  ...(cut.formats ? { formats: cut.formats } : {}),
  clips,
  dialogue: dialogue.map(({ id, src, in: i, out, gainDb }) => ({ id, src, in: i, out, ...(gainDb !== undefined ? { gainDb } : {}) })),
  text: cut.text ?? [],
  overlays: cut.overlays ?? [],
  ...(music ? { music: { src: music.src, in: music.in, gainDb: music.gainDb, fadeIn: music.fadeIn, fadeOut: music.fadeOut, duck: music.duck } } : {}),
  ...(cut.voiceover ? { voiceover: cut.voiceover } : {}),
  endcard: cut.endcard,
  loudness: cut.loudness ?? -14,
};
for (const k of ['ad', 'mode', 'persona']) if (!tl[k]) die(`cut.json needs "${k}".`);
if (tl.endcard === undefined || tl.endcard === 'default') die('cut.json needs "endcard": "offer" or "no-offer" (references/endcards.md).');

console.log('B-roll cuts (program s):\n  ' + (report.join('\n  ') || '(none)'));
let p = 0;
for (const c of clips) {
  const d = fr(c.duration ?? c.out - c.in);
  const file = typeof c.src === 'string' ? c.src : Object.values(c.src)[0];
  console.log(`${c.id.padEnd(4)} ${p.toFixed(2).padStart(6)}–${(p + d).toFixed(2).padStart(6)} ${d.toFixed(2)}s  ${path.basename(file).padEnd(24)} ${String(c.in ?? 'photo').padStart(7)}  ${c.note}`);
  p += d;
}
const nB = clips.filter((c) => !c.note.startsWith('A-roll')).length;
console.log(`body ${body.toFixed(2)} s + endcard; ${clips.length} clips, ${nB} B-roll`);
clips.forEach((c) => delete c.note);
if (args.includes('--dry')) process.exit(0);
const out = opt('--out') ? path.resolve(opt('--out')) : path.join(dir, 'timeline.json');
fs.writeFileSync(out, JSON.stringify(tl, null, 2) + '\n');
console.log(`Wrote ${path.relative(process.cwd(), out)}. Next: render.mjs, then qa.mjs.`);

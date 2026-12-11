#!/usr/bin/env node
// Finds the tempo, beats, downbeats and strong accents of a music track, so cuts can land on the music.
//
// Usage: node beats.mjs <music file> [--out beats.json] [--from 0] [--to 60]
//   Writes <music>.beats.json next to the track (or --out) and prints a summary.
//
// JSON: { tempo, beatPeriod, beats: [{ t, strength, downbeat }], accents: [{ t, strength }] }
//   beats    the steady beat grid (constant tempo assumed, as in most produced tracks)
//   accents  the strongest hits (drums, stabs, section changes), on or off the grid; strength 0–1
//
// To use it: pick music.in so the accents fall where you want cuts, then move B-roll cuts to the nearest
// beat or accent (program time = accent time − music.in). Talking-head cuts stay on word boundaries.

import fs from 'node:fs';
import path from 'node:path';
import { die, runBuffer, round3 } from './lib/common.mjs';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const src = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!src) die('Usage: node beats.mjs <music file> [--out beats.json]');

const SR = 22050, N = 1024, HOP = 256;
const pcm = runBuffer('ffmpeg', ['-v', 'error', '-i', path.resolve(src), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
const x = new Float32Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 4));
const nFrames = Math.floor((x.length - N) / HOP);
const fps = SR / HOP;

// --- spectral flux onset envelope (log magnitude, positive differences)
const win = new Float64Array(N).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
const re = new Float64Array(N), im = new Float64Array(N);
let prev = new Float64Array(N / 2);
const env = new Float64Array(nFrames);
for (let f = 0; f < nFrames; f++) {
  for (let i = 0; i < N; i++) { re[i] = x[f * HOP + i] * win[i]; im[i] = 0; }
  fft(re, im);
  const cur = new Float64Array(N / 2);
  let flux = 0;
  for (let k = 1; k < N / 2; k++) {
    cur[k] = Math.log1p(100 * Math.hypot(re[k], im[k]));
    const d = cur[k] - prev[k];
    if (d > 0) flux += d;
  }
  env[f] = flux;
  prev = cur;
}
// Remove the slow trend and normalize.
const smooth = movingAvg(env, Math.round(fps * 0.5));
const on = env.map((v, i) => Math.max(0, v - smooth[i]));
const maxOn = Math.max(...on) || 1;
for (let i = 0; i < on.length; i++) on[i] /= maxOn;

// --- tempo by autocorrelation (70–180 BPM), with a mild preference around 110 BPM
let best = { score: -1, lag: 0 };
const minLag = Math.round((60 / 180) * fps), maxLag = Math.round((60 / 70) * fps);
for (let lag = minLag; lag <= maxLag; lag++) {
  let s = 0;
  for (let i = lag; i < on.length; i++) s += on[i] * on[i - lag];
  const bpm = (60 * fps) / lag;
  s *= Math.exp(-0.5 * Math.log2(bpm / 110) ** 2 / 0.6 ** 2);
  if (s > best.score) best = { score: s, lag };
}
// Refine the period with sub-frame precision over the whole track.
let period = best.lag, bestPhase = 0, bestSum = -1;
for (let p = best.lag - 1; p <= best.lag + 1; p += 0.02) {
  for (let ph = 0; ph < p; ph += 0.5) {
    let s = 0;
    for (let t = ph; t < on.length; t += p) s += on[Math.round(t)] || 0;
    if (s > bestSum) { bestSum = s; period = p; bestPhase = ph; }
  }
}

// --- beat grid, each beat nudged to the local onset peak (±35 ms)
const nudge = Math.round(0.035 * fps);
const beats = [];
for (let t = bestPhase; t < on.length; t += period) {
  const c = Math.round(t);
  let bi = c;
  for (let i = Math.max(0, c - nudge); i <= Math.min(on.length - 1, c + nudge); i++) if (on[i] > on[bi]) bi = i;
  beats.push({ t: round3(bi / fps), strength: round3(on[bi]) });
}
// Downbeats: the beat-in-bar position (of 4) with the strongest average.
const bar = [0, 0, 0, 0];
beats.forEach((b, i) => { bar[i % 4] += b.strength; });
const db = bar.indexOf(Math.max(...bar));
beats.forEach((b, i) => { b.downbeat = i % 4 === db; });

// --- accents: local peaks of the onset envelope in the top ~10%
const sorted = [...on].sort((a, b) => b - a);
const thr = Math.max(0.25, sorted[Math.floor(sorted.length * 0.02)] * 0.6);
const accents = [];
const gap = Math.round(fps * 0.12);
for (let i = 1; i < on.length - 1; i++) {
  if (on[i] < thr || on[i] < on[i - 1] || on[i] < on[i + 1]) continue;
  let isMax = true;
  for (let j = Math.max(0, i - gap); j <= Math.min(on.length - 1, i + gap); j++) if (on[j] > on[i]) { isMax = false; break; }
  if (isMax) accents.push({ t: round3(i / fps), strength: round3(on[i]) });
}

const tempo = round3((60 * fps) / period);
const out = path.resolve(opt('--out') ?? src.replace(/\.[^.]+$/, '') + '.beats.json');
fs.writeFileSync(out, JSON.stringify({ src: path.basename(src), tempo, beatPeriod: round3(period / fps), beats, accents }, null, 1));

const from = Number(opt('--from') ?? 0), to = Number(opt('--to') ?? 40);
console.log(`${path.basename(src)}: ${tempo} BPM (beat every ${round3(period / fps)} s), ${beats.length} beats, ${accents.length} accents`);
console.log(`Downbeats ${from}–${to}s: ${beats.filter((b) => b.downbeat && b.t >= from && b.t <= to).map((b) => b.t).join(' ')}`);
console.log(`Accents   ${from}–${to}s: ${accents.filter((a) => a.t >= from && a.t <= to).map((a) => `${a.t}(${a.strength})`).join(' ')}`);
console.log(`→ ${path.relative(process.cwd(), out)}`);

// ---------------------------------------------------------------- helpers
function movingAvg(a, w) {
  const o = new Float64Array(a.length);
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    s += a[i];
    if (i >= w) s -= a[i - w];
    o[i] = s / Math.min(i + 1, w);
  }
  // center it
  const h = Math.floor(w / 2);
  return o.map((_, i) => o[Math.min(a.length - 1, i + h)]);
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

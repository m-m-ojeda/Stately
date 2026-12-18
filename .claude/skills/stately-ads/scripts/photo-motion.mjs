#!/usr/bin/env node
// Turns photos (JPG/PNG) into an animated graphic with HyperFrames, one file per format, ready for timeline.json.
//
// Usage: node photo-motion.mjs projects/<ad>/graphics/<id>.json [--format 4x5] [--draft] [--html]
//   --draft  fast, lower quality render     --html  write the HyperFrames project without rendering it
//
// Templates:
//   outfit-build  the pieces of an outfit arrive one by one and form a flat lay
//   looks         full photos land on top of each other like cards, one per music hit
//   carousel      product shots slide sideways on the beat, with the logo above and an offer below, and loop
//
// For a plain zoom or pan over one photo, don't use this: give the still a "motion" in timeline.json.
// Spec format and examples: references/photo-animation.md
//
// Needs Node, FFmpeg and Google Chrome (or Edge). HyperFrames runs through npx at the version pinned below.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { FORMATS, FPS } from './lib/formats.mjs';
import { wrapText } from './lib/styles.mjs';
import { ASSETS, FONTS_DIR, SKILL_DIR, die, probe, run, runBuffer, round3 } from './lib/common.mjs';

const HYPERFRAMES = 'hyperframes@0.10.44';
const GSAP = 'https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js';
const COLORS = {
  clay: '#F2EFE6', cream: '#FFFCF2', sand: '#EEEAE0', olive: '#3C4239', 'dark-blue': '#2C3841', 'medium-green': '#25564D', charcoal: '#212121',
};
const LIGHT = ['clay', 'cream', 'sand'];
const CITRUS = '#E1EB75';
const SLIDE = 0.4; // carousel: length of one slide, centred on the beat
const LEAD = 0.2; // a piece starts moving this long before its hit, so it lands on it

const args = process.argv.slice(2);
const specFile = args.find((a) => !a.startsWith('--') && !FORMATS[a]);
if (!specFile) die('Usage: node photo-motion.mjs projects/<ad>/graphics/<id>.json [--format 9x16|4x5] [--draft] [--html]');
const only = args.flatMap((a, i) => (a === '--format' ? [args[i + 1]] : []));
const gfxDir = path.dirname(path.resolve(specFile));
const projectDir = path.dirname(gfxDir);
const rel = (p) => path.resolve(projectDir, p); // paths in the spec are relative to the ad folder, like in timeline.json

// ---------------------------------------------------------------- spec
let spec;
try { spec = JSON.parse(fs.readFileSync(specFile, 'utf8')); } catch (e) { die(`${specFile}: ${e.message}`); }
const id = spec.id ?? path.basename(specFile, '.json');
if (!/^[A-Za-z0-9_-]+$/.test(id)) die('"id" may only contain letters, digits, _ and -.');
if (!['outfit-build', 'looks', 'carousel'].includes(spec.template)) die('"template" must be "outfit-build", "looks" or "carousel".');
const carousel = spec.template === 'carousel';
if (!['branded', 'native'].includes(spec.mode)) die('"mode" must be "branded" or "native" (the same as the ad).');
const background = spec.background ?? 'clay';
if (background !== 'none' && !COLORS[background]) die(`"background" must be one of ${Object.keys(COLORS).join(', ')}, or "none" for a transparent overlay.`);
const bgImage = spec.backgroundImage ?? null; // carousel: a photo behind everything; the product shots are cut out
if (bgImage && !carousel) die('"backgroundImage" works with the carousel template only.');
if (bgImage && !fs.existsSync(rel(bgImage))) die(`backgroundImage: ${bgImage} not found.`);
if (spec.direction && !['right', 'left', 'alternate'].includes(spec.direction)) die('"direction" must be "right", "left" or "alternate".');
if (spec.ending && !['loop', 'hold'].includes(spec.ending)) die('"ending" must be "loop" or "hold".');
const snow = spec.snow ? { count: 140, ...(typeof spec.snow === 'object' ? spec.snow : {}) } : null;
const formats = (spec.formats ?? Object.keys(FORMATS)).filter((f) => !only.length || only.includes(f));
if (!formats.length || formats.some((f) => !FORMATS[f])) die('"formats" must list 9x16 and/or 4x5.');
const items = (spec.items ?? []).map((it) => (typeof it === 'string' ? { src: it } : { ...it }));
const beats = spec.sync ? loadBeats() : null;
const zero = Number(spec.sync?.in ?? 0) + Number(spec.sync?.start ?? 0); // music time when the graphic starts
let loopAt = null;
if (carousel) {
  // One photo every "beatsPer" beats (or every "hold" seconds without music).
  // "ending": "loop" (default) slides back to the first photo; "hold" ends on the last photo, held "endBeats" beats.
  const step = beats ? Number(spec.beatsPer ?? 2) * beats.beatPeriod : Number(spec.hold ?? 1.3);
  if (!(step >= SLIDE + 0.3)) die(`Each photo would last ${round3(step)} s. Use more "beatsPer" (or "hold"): at least ${SLIDE + 0.3} s.`);
  const first = beats ? beats.beats.map((b) => b.t - zero).find((t) => t > -0.05) : 0;
  items.forEach((it, i) => { it.at = i ? first + i * step : 0; });
  if (spec.ending === 'hold') {
    const endBeats = Number(spec.endBeats ?? 2 * Number(spec.beatsPer ?? 2));
    if (!(endBeats > 0)) die('"endBeats" must be a positive number of beats.');
    const endHold = beats ? endBeats * beats.beatPeriod : (step * endBeats) / Number(spec.beatsPer ?? 2);
    spec.duration = items[items.length - 1].at + endHold;
  } else {
    loopAt = first + items.length * step;
    spec.duration = loopAt + SLIDE / 2 + 1 / FPS;
  }
}
const frames = Math.round(Number(spec.duration) * FPS);
if (!(frames >= 15)) die('"duration" (seconds, 0.5 or more) is required.');
const duration = frames / FPS;
const max = spec.template === 'outfit-build' ? 8 : 12;
if (!items.length || items.length > max) die(`"${spec.template}" takes 1 to ${max} photos in "items".`);
for (const it of items) if (!it.src || !fs.existsSync(rel(it.src))) die(`Photo not found: ${it.src}`);

// HyperFrames' background removal, cached next to the work folders. Returns the RGBA pixels of the cutout.
function removeBackground(it) {
  const src = rel(it.src), dir = path.join(gfxDir, '.work', 'cutouts');
  const out = path.join(dir, `${path.basename(src).replace(/\.[^.]+$/, '')}_${Math.round(fs.statSync(src).mtimeMs)}.png`);
  if (!fs.existsSync(out)) {
    fs.mkdirSync(dir, { recursive: true });
    process.stdout.write(`Cutting out ${path.basename(src)} ... `);
    const r = spawnSync(`npx --yes ${HYPERFRAMES} remove-background "${src}" -o "${out}"`, { shell: true, encoding: 'utf8', env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1' } });
    if (r.status !== 0 || !fs.existsSync(out)) die(`Background removal failed for ${it.src}:\n${`${r.stdout}\n${r.stderr}`.trim().split('\n').slice(-10).join('\n')}`);
    console.log('done');
  }
  return runBuffer('ffmpeg', ['-v', 'error', '-i', out, '-vf', 'format=rgba', '-frames:v', '1', '-f', 'rawvideo', '-']);
}

function loadBeats() {
  // sync: { src: music file, in: music.in of the ad, start: program time where this graphic starts }
  const src = rel(spec.sync.src);
  if (!fs.existsSync(src)) die(`sync: ${spec.sync.src} not found.`);
  const file = src.replace(/\.[^.]+$/, '.beats.json');
  if (!fs.existsSync(file)) run(process.execPath, [path.join(SKILL_DIR, 'scripts', 'beats.mjs'), src]);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// ---------------------------------------------------------------- photos
// Studio shots on a light backdrop: the backdrop's soft gradient is fitted from the photo's edges and divided out,
// so it becomes exactly the background color and the photos slide with no visible seam. Garments are not cut out or
// repainted, and the natural floor shadow stays. Returns the corrected pixels and the product's bounds.
function flattenBackdrop(it, bg, matte = false) {
  const ai = matte ? removeBackground(it) : null;
  const abs = rel(it.src), { width: w, height: h } = probe(abs);
  const px = runBuffer('ffmpeg', ['-v', 'error', '-i', abs, '-vf', 'format=rgb24', '-frames:v', '1', '-f', 'rawvideo', '-']);
  const basis = (x, y) => { const u = x / w - 0.5, v = y / h - 0.5; return [1, u, v, u * u, u * v, v * v]; };
  const samples = [];
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
    if (x > w * 0.07 && x < w * 0.93 && y > h * 0.14 && y < h * 0.93) continue;
    const o = (y * w + x) * 3;
    if (Math.min(px[o], px[o + 1], px[o + 2]) > 180) samples.push([basis(x, y), px[o], px[o + 1], px[o + 2]]);
  }
  if (samples.length < 200) die(`${it.src}: the carousel needs a product shot on a light, plain backdrop with some margin around it.`);
  const fit = [1, 2, 3].map((c) => {
    const A = Array.from({ length: 6 }, () => new Float64Array(7));
    for (const q of samples) for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) A[i][j] += q[0][i] * q[0][j]; A[i][6] += q[0][i] * q[c]; }
    for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < 7; j++) A[k][j] -= f * A[i][j]; }
    return A.map((r, i) => r[6] / r[i]);
  });
  const b = { x0: w, y0: h, x1: 0, y1: 0 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = basis(x, y), o = (y * w + x) * 3;
    let dark = 0;
    for (let c = 0; c < 3; c++) {
      const v = (px[o + c] * bg[c]) / (fit[c][0] + fit[c][1] * e[1] + fit[c][2] * e[2] + fit[c][3] * e[3] + fit[c][4] * e[4] + fit[c][5] * e[5]);
      px[o + c] = Math.min(255, Math.max(0, Math.round(v)));
      dark = Math.max(dark, bg[c] - px[o + c]);
    }
    if (dark > 70) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); }
  }
  if (matte) return { ...cutOut(px, w, h, bg, ai), w, h, b: { x0: b.x0 / w, x1: b.x1 / w, y0: b.y0 / h, y1: b.y1 / h } };
  // What is left of the backdrop's texture (connected to the photo's edge, within a few levels of the background)
  // becomes the exact background color. The tone eases back in with distance, so the floor shadow keeps its falloff.
  const TOL = 18, seen = new Uint8Array(w * h), queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const push = (i) => {
    if (seen[i]) return;
    const o = i * 3;
    const r = px[o] - bg[0], g = px[o + 1] - bg[1], b = px[o + 2] - bg[2];
    // The backdrop and its shadow keep the background's tint. White garments are more neutral: never let it spread there.
    if (Math.max(r, g, b) > 8 || Math.min(r, g, b) < -TOL || Math.abs(b - r) > 6) return;
    seen[i] = 1; queue[tail++] = i;
  };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (head < tail) {
    const i = queue[head++], x = i % w;
    if (x) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  for (let i = 0; i < w * h; i++) if (seen[i]) {
    const o = i * 3, d = [0, 1, 2].map((c) => px[o + c] - bg[c]);
    const darker = Math.max(0, -Math.min(...d)), k = Math.min(1, Math.max(0, (darker - 6) / (TOL - 6)));
    for (let c = 0; c < 3; c++) px[o + c] = Math.round(bg[c] + d[c] * k * k * (3 - 2 * k));
  }
  return { px, w, h, b: { x0: b.x0 / w, x1: b.x1 / w, y0: b.y0 / h, y1: b.y1 / h } };
}

// For a photo background the product shot is cut out in two parts. Above the box, HyperFrames' background removal (an
// AI model) cuts out the garments, which keeps a white shirt whole against the cream backdrop; the model drops the box
// itself, though. From the top of the box down, the flattened backdrop and its floor shadow are found from the photo's
// edges inwards (they are the background color, or a darker shade of it): the backdrop becomes transparent and the
// shadow a soft black that darkens what is behind it. Returns RGBA pixels.
function cutOut(px, w, h, bg, ai) {
  const out = Buffer.alloc(w * h * 4), seen = new Uint8Array(w * h), queue = new Int32Array(w * h);
  const shade = (i) => {
    const o = i * 3, s = (px[o] + px[o + 1] + px[o + 2]) / (bg[0] + bg[1] + bg[2]);
    if (s > 1.03 || s < 0.3) return -1;
    for (let c = 0; c < 3; c++) if (Math.abs(px[o + c] - s * bg[c]) > 5 + 4 * (1 - s)) return -1;
    return s;
  };
  let head = 0, tail = 0;
  const push = (i) => { if (!seen[i] && shade(i) >= 0) { seen[i] = 1; queue[tail++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (head < tail) {
    const i = queue[head++], x = i % w;
    if (x) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  // Keep only the largest solid piece (the product); specks of floor texture become backdrop.
  const comp = new Int32Array(w * h).fill(-1), sizes = [];
  for (let i0 = 0; i0 < w * h; i0++) if (!seen[i0] && comp[i0] < 0) {
    const id = sizes.length; let n = 0; head = tail = 0; queue[tail++] = i0; comp[i0] = id;
    while (head < tail) {
      const i = queue[head++], x = i % w; n++;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && comp[j] < 0) { comp[j] = id; queue[tail++] = j; }
    }
    sizes.push(n);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  // The box starts a little above the lowest row the model kept.
  let low = 0;
  for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) if (ai[(y * w + x) * 4 + 3] > 128) n++; if (n > w * 0.05) low = y; }
  const boxTop = Math.round(low - h * 0.03);
  for (let i = 0; i < w * h; i++) {
    const o = i * 3, q = i * 4, y = Math.floor(i / w);
    const model = Math.min(1, Math.max(0, (ai[q + 3] / 255 - 0.35) / 0.6)); // a little tighter, so no light halo
    let mine = 0, shadow = 0;
    if (y >= boxTop) {
      if (!seen[i] && comp[i] === main) mine = 1;
      else if (seen[i]) shadow = Math.min(1, Math.max(0, (1 - shade(i) - 0.03) / 0.97)) * 0.9;
    }
    const a = Math.max(model, mine);
    // Product pixels over the shadow: the product wins, the shadow fills the rest.
    out[q] = px[o] * a; out[q + 1] = px[o + 1] * a; out[q + 2] = px[o + 2] * a;
    const alpha = a + shadow * (1 - a);
    if (alpha > 0) for (let c = 0; c < 3; c++) out[q + c] = Math.round(out[q + c] / alpha);
    out[q + 3] = Math.round(alpha * 255);
  }
  return { px: out, alpha: true };
}

// Finds the subject's bounds and whether the photo is a cutout (alpha), on plain white, or a normal photo.
let product = null; // carousel: the area the products cover, as fractions of the photo (shared, so nothing jumps)
if (carousel) {
  if (!LIGHT.includes(background)) die(`The carousel needs a light background: ${LIGHT.join(', ')}.`);
  const bg = [1, 3, 5].map((k) => parseInt(COLORS[background].slice(k, k + 2), 16));
  product = { x0: 1, y0: 1, x1: 0, y1: 0 };
  for (const [i, it] of items.entries()) {
    it.flat = flattenBackdrop(it, bg, !!bgImage);
    it.kind = 'studio';
    it.ratio = it.flat.w / it.flat.h;
    it.file = `p${i + 1}.png`;
    if (Math.abs(it.ratio - items[0].ratio) > 0.01) die(`${it.src} has a different shape from the first photo. Use photos with the same proportions.`);
    for (const k of ['x0', 'y0']) product[k] = Math.min(product[k], it.flat.b[k]);
    for (const k of ['x1', 'y1']) product[k] = Math.max(product[k], it.flat.b[k]);
  }
} else for (const [i, it] of items.entries()) {
  const abs = rel(it.src), info = probe(abs), w = 400, h = Math.max(1, Math.round((info.height / info.width) * 400));
  const px = runBuffer('ffmpeg', ['-v', 'error', '-i', abs, '-vf', `scale=${w}:${h},format=rgba`, '-frames:v', '1', '-f', 'rawvideo', '-']);
  const at = (x, y) => { const o = (y * w + x) * 4; return { a: px[o + 3], min: Math.min(px[o], px[o + 1], px[o + 2]) }; };
  const border = [];
  for (let x = 0; x < w; x++) border.push(at(x, 1), at(x, h - 2));
  for (let y = 0; y < h; y++) border.push(at(1, y), at(w - 2, y));
  const hasAlpha = border.filter((p) => p.a < 20).length > border.length * 0.5;
  const white = !hasAlpha && border.filter((p) => p.min >= 228).length > border.length * 0.96;
  it.kind = it.cutout ?? (hasAlpha ? 'alpha' : white ? 'white' : 'photo');
  if (!['alpha', 'white', 'photo'].includes(it.kind)) die(`${it.src}: "cutout" must be "alpha", "white" or "photo".`);
  if (spec.template === 'looks' && it.kind === 'white') it.kind = 'photo';
  if (it.kind === 'white' && !LIGHT.includes(background)) {
    die(`${it.src} is on white, which only blends into a light background. Use background ${LIGHT.join(', ')}, a PNG cutout, or "cutout": "photo" to show it as a card.`);
  }
  let box = { x0: 0, y0: 0, x1: w, y1: h };
  if (it.kind !== 'photo') {
    const b = { x0: w, y0: h, x1: 0, y1: 0 };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = at(x, y);
      if (it.kind === 'alpha' ? p.a > 20 : p.min < 225) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x + 1); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y + 1); }
    }
    if (b.x1 > b.x0) box = { x0: Math.max(0, b.x0 - 3), y0: Math.max(0, b.y0 - 3), x1: Math.min(w, b.x1 + 3), y1: Math.min(h, b.y1 + 3) };
  }
  it.crop = { x: Math.floor((box.x0 / w) * info.width), y: Math.floor((box.y0 / h) * info.height), w: Math.floor(((box.x1 - box.x0) / w) * info.width), h: Math.floor(((box.y1 - box.y0) / h) * info.height) };
  it.ratio = it.crop.w / it.crop.h;
  it.file = `p${i + 1}.${it.kind === 'alpha' ? 'png' : 'jpg'}`;
}

// ---------------------------------------------------------------- timing
// Photos with "at" keep it. The rest are spread so the last one lands at about 70% (looks: evenly to the end).
const spread = spec.template === 'looks' ? duration / items.length : (duration * 0.7) / Math.max(1, items.length - 1);
const hits = beats && [...beats.accents.filter((a) => a.strength >= 0.3), ...beats.beats].map((b) => ({ t: b.t - zero, s: b.strength ?? 0.3 })).filter((b) => b.t > 0.1 && b.t < duration);
let prev = 0;
for (const [i, it] of items.entries()) {
  let t = it.at ?? i * spread;
  if (i > 0 && it.at === undefined && hits) {
    const near = hits.filter((b) => Math.abs(b.t - t) <= 0.3 && b.t > prev + 0.2).sort((a, b) => (b.s - Math.abs(b.t - t)) - (a.s - Math.abs(a.t - t)))[0];
    if (near) t = near.t;
  }
  if (t < prev) die(`Photo ${i + 1} comes before photo ${i}. Put the items in order of "at".`);
  if (t > duration - 0.3) die(`Photo ${i + 1} lands at ${round3(t)} s, too close to the end (${round3(duration)} s). Use a longer duration or fewer photos.`);
  it.t = round3(t);
  prev = t;
}

// ---------------------------------------------------------------- layout
const dark = background !== 'none' && !LIGHT.includes(background);
const type = spec.mode === 'native'
  ? { size: 72, line: 1.15, maxChars: 20, css: 'font:700 72px/1.15 "HK Grotesk";color:#fff;-webkit-text-stroke:10px #000;paint-order:stroke fill;text-shadow:4px 4px 0 rgba(0,0,0,.5)' }
  : { size: 64, line: 1.25, maxChars: 24, css: `font:500 64px/1.25 "HK Grotesk";letter-spacing:.03em;color:${dark || background === 'none' ? COLORS.clay : COLORS.charcoal}` };
const titleLines = spec.title && !carousel ? wrapText(spec.title, type.maxChars) : [];
if (titleLines.length > 2) die(`The title takes ${titleLines.length} lines. Keep it to 2 (about ${type.maxChars * 2} characters).`);

// Areas the photos may use: inside the safe zone, below the title, and clear of TikTok's buttons on 9:16.
function areas(fmt) {
  const s = fmt.safe, top = s.y0 + (titleLines.length ? titleLines.length * type.size * type.line + 40 : 0);
  const b = fmt.blocked[0];
  return b ? [{ x0: s.x0, x1: s.x1, y0: top, y1: b.y0 }, { x0: s.x0, x1: b.x0, y0: top, y1: s.y1 }] : [{ x0: s.x0, x1: s.x1, y0: top, y1: s.y1 }];
}

// Flat lay: tries every way to break the photos into rows and keeps the one with the largest photos.
function flatLay(fmt) {
  const GAP = 28, n = items.length;
  let best = null;
  for (const A of areas(fmt)) {
    const W = A.x1 - A.x0, H = A.y1 - A.y0;
    for (let mask = 0; mask < 1 << (n - 1); mask++) {
      const rows = [[0]];
      for (let i = 1; i < n; i++) if (mask & (1 << (i - 1))) rows.push([i]); else rows.at(-1).push(i);
      const full = rows.map((r) => (W - GAP * (r.length - 1)) / r.reduce((a, i) => a + items[i].ratio, 0));
      const cap = (H - GAP * (rows.length - 1)) / rows.length;
      let hs = full.map((h) => Math.min(h, cap * 1.5));
      const k = Math.min(1, (H - GAP * (rows.length - 1)) / hs.reduce((a, b) => a + b, 0));
      hs = hs.map((h) => h * k);
      const sizes = rows.flatMap((r, j) => r.map((i) => hs[j] ** 2 * items[i].ratio));
      const score = sizes.reduce((a, b) => a + b, 0) + n * Math.min(...sizes); // large overall, with no tiny piece
      if (!best || score > best.score) best = { score, A, rows, hs };
    }
  }
  const { A, rows, hs } = best, total = hs.reduce((a, b) => a + b, 0) + GAP * (rows.length - 1);
  const out = [];
  let y = A.y0 + (A.y1 - A.y0 - total) / 2;
  rows.forEach((r, j) => {
    const w = r.reduce((a, i) => a + hs[j] * items[i].ratio, 0) + GAP * (r.length - 1);
    let x = A.x0 + (A.x1 - A.x0 - w) / 2;
    for (const i of r) { out[i] = { x, y, w: hs[j] * items[i].ratio, h: hs[j] }; x += hs[j] * items[i].ratio + GAP; }
    y += hs[j] + GAP;
  });
  return out;
}

// Looks: one card size for all, centred. Photos fill the card (crop), cutouts stand whole inside it.
function cards(fmt) {
  const s = fmt.safe, top = areas(fmt)[0].y0, h = s.y1 - top, w = Math.min(fmt.width * 0.8, h * 0.75);
  return items.map(() => ({ x: (fmt.width - w) / 2, y: top, w, h }));
}

// Carousel: logo, product and offer stacked in the safe zone. The offer takes one line on 4:5; on 9:16 it takes two
// and stays clear of TikTok's buttons. The product gets the height that is left.
function carouselLayout(fmt) {
  const s = fmt.safe, tall = fmt.blocked.length > 0, cx = tall ? fmt.width / 2 : (s.x0 + s.x1) / 2;
  const z = tall ? { logo: 64, label: 64, text: 50, code: 44 } : { logo: 50, label: 50, text: 38, code: 34 };
  const o = spec.offer ?? {};
  const lines = o.text ? (Array.isArray(o.text) ? (tall ? o.text : [o.text.join(' ')]) : [o.text]) : [];
  const heights = [o.label ? z.label * 1.2 + 20 : 0, lines.length * z.text * 1.25, o.code ? z.code * 1.2 + 18 : 0].filter(Boolean);
  const offerH = heights.reduce((a, b) => a + b, 0) + 14 * Math.max(0, heights.length - 1);
  const logoH = spec.logo === false ? 0 : z.logo;
  const gap = tall ? 44 : 22, top = s.y0 + 4 + (logoH ? logoH * 2 : 0); // clear space = the logo's cap height
  const pw = product.x1 - product.x0, ph = (product.y1 - product.y0) / items[0].ratio; // in photo widths
  const bottom = tall ? Math.min(s.y1 - 8 - offerH - gap, fmt.blocked[0].y0) : s.y1 - 4 - offerH - gap;
  const size = Math.min((s.x1 - s.x0) / pw, (bottom - top) / ph); // width of the whole photo
  const height = ph * size, spare = (bottom - top - height) / 2;
  return { z, lines, cx, logoH, size, offerTop: bottom + gap, offerW: tall ? 2 * (fmt.blocked[0].x0 - cx) - 4 : s.x1 - s.x0,
    logoTop: s.y0 + 4, left: cx - (product.x0 + pw / 2) * size, top: top + spare - (product.y0 / items[0].ratio) * size };
}

function carouselHtml(fmt) {
  const { width: W, height: H } = fmt, L = carouselLayout(fmt), o = spec.offer ?? {}, h = L.size / items[0].ratio;
  const px = (n) => `${round3(n)}px`;
  // Transition k brings in slide k. "alternate" swaps sides each time, so the carousel goes back and forth.
  const dir = (k) => (spec.direction === 'alternate' ? (k % 2 ? 1 : -1) : spec.direction === 'left' ? -1 : 1);
  // With a loop the first photo appears twice: at the start, and again at the end to close the loop.
  const slides = [...items.map((it) => ({ file: it.file, t: it.t })), ...(loopAt ? [{ file: items[0].file, t: loopAt }] : [])];
  const els = slides.map((sl, i) => `        <div id="s${i + 1}" class="slide"><img src="assets/${sl.file}" alt=""></div>`).join('\n');
  const travel = Math.ceil(Math.max(W, L.left + L.size, W - L.left)); // far enough that a waiting photo is fully out of frame
  const js = slides.map((sl, i) => {
    const next = slides[i + 1], out = [];
    if (i) out.push(`tl.fromTo("#s${i + 1}", { x: ${-dir(i) * travel} }, { x: 0, duration: ${SLIDE}, ease: "power3.inOut" }, ${round3(sl.t - SLIDE / 2)});`);
    if (next) out.push(`tl.${i ? 'to' : 'fromTo'}("#s${i + 1}", ${i ? '' : '{ x: 0 }, '}{ x: ${dir(i + 1) * travel}, duration: ${SLIDE}, ease: "power3.inOut"${i ? '' : ', immediateRender: false'} }, ${round3(next.t - SLIDE / 2)});`);
    return out.join('\n      ');
  }).join('\n      ');
  return page(fmt, `      .slide { position: absolute; inset: 0; }
      .slide img { position: absolute; left: ${px(L.left)}; top: ${px(L.top)}; width: ${px(L.size)}; height: ${px(h)};
        mask-image: linear-gradient(to right, transparent, #000 6%, #000 94%, transparent), linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent); mask-composite: intersect; }
      #logo { position: absolute; left: ${px(L.cx - L.logoH * 3)}; top: ${px(L.logoTop)}; width: ${px(L.logoH * 6)}; height: ${px(L.logoH)}; }
      #offer { position: absolute; left: ${px(L.cx - L.offerW / 2)}; width: ${px(L.offerW)}; top: ${px(L.offerTop)}; display: flex; flex-direction: column; align-items: center; gap: 14px;
        font-family: "HK Grotesk"; letter-spacing: 0.03em; color: ${bgImage ? COLORS.clay : COLORS.charcoal}; white-space: nowrap; text-align: center; }
      ${bgImage ? '#text { text-shadow: 0 2px 14px rgba(33, 33, 33, 0.55); }' : ''}${snow ? `
      .flake { position: absolute; left: 0; top: 0; border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, 0.95), rgba(255, 255, 255, 0) 70%); }` : ''}
      #label { background: ${CITRUS}; color: ${COLORS.charcoal}; font-weight: 600; font-size: ${L.z.label}px; line-height: 1.2; padding: 10px 24px; }
      #text { font-weight: 500; font-size: ${L.z.text}px; line-height: 1.25; }
      #code { background: ${COLORS.charcoal}; color: ${COLORS.clay}; font-weight: 500; font-size: ${L.z.code}px; line-height: 1.2; padding: 9px 24px; border-radius: 6px; }`,
  `${els}
${L.logoH ? '        <img id="logo" src="assets/logo.png" alt="">\n' : ''}        <div id="offer">
${[o.label && `          <div id="label">${esc(o.label)}</div>`, L.lines.length && `          <div id="text">${L.lines.map(esc).join('<br>')}</div>`, o.code && `          <div id="code">${esc(o.code)}</div>`].filter(Boolean).join('\n')}
        </div>${snow ? '\n' + flakes(fmt).map((f, i) => `        <div id="f${i + 1}" class="flake" style="width:${f.d}px;height:${f.d}px;opacity:${f.a}"></div>`).join('\n') : ''}`,
  js + (snow ? '\n      ' + flakes(fmt).map((f, i) => {
    // Each flake falls a whole number of screens and sways a whole number of times over the graphic, so the loop is seamless.
    const span = fmt.height + 2 * f.d;
    return `tl.fromTo("#f${i + 1}", { x: 0, y: ${f.y} }, { x: 1, y: ${f.y + f.k * span}, duration: ${round3(duration)}, ease: "none", modifiers: { x: (v) => (${f.x} + ${f.sway} * Math.sin(6.2832 * (${f.m} * parseFloat(v) + ${f.p}))) + "px", y: (v) => ((parseFloat(v) % ${span}) - ${f.d}) + "px" } }, 0);`;
  }).join('\n      ') : ''));
}

// Snowflakes from a fixed seed, so every render is the same. Bigger flakes are nearer: faster, softer and fewer.
function flakes({ width: W, height: H }) {
  let seed = 20261214;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: Math.round(snow.count * (W * H) / (1080 * 1350)) }, () => {
    const z = rnd() ** 2.2, d = Math.round(5 + z * 20);
    return { d, x: round3(rnd() * W - d / 2), y: round3(rnd() * (H + 2 * d)), k: z > 0.45 ? 2 : 1, m: 1 + Math.floor(rnd() * 3), p: round3(rnd()), sway: round3(6 + z * 26), a: round3(0.55 + 0.4 * (1 - z * 0.6)) };
  });
}

// ---------------------------------------------------------------- HTML
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const titleHtml = () => titleLines.map((l) => (spec.mode === 'branded' ? esc(l).replace(/\*(.+?)\*/g, '<em>$1</em>') : esc(l).replace(/\*/g, ''))).join('<br>');

function html(fmt) {
  if (carousel) return carouselHtml(fmt);
  const { width: W, height: H, safe } = fmt;
  const looks = spec.template === 'looks';
  const boxes = looks ? cards(fmt) : flatLay(fmt);
  const px = (n) => `${round3(n)}px`;
  const els = items.map((it, i) => {
    const b = boxes[i], f = { x: 0.5, y: looks ? 0.12 : 0.5, ...it.focus };
    const fit = looks && it.kind === 'photo' ? 'cover' : 'contain';
    return `      <div id="p${i + 1}" class="piece ${it.kind}" style="left:${px(b.x)};top:${px(b.y)};width:${px(b.w)};height:${px(b.h)};z-index:${i + 1}"><img id="img${i + 1}" src="assets/${it.file}" alt="" style="object-fit:${fit};object-position:${f.x * 100}% ${f.y * 100}%;transform-origin:${f.x * 100}% ${f.y * 100}%"></div>`;
  }).join('\n');

  // Every piece has a fixed resting tilt, so a re-render is identical.
  const tilt = [-1.2, 1, -0.6, 1.4, -1, 0.7, -1.5, 0.9, -0.8, 1.2, -1.1, 0.6];
  const js = items.map((it, i) => {
    const b = boxes[i], el = `#p${i + 1}`, start = round3(Math.max(0, it.t - LEAD)), rest = looks ? tilt[i] : it.kind === 'photo' ? tilt[i] * 0.8 : 0;
    const L = [];
    if (it.t <= 0) L.push(`tl.set("${el}", { rotation: ${rest}, opacity: 1 }, 0);`); // in place from frame 1
    else if (looks) L.push(`tl.fromTo("${el}", { y: ${H}, rotation: ${rest * 5}, opacity: 1 }, { y: 0, rotation: ${rest}, opacity: 1, duration: 0.35, ease: "power3.out" }, ${start});`);
    else {
      // Come in from the side of the frame the piece sits on.
      const dx = b.x + b.w / 2 - W / 2, dy = b.y + b.h / 2 - H / 2, horizontal = Math.abs(dx) > 60;
      L.push(`tl.fromTo("${el}", { x: ${horizontal ? Math.sign(dx) * 260 : 0}, y: ${horizontal ? 0 : (Math.sign(dy) || 1) * 260}, rotation: ${rest + (dx < 0 ? -7 : 7)}, scale: 1.12, opacity: 0 }, { x: 0, y: 0, rotation: ${rest}, scale: 1, opacity: 1, duration: 0.35, ease: "power3.out" }, ${start});`);
    }
    if (looks) L.push(`tl.fromTo("#img${i + 1}", { scale: 1 }, { scale: 1.07, duration: ${round3(duration - start)}, ease: "none" }, ${start});`);
    return L.join('\n      ');
  }).join('\n      ');

  return page(fmt, `      .piece { position: absolute; opacity: 0; }
      .piece img { display: block; width: 100%; height: 100%; }
      .photo { overflow: hidden; box-shadow: 0 14px 34px rgba(33, 33, 33, 0.22); }
      .alpha { filter: drop-shadow(0 12px 18px rgba(33, 33, 33, 0.22)); }
      .white { mix-blend-mode: multiply; }
      #title { position: absolute; left: ${safe.x0}px; width: ${safe.x1 - safe.x0}px; top: ${safe.y0 + 6}px; text-align: center; white-space: nowrap; z-index: 50; ${type.css}; }
      #title em { font-family: "IvyOra Display"; font-weight: 300; font-style: italic; font-size: 1.2em; line-height: 1; }`,
  els, js, titleLines.length ? `\n      <div id="title">${titleHtml()}</div>` : '');
}

// The HyperFrames document around a template's own styles, elements and tweens.
function page({ width: W, height: H }, css, els, js, after = '') {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <script src="${GSAP}"></script>
    <style>
      @font-face { font-family: "HK Grotesk"; font-weight: 500; src: url("assets/fonts/HKGrotesk-Medium.ttf"); }
      @font-face { font-family: "HK Grotesk"; font-weight: 600; src: url("assets/fonts/HKGrotesk-SemiBold.ttf"); }
      @font-face { font-family: "HK Grotesk"; font-weight: 700; src: url("assets/fonts/HKGrotesk-Bold.ttf"); }
      @font-face { font-family: "IvyOra Display"; font-weight: 300; font-style: italic; src: url("assets/fonts/IvyOra-LightItalic.ttf"); }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${background === 'none' ? 'transparent' : COLORS[background]}; }
      #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; }
      #bg { position: absolute; inset: 0; background: ${bgImage ? 'url("assets/bg.jpg") center / cover' : background === 'none' ? 'transparent' : COLORS[background]}; }
      #stage { position: absolute; inset: 0; }
${css}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${round3(duration)}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
      <div id="bg"></div>
      <div id="stage">
${els}
      </div>${after}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      ${js}
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
}

// ---------------------------------------------------------------- render
function findBrowser() {
  if (process.env.HYPERFRAMES_BROWSER_PATH) return process.env.HYPERFRAMES_BROWSER_PATH;
  const { ProgramFiles: a, 'ProgramFiles(x86)': b, LOCALAPPDATA: c } = process.env;
  return [
    ...[a, b, c].filter(Boolean).flatMap((r) => [path.join(r, 'Google/Chrome/Application/chrome.exe')]),
    ...[a, b].filter(Boolean).map((r) => path.join(r, 'Microsoft/Edge/Application/msedge.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
  ].find((p) => fs.existsSync(p));
}

console.log(`${id} (${spec.template}, ${round3(duration)} s): ${items.map((it) => `${path.basename(it.src)} [${it.kind}] @ ${it.t}`).join(', ')}${loopAt ? `, loop @ ${round3(loopAt)}` : ''}`);
const ext = background === 'none' ? 'mov' : 'mp4';
const outputs = {};
for (const f of formats) {
  const fmt = FORMATS[f], work = path.join(gfxDir, '.work', `${id}_${f}`);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(path.join(work, 'assets', 'fonts'), { recursive: true });
  for (const [from, to] of [['HKGrotesk-Medium.ttf'], ['HKGrotesk-SemiBold.ttf'], ['HKGrotesk-Bold.ttf'], ['IvyOra Display Light Italic.ttf', 'IvyOra-LightItalic.ttf']]) fs.copyFileSync(path.join(FONTS_DIR, from), path.join(work, 'assets', 'fonts', to ?? from));
  if (carousel) {
    const { size } = carouselLayout(fmt);
    run('ffmpeg', ['-y', '-v', 'error', '-i', path.join(ASSETS, 'logos', `stately-wordmark-${spec.logo ?? (bgImage ? 'dark-citrus' : 'charcoal')}.png`), '-vf', 'scale=1200:-1:flags=lanczos', path.join(work, 'assets', 'logo.png')]);
    if (bgImage) run('ffmpeg', ['-y', '-v', 'error', '-i', rel(bgImage), '-vf', `scale=${fmt.width}:${fmt.height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${fmt.width}:${fmt.height}`, '-frames:v', '1', '-q:v', '2', path.join(work, 'assets', 'bg.jpg')]);
    for (const it of items) {
      const raw = path.join(work, 'flat.rgb');
      fs.writeFileSync(raw, it.flat.px);
      run('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', it.flat.alpha ? 'rgba' : 'rgb24', '-s', `${it.flat.w}x${it.flat.h}`, '-i', raw, '-vf', `scale=${Math.round(Math.min(it.flat.w, size * 1.5))}:-1:flags=lanczos`, path.join(work, 'assets', it.file)]);
      fs.unlinkSync(raw);
    }
  } else for (const it of items) {
    const c = it.crop;
    // Near-white paper is lifted to pure white so no box shows when it blends into the background.
    const vf = [`crop=${c.w}:${c.h}:${c.x}:${c.y}`, "scale='min(1800,iw)':'min(1800,ih)':force_original_aspect_ratio=decrease:flags=lanczos", ...(it.kind === 'white' ? ['format=gbrp', 'colorlevels=rimax=0.9:gimax=0.9:bimax=0.9'] : [])];
    run('ffmpeg', ['-y', '-v', 'error', '-i', rel(it.src), '-vf', vf.join(','), '-frames:v', '1', ...(it.kind === 'alpha' ? [] : ['-q:v', '2', '-pix_fmt', 'yuvj444p']), path.join(work, 'assets', it.file)]);
  }
  fs.writeFileSync(path.join(work, 'index.html'), html(fmt));
  if (args.includes('--html')) { console.log(`${f}: ${path.relative(process.cwd(), work)}`); continue; }

  const browser = findBrowser();
  if (!browser) die('Google Chrome or Edge was not found. Install Chrome, or set HYPERFRAMES_BROWSER_PATH.');
  process.stdout.write(`Rendering ${f} ... `);
  // cwd is the work folder and every argument is a plain word, so nothing needs quoting in the shell.
  const r = spawnSync(`npx --yes ${HYPERFRAMES} render -o out.${ext} --format ${ext} --fps ${FPS} --quality ${args.includes('--draft') ? 'draft' : 'delivery'} --no-best-effort`, {
    cwd: work, shell: true, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, HYPERFRAMES_BROWSER_PATH: browser, HYPERFRAMES_NO_TELEMETRY: '1' },
  });
  const made = path.join(work, `out.${ext}`);
  if (r.status !== 0 || !fs.existsSync(made)) die(`HyperFrames failed:\n${`${r.stdout}\n${r.stderr}`.trim().split('\n').slice(-25).join('\n')}`);
  const out = path.join(gfxDir, `${id}_${f}.${ext}`);
  fs.copyFileSync(made, out);
  const i = probe(out);
  if (i.width !== fmt.width || i.height !== fmt.height || Math.abs(i.duration - duration) > 0.05) die(`${out} is ${i.width}x${i.height}, ${round3(i.duration)} s; expected ${fmt.width}x${fmt.height}, ${round3(duration)} s.`);
  outputs[f] = `graphics/${id}_${f}.${ext}`;
  console.log(path.relative(process.cwd(), out));
}
if (Object.keys(outputs).length) {
  const src = JSON.stringify(outputs);
  console.log(ext === 'mp4'
    ? `\nAdd to "clips" in timeline.json:\n  { "src": ${src}, "in": 0, "out": ${round3(duration)} }`
    : `\nAdd to "overlays" in timeline.json (set start and end):\n  { "id": "${id}", "src": ${src}, "start": 0, "end": ${round3(duration)} }`);
}

#!/usr/bin/env node
// Turns photos (JPG/PNG) into an animated graphic with HyperFrames, one file per format, ready for timeline.json.
//
// Usage: node photo-motion.mjs projects/<ad>/graphics/<id>.json [--format 4x5] [--draft] [--html]
//   --draft  fast, lower quality render     --html  write the HyperFrames project without rendering it
//
// Templates:
//   outfit-build  the pieces of an outfit arrive one by one and form a flat lay
//   looks         full photos land on top of each other like cards, one per music hit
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
import { FONTS_DIR, SKILL_DIR, die, probe, run, runBuffer, round3 } from './lib/common.mjs';

const HYPERFRAMES = 'hyperframes@0.10.44';
const GSAP = 'https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js';
const COLORS = {
  clay: '#F2EFE6', cream: '#FFFCF2', sand: '#EEEAE0', olive: '#3C4239', 'dark-blue': '#2C3841', 'medium-green': '#25564D', charcoal: '#212121',
};
const LIGHT = ['clay', 'cream', 'sand'];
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
if (!['outfit-build', 'looks'].includes(spec.template)) die('"template" must be "outfit-build" or "looks".');
if (!['branded', 'native'].includes(spec.mode)) die('"mode" must be "branded" or "native" (the same as the ad).');
const background = spec.background ?? 'clay';
if (background !== 'none' && !COLORS[background]) die(`"background" must be one of ${Object.keys(COLORS).join(', ')}, or "none" for a transparent overlay.`);
const formats = (spec.formats ?? Object.keys(FORMATS)).filter((f) => !only.length || only.includes(f));
if (!formats.length || formats.some((f) => !FORMATS[f])) die('"formats" must list 9x16 and/or 4x5.');
const frames = Math.round(Number(spec.duration) * FPS);
if (!(frames >= 15)) die('"duration" (seconds, 0.5 or more) is required.');
const duration = frames / FPS;
const items = (spec.items ?? []).map((it) => (typeof it === 'string' ? { src: it } : { ...it }));
const max = spec.template === 'looks' ? 12 : 8;
if (!items.length || items.length > max) die(`"${spec.template}" takes 1 to ${max} photos in "items".`);
for (const it of items) if (!it.src || !fs.existsSync(rel(it.src))) die(`Photo not found: ${it.src}`);

// ---------------------------------------------------------------- photos
// Finds the subject's bounds and whether the photo is a cutout (alpha), on plain white, or a normal photo.
for (const [i, it] of items.entries()) {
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
let hits = null;
if (spec.sync) {
  // sync: { src: music file, in: music.in of the ad, start: program time where this graphic starts }
  const src = rel(spec.sync.src);
  if (!fs.existsSync(src)) die(`sync: ${spec.sync.src} not found.`);
  const file = src.replace(/\.[^.]+$/, '.beats.json');
  if (!fs.existsSync(file)) run(process.execPath, [path.join(SKILL_DIR, 'scripts', 'beats.mjs'), src]);
  const beats = JSON.parse(fs.readFileSync(file, 'utf8'));
  const zero = Number(spec.sync.in ?? 0) + Number(spec.sync.start ?? 0);
  hits = [...beats.accents.filter((a) => a.strength >= 0.3), ...beats.beats].map((b) => ({ t: b.t - zero, s: b.strength ?? 0.3 })).filter((b) => b.t > 0.1 && b.t < duration);
}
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
const titleLines = spec.title ? wrapText(spec.title, type.maxChars) : [];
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

// ---------------------------------------------------------------- HTML
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const titleHtml = () => titleLines.map((l) => (spec.mode === 'branded' ? esc(l).replace(/\*(.+?)\*/g, '<em>$1</em>') : esc(l).replace(/\*/g, ''))).join('<br>');

function html(fmt) {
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

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <script src="${GSAP}"></script>
    <style>
      @font-face { font-family: "HK Grotesk"; font-weight: 500; src: url("assets/fonts/HKGrotesk-Medium.ttf"); }
      @font-face { font-family: "HK Grotesk"; font-weight: 700; src: url("assets/fonts/HKGrotesk-Bold.ttf"); }
      @font-face { font-family: "IvyOra Display"; font-weight: 300; font-style: italic; src: url("assets/fonts/IvyOra-LightItalic.ttf"); }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${background === 'none' ? 'transparent' : COLORS[background]}; }
      #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; }
      #bg { position: absolute; inset: 0; background: ${background === 'none' ? 'transparent' : COLORS[background]}; }
      #stage { position: absolute; inset: 0; }
      .piece { position: absolute; opacity: 0; }
      .piece img { display: block; width: 100%; height: 100%; }
      .photo { overflow: hidden; box-shadow: 0 14px 34px rgba(33, 33, 33, 0.22); }
      .alpha { filter: drop-shadow(0 12px 18px rgba(33, 33, 33, 0.22)); }
      .white { mix-blend-mode: multiply; }
      #title { position: absolute; left: ${safe.x0}px; width: ${safe.x1 - safe.x0}px; top: ${safe.y0 + 6}px; text-align: center; white-space: nowrap; z-index: 50; ${type.css}; }
      #title em { font-family: "IvyOra Display"; font-weight: 300; font-style: italic; font-size: 1.2em; line-height: 1; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${round3(duration)}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
      <div id="bg"></div>
      <div id="stage">
${els}
      </div>${titleLines.length ? `\n      <div id="title">${titleHtml()}</div>` : ''}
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

console.log(`${id} (${spec.template}, ${round3(duration)} s): ${items.map((it) => `${path.basename(it.src)} [${it.kind}] @ ${it.t}`).join(', ')}`);
const ext = background === 'none' ? 'mov' : 'mp4';
const outputs = {};
for (const f of formats) {
  const fmt = FORMATS[f], work = path.join(gfxDir, '.work', `${id}_${f}`);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(path.join(work, 'assets', 'fonts'), { recursive: true });
  for (const [from, to] of [['HKGrotesk-Medium.ttf'], ['HKGrotesk-Bold.ttf'], ['IvyOra Display Light Italic.ttf', 'IvyOra-LightItalic.ttf']]) fs.copyFileSync(path.join(FONTS_DIR, from), path.join(work, 'assets', 'fonts', to ?? from));
  for (const it of items) {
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

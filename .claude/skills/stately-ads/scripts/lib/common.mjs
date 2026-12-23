// Shared helpers: paths, ffmpeg/ffprobe, timeline loading and validation.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMATS, FPS } from './formats.mjs';
import { STYLES } from './styles.mjs';

export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ASSETS = path.join(SKILL_DIR, 'assets');
export const FONTS_DIR = path.join(ASSETS, 'fonts');
// The endcards in use live in Air (references/endcards.md) and are downloaded per ad to
// projects/<ad>/endcard/<offer|no-offer>-<format>.mp4. These older ones are kept as a backup ("legacy").
export const ENDCARD_KINDS = ['offer', 'no-offer'];
export const LEGACY_ENDCARDS = {
  '9x16': path.join(ASSETS, 'endcards', 'endcard-9x16.mp4'),
  '4x5': path.join(ASSETS, 'endcards', 'endcard-4x5.mp4'),
};
export const SAFE_ZONE_PNG = {
  '9x16': path.join(ASSETS, 'safe-zones', 'safe-zone-9x16.png'),
  '4x5': path.join(ASSETS, 'safe-zones', 'safe-zone-4x5.png'),
};

export function run(cmd, args, { quiet = true, cwd } = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 30, cwd });
  if (r.error) {
    if (r.error.code === 'ENOENT') die(`"${cmd}" was not found. Install FFmpeg and make sure ffmpeg/ffprobe are on PATH.`);
    throw r.error;
  }
  if (r.status !== 0) {
    const tail = (r.stderr || '').split('\n').slice(-25).join('\n');
    throw new Error(`${cmd} failed (exit ${r.status}):\n${tail}`);
  }
  if (!quiet) process.stderr.write(r.stderr || '');
  return r;
}

// Like run(), but returns stdout as a Buffer (for raw frames).
export function runBuffer(cmd, args, { cwd } = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 30, cwd });
  if (r.status !== 0) throw new Error(`${cmd} failed: ${String(r.stderr).split('\n').slice(-6).join(' ')}`);
  return r.stdout;
}

const probeCache = new Map();
export function probe(file) {
  if (probeCache.has(file)) return probeCache.get(file);
  const r = run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  const j = JSON.parse(r.stdout);
  const v = j.streams.find((s) => s.codec_type === 'video');
  const a = j.streams.find((s) => s.codec_type === 'audio');
  const [num, den] = (v?.r_frame_rate || '0/1').split('/').map(Number);
  // Phone footage is often stored landscape with a rotation flag. FFmpeg auto-rotates on decode,
  // so report the size as displayed (swap width/height for ±90°).
  let rot = Number(v?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? v?.tags?.rotate ?? 0);
  // Phone photos carry their rotation in EXIF, which FFprobe reports on the frame. FFmpeg applies it when decoding.
  if (!rot && v?.codec_name === 'mjpeg') {
    const fj = JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-read_intervals', '%+#1', '-show_frames', '-of', 'json', file]).stdout || '{}');
    rot = Number(fj.frames?.[0]?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0);
  }
  const quarter = Math.abs(rot) % 180 === 90;
  const info = {
    duration: Number(j.format.duration) || 0,
    width: quarter ? v?.height : v?.width, height: quarter ? v?.width : v?.height, rotation: rot,
    fps: den ? num / den : 0,
    vcodec: v?.codec_name, pixFmt: v?.pix_fmt,
    hasAudio: !!a, acodec: a?.codec_name, sampleRate: Number(a?.sample_rate) || 0, channels: a?.channels || 0,
    isImage: !!v && ['png', 'mjpeg', 'jpeg', 'webp', 'bmp', 'tiff'].includes(v.codec_name) && !(Number(j.format.duration) > 0.5),
  };
  probeCache.set(file, info);
  return info;
}

export function die(msg) {
  console.error(`\nERROR: ${msg}\n`);
  process.exit(1);
}

// Escapes a path for use inside an ffmpeg filter argument (ass=..., movie=...).
export function filterPath(p) {
  return "'" + p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'") + "'";
}

export const round3 = (n) => Math.round(n * 1000) / 1000;

// Loads timeline.json, resolves paths and computes program times.
// Returns { tl, dir, errors, warnings }.
export function loadTimeline(file) {
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) die(`Timeline not found: ${abs}`);
  let tl;
  try { tl = JSON.parse(fs.readFileSync(abs, 'utf8')); } catch (e) { die(`${abs} is not valid JSON: ${e.message}`); }
  const dir = path.dirname(abs);
  const errors = [], warnings = [];
  const res = (p) => (p ? path.resolve(dir, p) : p);

  if (!tl.ad || !/^[A-Za-z0-9_-]+$/.test(tl.ad)) errors.push('"ad" is required and may only contain letters, digits, _ and - (e.g. "J510_DadFitsRemix").');
  tl.version = tl.version || 'V01';
  if (!['branded', 'native'].includes(tl.mode)) errors.push('"mode" must be "branded" or "native".');
  tl.formats = tl.formats || ['9x16', '4x5'];
  for (const f of tl.formats) if (!FORMATS[f]) errors.push(`Unknown format "${f}". Use "9x16" and/or "4x5".`);
  tl.fps = FPS;
  tl.loudness = tl.loudness ?? -14;

  // Clips: sequential on the main track.
  if (!Array.isArray(tl.clips) || tl.clips.length === 0) errors.push('"clips" must list at least one clip.');
  let t = 0;
  for (const [i, c] of (tl.clips || []).entries()) {
    c.id = c.id || `c${i + 1}`;
    // src is one file, or one per format: { "9x16": ..., "4x5": ... } (photo animations are made per format).
    c.files = {};
    for (const f of tl.formats) {
      const src = typeof c.src === 'string' ? c.src : c.src?.[f];
      const abs = res(src);
      if (!src || !fs.existsSync(abs)) { errors.push(`Clip ${c.id}: file for ${f} not found: ${src}`); continue; }
      c.files[f] = { abs, info: probe(abs) };
    }
    const first = c.files[tl.formats[0]];
    if (!first || Object.keys(c.files).length < tl.formats.length) continue;
    c.abs = first.abs;
    const info = first.info;
    c.info = info;
    const shortest = Math.min(...Object.values(c.files).map((x) => x.info.duration || Infinity));
    c.in = Number(c.in ?? 0);
    if (info.isImage) {
      if (c.duration == null && c.out == null) errors.push(`Clip ${c.id}: still images need "duration".`);
      c.dur = Number(c.duration ?? (c.out - c.in));
    } else {
      c.out = Number(c.out ?? info.duration);
      c.dur = c.out - c.in;
      if (c.out > shortest + 0.05) errors.push(`Clip ${c.id}: out (${c.out}s) is past the end of ${path.basename(c.abs)} (${round3(shortest)}s).`);
    }
    if (!(c.dur > 0)) errors.push(`Clip ${c.id}: duration must be > 0 (in ${c.in}, out ${c.out}).`);
    // Snap to whole frames so every format and the Premiere XML agree.
    c.frames = Math.max(1, Math.round(c.dur * FPS));
    c.dur = c.frames / FPS;
    c.startFrame = Math.round(t * FPS);
    c.start = c.startFrame / FPS;
    t = c.start + c.dur;
    if (c.motion) {
      if (!info.isImage) errors.push(`Clip ${c.id}: "motion" is for still images only.`);
      const m = typeof c.motion === 'string' ? { type: c.motion } : c.motion;
      if (!(m.from && m.to) && !MOTIONS.includes(m.type)) errors.push(`Clip ${c.id}: unknown motion "${m.type}". Use ${MOTIONS.join(', ')}, or give "from" and "to".`);
      if (m.ease && !['linear', 'in-out', 'out'].includes(m.ease)) errors.push(`Clip ${c.id}: motion ease must be linear, in-out or out.`);
      c.motion = m;
    }
    c.audio = !!c.audio && info.hasAudio;
    c.gainDb = Number(c.gainDb ?? 0);
  }
  tl.bodyDuration = t;
  tl.bodyFrames = Math.round(t * FPS);

  // Dialogue: on-camera audio cut independently of the picture, so B-roll can cover it.
  // Segments play back to back from program 0 unless a segment gives its own "start".
  tl.dialogue = tl.dialogue || [];
  let dt = 0;
  for (const [i, d] of tl.dialogue.entries()) {
    d.id = d.id || `d${i + 1}`;
    d.abs = res(d.src);
    if (!d.src || !fs.existsSync(d.abs)) { errors.push(`Dialogue ${d.id}: file not found: ${d.src}`); continue; }
    d.info = probe(d.abs);
    if (!d.info.hasAudio) { errors.push(`Dialogue ${d.id}: ${d.src} has no audio.`); continue; }
    d.in = Number(d.in ?? 0);
    d.out = Number(d.out ?? d.info.duration);
    if (d.out > d.info.duration + 0.05) errors.push(`Dialogue ${d.id}: out (${d.out}s) is past the end of ${d.src}.`);
    d.frames = Math.max(1, Math.round((d.out - d.in) * FPS));
    d.dur = d.frames / FPS;
    d.startFrame = Math.round((d.start != null ? Number(d.start) : dt) * FPS);
    d.start = d.startFrame / FPS;
    dt = d.start + d.dur;
    d.gainDb = Number(d.gainDb ?? 0);
  }
  if (dt > tl.bodyDuration + 0.05) errors.push(`Dialogue runs ${round3(dt)}s but the clips only ${round3(tl.bodyDuration)}s; it would play over the endcard.`);
  tl.dialogueDuration = dt;

  // Endcard
  if (tl.endcard === null || tl.endcard === false) {
    tl.endcardFiles = null;
    warnings.push('No endcard. Every Stately ad should end on the endcard unless the brief says otherwise.');
  } else if (tl.endcard === undefined || tl.endcard === 'default' || (typeof tl.endcard === 'string' && tl.endcard !== 'legacy' && !ENDCARD_KINDS.includes(tl.endcard))) {
    tl.endcardFiles = null;
    errors.push(`"endcard" must be "offer" or "no-offer"${tl.endcard ? ` (got "${tl.endcard}")` : ''}. Ask the editor which one this ad uses, then get it from Air (references/endcards.md).`);
  } else {
    const kind = ENDCARD_KINDS.includes(tl.endcard) ? tl.endcard : null;
    tl.endcardFiles = {};
    for (const f of tl.formats) {
      const p = kind ? path.join(dir, 'endcard', `${kind}-${f}.mp4`) : tl.endcard === 'legacy' ? LEGACY_ENDCARDS[f] : res(tl.endcard[f]);
      if (!p || !fs.existsSync(p)) {
        errors.push(`Endcard for ${f} not found: ${p}.${kind ? ' Download it from the Air board (references/endcards.md).' : ''}`);
        continue;
      }
      tl.endcardFiles[f] = p;
    }
    if (tl.endcard === 'legacy') warnings.push('This ad uses the old endcard, which is no longer in use. Use "offer" or "no-offer".');
  }
  const ecDurs = tl.endcardFiles ? Object.values(tl.endcardFiles).map((p) => probe(p).duration) : [0];
  tl.endcardFrames = Math.round(Math.max(...ecDurs) * FPS);
  tl.totalFrames = tl.bodyFrames + tl.endcardFrames;
  tl.totalDuration = tl.totalFrames / FPS;

  // Text
  tl.text = tl.text || [];
  for (const [i, x] of tl.text.entries()) {
    x.id = x.id || `t${i + 1}`;
    if (!STYLES[x.style]) { errors.push(`Text ${x.id}: unknown style "${x.style}".`); continue; }
    if (typeof x.text !== 'string' || !x.text.trim()) errors.push(`Text ${x.id}: "text" is empty.`);
    x.start = Number(x.start); x.end = Number(x.end);
    if (!(x.end > x.start)) errors.push(`Text ${x.id}: end must be after start.`);
  }

  // Overlays (pre-rendered ProRes 4444 / PNG graphics with alpha, full-frame per format)
  tl.overlays = tl.overlays || [];
  for (const [i, o] of tl.overlays.entries()) {
    o.id = o.id || `o${i + 1}`;
    o.files = {};
    for (const f of tl.formats) {
      const src = typeof o.src === 'string' ? o.src : o.src?.[f];
      const p = res(src);
      if (!p || !fs.existsSync(p)) { errors.push(`Overlay ${o.id}: file for ${f} not found: ${src}`); continue; }
      o.files[f] = p;
    }
    o.start = Number(o.start); o.end = Number(o.end);
    if (!(o.end > o.start)) errors.push(`Overlay ${o.id}: end must be after start.`);
  }

  // Music / voiceover
  for (const key of ['music', 'voiceover']) {
    const a = tl[key];
    if (!a) continue;
    a.abs = res(a.src);
    if (!a.src || !fs.existsSync(a.abs)) { errors.push(`${key}: file not found: ${a.src}`); continue; }
    a.info = probe(a.abs);
    a.in = Number(a.in ?? 0);
    a.start = Number(a.start ?? 0);
    a.gainDb = Number(a.gainDb ?? (key === 'music' ? -8 : 0));
  }
  if (tl.music) {
    tl.music.fadeIn = Number(tl.music.fadeIn ?? 0);
    tl.music.fadeOut = Number(tl.music.fadeOut ?? 1.5);
    tl.music.duck = tl.music.duck ?? true;
  } else {
    warnings.push('No music. Most Stately ads carry an Artlist track.');
  }

  return { tl, dir, errors, warnings, file: abs };
}

export function exportsDir(dir) {
  const d = path.join(dir, 'exports');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export const outName = (tl, fmt) => `${tl.ad}_${tl.version}_${fmt}`;

export function requireValid({ errors, warnings }) {
  for (const w of warnings) console.warn(`WARN  ${w}`);
  if (errors.length) die(`timeline.json has ${errors.length} problem(s):\n  - ${errors.join('\n  - ')}`);
}

// Cover-fit crop for one clip in one format. Returns scaled size and crop offset.
export function framingFor(clip, fmt) {
  const base = clip.framing || {};
  const f = { x: 0.5, y: 0.5, zoom: 1, ...base, ...(base[fmt.id] || {}) };
  const { width: sw, height: sh } = (clip.files?.[fmt.id] ?? clip).info;
  const s = Math.max(fmt.width / sw, fmt.height / sh) * Math.max(1, f.zoom);
  const w = Math.ceil((sw * s) / 2) * 2, h = Math.ceil((sh * s) / 2) * 2;
  const cx = Math.round((w - fmt.width) * Math.min(1, Math.max(0, f.x)));
  const cy = Math.round((h - fmt.height) * Math.min(1, Math.max(0, f.y)));
  return { w, h, cx, cy, scale: s, focus: f };
}

export const MOTIONS = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'pan-up', 'pan-down'];

// Start and end crop of a moving still, in one format. Each end is { w, h, left, top }: the scaled image size
// and the (fractional) crop offset, in output pixels. at(p) gives the crop at progress 0..1, ease included.
// Presets move by "amount" (default 0.12): zooms change scale by that much; pans travel that share of the frame.
export function motionFor(clip, fmt) {
  const m = clip.motion;
  if (!m) return null;
  const { focus } = framingFor(clip, fmt);
  const { width: sw, height: sh } = (clip.files?.[fmt.id] ?? clip).info;
  const cover = Math.max(fmt.width / sw, fmt.height / sh);
  const clamp = (n) => Math.min(1, Math.max(0, n));
  const point = (p) => ({ x: clamp(p.x ?? focus.x), y: clamp(p.y ?? focus.y), zoom: Math.max(1, p.zoom ?? Math.max(1, focus.zoom)) });
  const amount = Number(m.amount ?? 0.12);
  let from, to;
  if (m.from && m.to) { from = point(m.from); to = point(m.to); } else {
    const z = Math.max(1, focus.zoom);
    if (m.type.startsWith('zoom')) {
      [from, to] = [point({ zoom: z }), point({ zoom: z * (1 + amount) })];
      if (m.type === 'zoom-out') [from, to] = [to, from];
    } else {
      // The camera travels toward the named side, centred on the focus point. Extra zoom is added only if the
      // image has no room to travel on that axis.
      const horizontal = /left|right/.test(m.type), ax = horizontal ? 'x' : 'y';
      const size = horizontal ? fmt.width : fmt.height, full = (horizontal ? sw : sh) * cover;
      const zoom = Math.max(z, (size * (1 + amount)) / full);
      const span = (size * amount) / (full * zoom - size);
      const start = Math.min(1 - span, Math.max(0, focus[ax] - span / 2));
      [from, to] = [point({ zoom, [ax]: start }), point({ zoom, [ax]: start + span })];
      if (/left|up/.test(m.type)) [from, to] = [to, from];
    }
  }
  const ease = m.ease ?? 'linear';
  const curve = (p) => (ease === 'in-out' ? p * p * (3 - 2 * p) : ease === 'out' ? 1 - (1 - p) ** 2 : p);
  const at = (p) => {
    const e = curve(p), mix = (k) => from[k] + (to[k] - from[k]) * e;
    const scale = cover * mix('zoom'), w = sw * scale, h = sh * scale;
    return { scale, w, h, left: (w - fmt.width) * mix('x'), top: (h - fmt.height) * mix('y') };
  };
  // Scale and position both change in a straight line only if a linear move changes the zoom or the focus, not both.
  const linear = ease === 'linear' && (from.zoom === to.zoom || (from.x === to.x && from.y === to.y));
  return { from, to, ease, at, linear, cover, maxScale: cover * Math.max(from.zoom, to.zoom) };
}

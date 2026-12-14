#!/usr/bin/env node
// Renders a Stately ad from timeline.json into 9:16 and/or 4:5 MP4s.
//
// Usage: node render.mjs <timeline.json> [--format 9x16] [--draft]
//   --format  render only this format (repeatable)
//   --draft   fast low-quality encode for previews

import fs from 'node:fs';
import path from 'node:path';
import { FORMATS } from './lib/formats.mjs';
import { buildAss } from './lib/styles.mjs';
import {
  SKILL_DIR, FONTS_DIR, run, die, filterPath, loadTimeline, requireValid, exportsDir, outName, framingFor, motionFor, round3,
} from './lib/common.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^(9x16|4x5)$/.test(a));
if (!file) die('Usage: node render.mjs <timeline.json> [--format 9x16|4x5] [--draft]');
const draft = args.includes('--draft');
const onlyFormats = args.flatMap((a, i) => (a === '--format' ? [args[i + 1]] : []));

const loaded = loadTimeline(file);
requireValid(loaded);
const { tl, dir } = loaded;
const formats = onlyFormats.length ? tl.formats.filter((f) => onlyFormats.includes(f)) : tl.formats;
const out = exportsDir(dir);
const work = path.join(out, '.work');
fs.mkdirSync(work, { recursive: true });
const rel = (p) => path.relative(dir, p) || '.';

console.log(`Rendering ${tl.ad} ${tl.version} (${tl.mode}) · body ${round3(tl.bodyDuration)}s + endcard ${round3(tl.endcardFrames / tl.fps)}s = ${round3(tl.totalDuration)}s`);

const mixFile = buildAudio();
for (const f of formats) renderFormat(FORMATS[f], mixFile);
console.log(`\nDone. Next: node ${path.relative(process.cwd(), path.join(SKILL_DIR, 'scripts', 'qa.mjs'))} ${path.relative(process.cwd(), loaded.file)}`);

// ---------------------------------------------------------------- audio
function buildAudio() {
  const total = tl.totalDuration;
  const inputs = [];
  const chains = [];
  const dialog = [];
  const prep = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';

  for (const c of tl.clips) {
    if (!c.audio) continue;
    const k = countInputs(inputs);
    inputs.push('-ss', String(c.in), '-t', String(c.dur), '-i', c.abs);
    const fadeOut = Math.max(0, c.dur - 0.012);
    chains.push(`[${k}:a]${prep},volume=${c.gainDb}dB,afade=t=in:d=0.012,afade=t=out:st=${round3(fadeOut)}:d=0.012,adelay=${Math.round(c.start * 1000)}:all=1[d${k}]`);
    dialog.push(`[d${k}]`);
  }
  for (const d of tl.dialogue) {
    const k = countInputs(inputs);
    inputs.push('-ss', String(d.in), '-t', String(d.dur), '-i', d.abs);
    const fadeOut = Math.max(0, d.dur - 0.012);
    chains.push(`[${k}:a]${prep},volume=${d.gainDb}dB,afade=t=in:d=0.012,afade=t=out:st=${round3(fadeOut)}:d=0.012,adelay=${Math.round(d.start * 1000)}:all=1[d${k}]`);
    dialog.push(`[d${k}]`);
  }
  if (tl.voiceover) {
    const v = tl.voiceover;
    const k = countInputs(inputs);
    inputs.push('-ss', String(v.in), '-i', v.abs);
    chains.push(`[${k}:a]${prep},volume=${v.gainDb}dB,adelay=${Math.round(v.start * 1000)}:all=1[d${k}]`);
    dialog.push(`[d${k}]`);
  }
  chains.push(`aevalsrc=0:c=stereo:s=48000:d=${round3(total)}[base]`);
  chains.push(`[base]${dialog.join('')}amix=inputs=${dialog.length + 1}:normalize=0:duration=first[dialog]`);

  let final = '[dialog]';
  if (tl.music) {
    const m = tl.music;
    const k = countInputs(inputs);
    inputs.push('-ss', String(m.in), '-i', m.abs);
    const fades = [];
    if (m.fadeIn > 0) fades.push(`afade=t=in:st=0:d=${m.fadeIn}`);
    if (m.fadeOut > 0) fades.push(`afade=t=out:st=${round3(Math.max(0, total - m.fadeOut))}:d=${m.fadeOut}`);
    chains.push(`[${k}:a]${prep},volume=${m.gainDb}dB,apad,atrim=0:${round3(total)}${fades.length ? ',' + fades.join(',') : ''}[music]`);
    if (m.duck && dialog.length) {
      chains.push('[dialog]asplit=2[dmix][dsc]');
      chains.push('[music][dsc]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=350[mduck]');
      chains.push('[dmix][mduck]amix=inputs=2:normalize=0:duration=first[mix]');
    } else {
      chains.push('[dialog][music]amix=inputs=2:normalize=0:duration=first[mix]');
    }
    final = '[mix]';
  }

  const raw = path.join(work, 'mix_raw.wav');
  run('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', chains.join(';'), '-map', final, '-t', round3(total).toString(), '-c:a', 'pcm_f32le', raw]);

  // Two-pass loudness normalization to the target (default -14 LUFS, TP -1.5 for headroom).
  const target = tl.loudness;
  const measure = run('ffmpeg', ['-hide_banner', '-i', raw, '-af', `loudnorm=I=${target}:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-']).stderr;
  const json = measure.slice(measure.lastIndexOf('{'), measure.lastIndexOf('}') + 1);
  const m = JSON.parse(json);
  const norm = path.join(work, 'mix.wav');
  if (!isFinite(Number(m.input_i))) {
    console.warn('WARN  The mix is silent; skipping loudness normalization.');
    fs.copyFileSync(raw, norm);
  } else {
    const ln = `loudnorm=I=${target}:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
    // The limiter (−2 dBFS, oversampled) leaves room for AAC encoding overshoot so the
    // delivered file stays under −1 dBTP.
    const limiter = 'aresample=192000,alimiter=limit=0.79:attack=2:release=50:level=disabled,aresample=48000';
    run('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-af', `${ln},${limiter}`, '-c:a', 'pcm_s24le', norm]);
    console.log(`Audio: ${m.input_i} LUFS -> ${target} LUFS`);
  }
  return norm;
}

function countInputs(inputs) {
  return inputs.filter((a) => a === '-i').length;
}

// ---------------------------------------------------------------- video
// Zoom/pan on a still. The moving crop is read from a copy of the image at 2x the output density and then scaled
// down, so the move is smooth to a fraction of a pixel (FFmpeg's zoompan snaps to whole pixels and shakes).
function stillMotion(mo, info, frames, W, H) {
  const SS = 2, even = (n) => Math.ceil(n / 2) * 2;
  const bw = even(info.width * mo.cover * SS), bh = even(info.height * mo.cover * SS);
  const n = Math.max(1, frames - 1);
  const p = `min((in-1)/${n},1)`; // perspective counts input frames from 1
  const e = mo.ease === 'in-out' ? `(${p})*(${p})*(3-2*(${p}))` : mo.ease === 'out' ? `(1-(1-${p})*(1-${p}))` : p;
  const mix = (k) => `(${mo.from[k]}+${mo.to[k] - mo.from[k]}*(${e}))`;
  const cw = `${W * SS}/${mix('zoom')}`, ch = `${H * SS}/${mix('zoom')}`;
  const left = `(W-${cw})*${mix('x')}`, top = `(H-${ch})*${mix('y')}`;
  const right = `${left}+${cw}`, bottom = `${top}+${ch}`;
  const q = (s) => `'${s}'`;
  return `fps=${tl.fps},scale=${bw}:${bh}:flags=lanczos,format=yuv444p,`
    + `perspective=x0=${q(left)}:y0=${q(top)}:x1=${q(right)}:y1=${q(top)}:x2=${q(left)}:y2=${q(bottom)}:x3=${q(right)}:y3=${q(bottom)}:interpolation=cubic:sense=source:eval=frame,`
    + `scale=${W}:${H}:flags=lanczos`;
}

function renderFormat(fmt, mix) {
  const W = fmt.width, H = fmt.height, fps = tl.fps;
  const inputs = [];
  const chains = [];
  const segs = [];

  for (const c of tl.clips) {
    const k = countInputs(inputs);
    const { abs, info } = c.files[fmt.id];
    if (info.isImage) inputs.push('-loop', '1', '-framerate', String(fps), '-t', String(c.dur + 0.5), '-i', abs);
    else inputs.push('-ss', String(c.in), '-t', String(c.dur + 0.2), '-i', abs);
    const mo = motionFor(c, fmt);
    if (mo) {
      chains.push(`[${k}:v]${stillMotion(mo, info, c.frames, W, H)},setsar=1,format=yuv420p,trim=end_frame=${c.frames},setpts=PTS-STARTPTS[v${k}]`);
      segs.push(`[v${k}]`);
      continue;
    }
    const fr = framingFor(c, fmt);
    chains.push(`[${k}:v]fps=${fps},scale=${fr.w}:${fr.h}:flags=lanczos,crop=${W}:${H}:${fr.cx}:${fr.cy},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${c.frames},setpts=PTS-STARTPTS[v${k}]`);
    segs.push(`[v${k}]`);
  }
  if (tl.endcardFiles) {
    const k = countInputs(inputs);
    inputs.push('-i', tl.endcardFiles[fmt.id]);
    chains.push(`[${k}:v]fps=${fps},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${tl.endcardFrames},setpts=PTS-STARTPTS[vend]`);
    segs.push('[vend]');
  }
  chains.push(`${segs.join('')}concat=n=${segs.length}:v=1:a=0[vcat]`);

  let last = '[vcat]';
  if (tl.text.length) {
    const assFile = path.join(work, `${outName(tl, fmt.id)}.ass`);
    fs.writeFileSync(assFile, buildAss(tl.text, fmt), 'utf8');
    chains.push(`${last}ass=filename=${filterPath(rel(assFile))}:fontsdir=${filterPath(rel(FONTS_DIR))}[vtxt]`);
    last = '[vtxt]';
  }
  for (const o of tl.overlays) {
    const k = countInputs(inputs);
    const src = o.files[fmt.id];
    if (/\.(png|jpe?g|webp)$/i.test(src)) inputs.push('-loop', '1', '-framerate', String(fps), '-t', String(o.end - o.start), '-i', src);
    else inputs.push('-i', src);
    chains.push(`[${k}:v]fps=${fps},scale=${W}:${H},format=rgba,setpts=PTS-STARTPTS+${o.start}/TB[o${k}]`);
    chains.push(`${last}[o${k}]overlay=0:0:eof_action=pass:enable='between(t,${o.start},${o.end})'[ov${k}]`);
    last = `[ov${k}]`;
  }
  chains.push(`${last}format=yuv420p[vout]`);

  const a = countInputs(inputs);
  inputs.push('-i', mix);
  const target = path.join(exportsDir(dir), `${outName(tl, fmt.id)}.mp4`);
  const enc = draft
    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28']
    : ['-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high'];
  process.stdout.write(`Rendering ${fmt.id} ... `);
  run('ffmpeg', [
    '-y', '-v', 'error', ...inputs,
    '-filter_complex', chains.join(';'),
    '-map', '[vout]', '-map', `${a}:a`,
    ...enc, '-pix_fmt', 'yuv420p', '-r', String(fps),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2',
    '-t', round3(tl.totalDuration).toString(), '-movflags', '+faststart', target,
  ], { cwd: dir });
  console.log(path.relative(process.cwd(), target));
}

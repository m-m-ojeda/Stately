#!/usr/bin/env node
// Quality check for a Stately ad: timeline rules, text safe zones (pixel-exact), export specs,
// loudness, and review contact sheets with the safe-zone guide.
//
// Usage: node qa.mjs <timeline.json> [--no-sheets]
// Exit code 1 when any check FAILs.

import fs from 'node:fs';
import path from 'node:path';
import { FORMATS, isSafe } from './lib/formats.mjs';
import { buildAss, getStyle, textLines } from './lib/styles.mjs';
import { contactSheet } from './lib/sheet.mjs';
import {
  FONTS_DIR, run, runBuffer, probe, die, filterPath, loadTimeline, exportsDir, outName, framingFor, motionFor, round3,
} from './lib/common.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) die('Usage: node qa.mjs <timeline.json> [--no-sheets]');

const results = [];
const fail = (area, msg) => results.push({ level: 'FAIL', area, msg });
const warn = (area, msg) => results.push({ level: 'WARN', area, msg });
const pass = (area, msg) => results.push({ level: 'PASS', area, msg });

const loaded = loadTimeline(file);
const { tl, dir } = loaded;
loaded.errors.forEach((e) => fail('timeline', e));
loaded.warnings.forEach((w) => warn('timeline', w));
if (loaded.errors.length) report();

const work = path.join(exportsDir(dir), '.work');
fs.mkdirSync(work, { recursive: true });
const rel = (p) => path.relative(dir, p) || '.';

checkTimeline();
for (const f of tl.formats) checkTextSafeZones(FORMATS[f]);
for (const f of tl.formats) checkExport(FORMATS[f]);
report();

// ---------------------------------------------------------------- timeline rules
function checkTimeline() {
  const T = tl.totalDuration;
  if (T > 60) warn('length', `Total ${round3(T)} s is over 60 s. Make sure the brief asks for a long ad.`);
  else if (T < 6) warn('length', `Total ${round3(T)} s is under 6 s.`);
  else pass('length', `${round3(T)} s (body ${round3(tl.bodyDuration)} s + endcard ${round3(tl.endcardFrames / tl.fps)} s)`);

  for (const c of tl.clips) {
    if (c.dur < 0.3) warn('clips', `Clip ${c.id} is ${round3(c.dur)} s, which may read as a flash frame.`);
    for (const f of tl.formats) {
      const scale = motionFor(c, FORMATS[f])?.maxScale ?? framingFor(c, FORMATS[f]).scale;
      if (scale > 1.25) warn('clips', `Clip ${c.id} is upscaled ${scale.toFixed(2)}x in ${f} (source ${c.files[f].info.width}x${c.files[f].info.height}). It may look soft; prefer a higher-resolution source.`);
    }
  }

  if (!tl.text.length) { warn('text', 'No on-screen text. Stately ads open with a text hook.'); return; }
  const first = Math.min(...tl.text.map((x) => x.start));
  if (first > 0.1) warn('hook', `First text appears at ${first} s. The hook should be on screen from frame 1.`);
  else pass('hook', 'Text on screen from frame 1.');

  for (const x of tl.text) {
    const style = getStyle(x.style);
    if (style.mode !== tl.mode) fail('mode', `Text ${x.id} uses ${x.style} (${style.mode}) in a ${tl.mode} ad. Use only ${tl.mode === 'native' ? 'native-*' : 'brand-*'} styles.`);
    if (x.start < 0) fail('text', `Text ${x.id} starts before 0.`);
    if (x.end > tl.bodyDuration + 0.01 && tl.endcardFiles) fail('text', `Text ${x.id} runs into the endcard (ends ${x.end} s, endcard starts ${round3(tl.bodyDuration)} s).`);
    const lines = textLines(x, style);
    if (lines.length > style.maxLines) fail('text', `Text ${x.id} wraps to ${lines.length} lines; ${x.style} allows ${style.maxLines}. Shorten it or split it into two captions.`);
    const words = x.text.replace(/\*/g, '').split(/\s+/).filter(Boolean).length;
    const minDur = x.style === 'native-word' ? 0.25 * words : Math.max(0.5, 0.3 * words);
    if (x.end - x.start < minDur - 0.01) warn('reading', `Text ${x.id} is on screen ${round3(x.end - x.start)} s for ${words} words; give it at least ${round3(minDur)} s.`);
    const letters = x.text.replace(/[^A-Za-z]/g, '');
    if (!style.allowCaps && letters.length >= 4 && letters === letters.toUpperCase()) fail('brand', `Text ${x.id} is ALL CAPS. Branded type is sentence or title case (only brand-eyebrow is caps).`);
    if (x.text.includes('*') && !style.emphasis) warn('text', `Text ${x.id} has *emphasis*, but ${x.style} has no emphasis face; the asterisks are dropped.`);
  }
  // Overlapping text sharing an anchor
  for (let i = 0; i < tl.text.length; i++) {
    for (let j = i + 1; j < tl.text.length; j++) {
      const a = tl.text[i], b = tl.text[j];
      const pa = JSON.stringify(a.position ?? getStyle(a.style).position);
      const pb = JSON.stringify(b.position ?? getStyle(b.style).position);
      if (pa === pb && a.start < b.end - 0.01 && b.start < a.end - 0.01) warn('text', `Texts ${a.id} and ${b.id} overlap in time at the same position.`);
    }
  }
}

// ---------------------------------------------------------------- safe zones (pixel exact)
function checkTextSafeZones(fmt) {
  let bad = 0;
  for (const x of tl.text) {
    const item = { ...x, start: 0, end: 1 };
    const assFile = path.join(work, `qa_${fmt.id}_${x.id}.ass`);
    fs.writeFileSync(assFile, buildAss([item], fmt), 'utf8');
    let raw;
    try {
      raw = runBufferIn(['-v', 'error', '-f', 'lavfi', '-i', `color=c=black@0.0:s=${fmt.width}x${fmt.height}:d=1,format=rgba`,
        '-vf', `ass=filename=${filterPath(rel(assFile))}:alpha=1:fontsdir=${filterPath(rel(FONTS_DIR))}`,
        '-ss', '0.5', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
    } catch (e) { fail('safe-zone', `Could not render text ${x.id}: ${e.message}`); continue; }
    let outside = 0, total = 0, minx = 1e9, miny = 1e9, maxx = -1, maxy = -1;
    for (let i = 3, p = 0; i < raw.length; i += 4, p++) {
      if (raw[i] < 40) continue; // ignore faint shadow edges
      total++;
      const px = p % fmt.width, py = (p / fmt.width) | 0;
      if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py;
      if (!isSafe(fmt, px, py)) outside++;
    }
    if (!total) { warn('safe-zone', `Text ${x.id} rendered no pixels in ${fmt.id} (missing font?).`); continue; }
    if (outside) {
      bad++;
      fail('safe-zone', `${fmt.id}: text ${x.id} has ${outside} px outside the safe zone (text box x ${minx}-${maxx}, y ${miny}-${maxy}). Move it, shorten it or break the line.`);
    }
  }
  if (tl.text.length && !bad) pass('safe-zone', `${fmt.id}: all ${tl.text.length} text items inside the safe zone.`);
}

function runBufferIn(argv) {
  // cwd = project dir so relative filter paths resolve
  return runBuffer('ffmpeg', argv, { cwd: dir });
}

// ---------------------------------------------------------------- exports
function checkExport(fmt) {
  const f = path.join(dir, 'exports', `${outName(tl, fmt.id)}.mp4`);
  if (!fs.existsSync(f)) { fail('export', `${fmt.id}: ${path.relative(process.cwd(), f)} not found. Run render.mjs first.`); return; }
  const stale = fs.statSync(f).mtimeMs < fs.statSync(loaded.file).mtimeMs;
  if (stale) warn('export', `${fmt.id}: the export is older than timeline.json. Re-render before delivering.`);
  const i = probe(f);
  const specs = [];
  if (i.width !== fmt.width || i.height !== fmt.height) fail('export', `${fmt.id}: ${i.width}x${i.height}, expected ${fmt.width}x${fmt.height}.`); else specs.push(`${i.width}x${i.height}`);
  if (Math.abs(i.fps - 30) > 0.01) fail('export', `${fmt.id}: ${round3(i.fps)} fps, expected 30.`); else specs.push('30 fps');
  if (i.vcodec !== 'h264' || i.pixFmt !== 'yuv420p') fail('export', `${fmt.id}: ${i.vcodec}/${i.pixFmt}, expected h264/yuv420p.`); else specs.push('h264');
  if (!i.hasAudio || i.acodec !== 'aac' || i.sampleRate !== 48000) fail('export', `${fmt.id}: audio ${i.acodec ?? 'missing'} ${i.sampleRate} Hz, expected AAC 48 kHz.`); else specs.push('AAC 48k');
  if (Math.abs(i.duration - tl.totalDuration) > 0.15) warn('export', `${fmt.id}: duration ${round3(i.duration)} s vs timeline ${round3(tl.totalDuration)} s.`);
  pass('export', `${fmt.id}: ${specs.join(', ')}, ${round3(i.duration)} s`);

  // Loudness
  const r = run('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr;
  const summary = r.slice(r.lastIndexOf('Summary:'));
  const I = Number(summary.match(/I:\s+(-?[\d.]+|-inf)\s+LUFS/)?.[1]);
  const TP = Number(summary.match(/True peak:\s+Peak:\s+(-?[\d.]+|-inf)\s+dBFS/)?.[1]);
  if (!isFinite(I)) fail('loudness', `${fmt.id}: audio is silent.`);
  else if (Math.abs(I - tl.loudness) > 1) fail('loudness', `${fmt.id}: ${I} LUFS, target ${tl.loudness} ±1.`);
  else if (TP > -1) fail('loudness', `${fmt.id}: true peak ${TP} dBTP is above -1.`);
  else pass('loudness', `${fmt.id}: ${I} LUFS, true peak ${TP} dBTP`);

  if (!args.includes('--no-sheets')) {
    const times = [...tl.clips.map((c) => c.start + c.dur / 2), ...tl.text.map((x) => (x.start + x.end) / 2)];
    const uniq = [...new Set(times.map((t) => round3(t)))].sort((a, b) => a - b);
    const picked = uniq.length > 11 ? Array.from({ length: 11 }, (_, k) => uniq[Math.round((k * (uniq.length - 1)) / 10)]) : uniq;
    if (tl.endcardFiles) picked.push(round3(tl.bodyDuration + (tl.endcardFrames / tl.fps) * 0.8));
    const sheet = path.join(dir, 'exports', 'review', `${outName(tl, fmt.id)}_sheet.jpg`);
    contactSheet(f, sheet, { times: picked, cols: 6, safe: fmt.id });
    pass('review', `${fmt.id}: review sheet ${path.relative(process.cwd(), sheet)}. Look at it before delivering.`);
  }
}

// ---------------------------------------------------------------- report
function report() {
  const order = { FAIL: 0, WARN: 1, PASS: 2 };
  results.sort((a, b) => order[a.level] - order[b.level]);
  console.log(`\nQA  ${tl?.ad ?? ''} ${tl?.version ?? ''}  (${tl?.mode ?? '?'} mode)\n`);
  for (const r of results) console.log(`${r.level.padEnd(5)} [${r.area}] ${r.msg}`);
  const fails = results.filter((r) => r.level === 'FAIL').length;
  const warns = results.filter((r) => r.level === 'WARN').length;
  console.log(`\n${fails ? 'NOT READY' : 'READY'}: ${fails} fail, ${warns} warn\n`);
  process.exit(fails ? 1 : 0);
}


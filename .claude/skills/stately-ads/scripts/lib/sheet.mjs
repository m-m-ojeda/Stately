// Contact sheets: N frames of a video tiled into one JPG, optionally with the safe-zone guide on top.

import path from 'node:path';
import fs from 'node:fs';
import { run, probe, SAFE_ZONE_PNG, round3, FONTS_DIR, filterPath } from './common.mjs';

// times: explicit seconds, or evenly spaced `count` frames. safe: '9x16' | '4x5' | null
export function contactSheet(video, outFile, { count = 12, cols = 6, width = 270, times, safe = null, label = true } = {}) {
  const info = probe(video);
  const d = info.duration;
  const ts = times ?? Array.from({ length: count }, (_, i) => round3(((i + 0.5) * d) / count));
  const inputs = [];
  const chains = [];
  ts.forEach((t, i) => {
    inputs.push('-ss', String(Math.min(t, Math.max(0, d - 0.05))), '-i', video);
    chains.push(`[${i}:v]trim=end_frame=1,setpts=PTS-STARTPTS,format=rgba[f${i}]`);
  });
  let n = ts.length;
  if (safe) {
    inputs.push('-i', SAFE_ZONE_PNG[safe]);
    const s = n;
    chains.push(`[${s}:v]scale=${info.width}:${info.height},format=rgba,colorchannelmixer=aa=0.45,split=${n}${ts.map((_, i) => `[sz${i}]`).join('')}`);
    ts.forEach((_, i) => {
      chains.push(`[f${i}][sz${i}]overlay=0:0[g${i}]`);
    });
  }
  const src = (i) => (safe ? `[g${i}]` : `[f${i}]`);
  const fontOk = label;
  ts.forEach((t, i) => {
    const txt = fontOk ? `,drawtext=fontfile=${filterPath(path.join(FONTS_DIR, 'HKGrotesk-Bold.ttf'))}:text='${t.toFixed(2)}s':x=12:y=12:fontsize=${Math.round(width / 9)}:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6` : '';
    chains.push(`${src(i)}scale=${width}:-2${txt}[t${i}]`);
  });
  const rows = Math.ceil(n / cols);
  // pad to a full grid so xstack/tile has equal cells
  chains.push(`${ts.map((_, i) => `[t${i}]`).join('')}concat=n=${n}:v=1:a=0,tile=${cols}x${rows}:padding=4:color=white[out]`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  run('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', chains.join(';'), '-map', '[out]', '-frames:v', '1', '-q:v', '3', outFile]);
  return outFile;
}

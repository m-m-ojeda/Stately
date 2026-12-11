#!/usr/bin/env node
// Transcribes the speech in one or more clips, with timestamps, so lines from a script can be found
// and cut on exact words. Runs locally: FFmpeg's whisper filter (whisper.cpp). No audio leaves the PC.
//
// Usage: node transcribe.mjs <video> [<video> ...] [--out <dir>] [--len 0]
//   --out  folder for the .srt files (default: a "transcripts" folder next to the clip's folder)
//   --len  max characters per segment; smaller = finer timestamps (default 32, 0 = whole sentences)
//
// Needs the model at .claude/skills/stately-ads/tools/whisper/ggml-base.en.bin (not in git; ~148 MB).
// Get it once with:
//   curl -L -o .claude/skills/stately-ads/tools/whisper/ggml-base.en.bin \
//     https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin

import fs from 'node:fs';
import path from 'node:path';
import { SKILL_DIR, die, filterPath, run } from './lib/common.mjs';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const files = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!files.length) die('Usage: node transcribe.mjs <video> [<video> ...] [--out <dir>] [--len 32]');

const model = path.join(SKILL_DIR, 'tools', 'whisper', 'ggml-base.en.bin');
if (!fs.existsSync(model)) die(`Whisper model not found: ${model}\nSee the header of this script for the one-time download.`);
const maxLen = Number(opt('--len') ?? 32);

const toSec = (t) => { const [h, m, s] = t.replace(',', '.').split(':'); return +h * 3600 + +m * 60 + +s; };

for (const f of files) {
  const src = path.resolve(f);
  if (!fs.existsSync(src)) die(`Not found: ${src}`);
  const outDir = path.resolve(opt('--out') ?? path.join(path.dirname(src), '..', 'transcripts'));
  fs.mkdirSync(outDir, { recursive: true });
  const srt = path.join(outDir, path.basename(src).replace(/\.[^.]+$/, '') + '.srt');
  if (fs.existsSync(srt)) fs.rmSync(srt);

  const whisper = [
    `model=${filterPath(model)}`, 'language=en', 'queue=20', 'use_gpu=false',
    `destination=${filterPath(srt)}`, 'format=srt', `max_len=${maxLen}`,
  ].join(':');
  run('ffmpeg', ['-hide_banner', '-nostdin', '-i', src, '-vn', '-af', `aresample=16000,aformat=channel_layouts=mono,whisper=${whisper}`, '-f', 'null', '-']);

  // Print a compact "start–end  text" view for reading.
  const blocks = fs.readFileSync(srt, 'utf8').trim().split(/\r?\n\r?\n/);
  console.log(`\n== ${path.basename(src)}  →  ${path.relative(process.cwd(), srt)}`);
  for (const b of blocks) {
    const lines = b.split(/\r?\n/);
    const m = lines[1]?.match(/(\S+) --> (\S+)/);
    if (!m) continue;
    console.log(`${toSec(m[1]).toFixed(2).padStart(6)}–${toSec(m[2]).toFixed(2).padStart(6)}  ${lines.slice(2).join(' ').trim()}`);
  }
}

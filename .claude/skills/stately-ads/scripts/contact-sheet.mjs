#!/usr/bin/env node
// Makes a contact sheet (frames tiled in one JPG) so Claude or an editor can read a clip at a glance.
//
// Usage: node contact-sheet.mjs <video> [--count 12] [--cols 6] [--safe 9x16|4x5] [--out sheet.jpg]
//   --at 1.5,3,4.2   use these exact timestamps instead of evenly spaced frames

import path from 'node:path';
import { contactSheet } from './lib/sheet.mjs';
import { die, probe, round3 } from './lib/common.mjs';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const video = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!video) die('Usage: node contact-sheet.mjs <video> [--count 12] [--cols 6] [--safe 9x16|4x5] [--at 1,2.5] [--out file.jpg]');

const info = probe(path.resolve(video));
const out = opt('--out') ?? video.replace(/\.[^.]+$/, '') + '.sheet.jpg';
const times = opt('--at')?.split(',').map(Number);
contactSheet(path.resolve(video), path.resolve(out), {
  count: Number(opt('--count') ?? 12),
  cols: Number(opt('--cols') ?? 6),
  safe: opt('--safe') ?? null,
  times,
});
console.log(`${out}  (${info.width}x${info.height}, ${round3(info.fps)} fps, ${round3(info.duration)} s, audio: ${info.hasAudio ? 'yes' : 'no'})`);

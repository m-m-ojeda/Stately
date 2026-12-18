#!/usr/bin/env node
// Brings a finished ElevenLabs voiceover take into an ad project, measures it, and logs how it was made
// (ai/ai-log.json) and what it cost (usage/credits.csv).
//
// Usage:
//   node vo-fetch.mjs <project-dir> <audio-url | local-file> <name> --voice <voice-id> --voice-name "<name>"
//        --model <model-id> [--job <generation-id>] [--text "..." | --text-file f.txt] [--credits n]
//        [--balance n] [--note "..."] [--force]
//
// Example:
//   node .claude/skills/stately-ads/scripts/vo-fetch.mjs projects/J540_PorchCoffee "<full_res_url>" vo_easton_1 \
//     --voice CJwaa6QLx3f9LXu0uBeq --voice-name Easton --model eleven_v4 --job ObDx7D9j1MpcQso7E67W \
//     --text-file projects/J540_PorchCoffee/ai/prompts/vo.txt --credits 65
//
// Writes:
//   audio/<name>.<ext>     the take (audio/ is not in git, like footage)
//   ai/ai-log.json         a "voiceover" record: voice, model, text, length, loudness, credits, date, status
//   usage/credits.csv      one ledger row (platform elevenlabs), once per --job

import fs from 'node:fs';
import path from 'node:path';
import { run, probe, die, round3 } from './lib/common.mjs';
import { addUsage, readLedger } from './lib/usage.mjs';

const argv = process.argv.slice(2);
const pos = [], opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
  else pos.push(argv[i]);
}
const [projectArg, src, name] = pos;
if (!projectArg || !src || !name) die('Usage: node vo-fetch.mjs <project-dir> <audio-url | local-file> <name> --voice <id> --voice-name "<name>" --model <model> [--job <id>] [--text "..." | --text-file f] [--credits n] [--balance n] [--note "..."] [--force]');
if (!/^[A-Za-z0-9_-]+$/.test(name)) die('<name> may use letters, digits, _ and - only, e.g. vo_easton_1.');
for (const k of ['voice', 'voice-name', 'model']) if (typeof opt[k] !== 'string') die(`--${k} is required, so the team can regenerate the take.`);
const isUrl = /^https:\/\//.test(src);
if (!isUrl && !fs.existsSync(src)) die(`${src} is neither an https URL nor an existing file.`);
const project = path.resolve(projectArg);
if (!fs.existsSync(path.join(project, 'brief.md'))) die(`${projectArg} is not an ad project (no brief.md). Create it with new-project.mjs.`);
const text = opt['text-file'] ? fs.readFileSync(path.resolve(opt['text-file']), 'utf8').trim() : typeof opt.text === 'string' ? opt.text : null;
if (!text) console.warn('WARN  No --text or --text-file: the log will not say what was read.');

const dir = path.join(project, 'audio');
fs.mkdirSync(dir, { recursive: true });
const ext = ((isUrl ? new URL(src).pathname : src).match(/\.(mp3|wav|m4a|aac|flac|ogg)$/i)?.[1] ?? 'mp3').toLowerCase();
const file = path.join(dir, `${name}.${ext}`);
if (fs.existsSync(file) && !opt.force) die(`${path.relative(process.cwd(), file)} already exists. Pick a new name (keep every take), or pass --force to replace it.`);
if (isUrl) {
  const res = await fetch(src);
  if (!res.ok) die(`Download failed: HTTP ${res.status}. ElevenLabs links expire; get a fresh one with creative_get_generations.`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
} else fs.copyFileSync(src, file);

// Measure: length, loudness, true peak, silence at the head and tail.
const info = probe(file);
if (!info.hasAudio) die(`${file} has no audio stream.`);
const err = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true,silencedetect=n=-45dB:d=0.15', '-f', 'null', '-']).stderr;
const lufs = Number(err.match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:\s+-?[\d.]+ LUFS)/)?.[1]);
const peak = Number(err.match(/Peak:\s+(-?[\d.]+) dBFS(?![\s\S]*Peak:)/)?.[1]);
const starts = [...err.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
const ends = [...err.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
const head = starts[0] !== undefined && starts[0] <= 0.01 ? (ends[0] ?? 0) : 0;
const lastStart = starts.at(-1);
const tail = lastStart !== undefined && (ends.length < starts.length) ? info.duration - lastStart : 0;
const speechStart = round3(head), speechEnd = round3(info.duration - tail);

const warn = [];
if (head > 0.6) warn.push(`${round3(head)} s of silence before the first word: set "in" to about ${round3(Math.max(0, head - 0.1))} in the timeline.`);
if (tail > 1.0) warn.push(`${round3(tail)} s of silence after the last word.`);
if (peak > -1) warn.push(`True peak ${peak} dBFS: the final mix limits it, but listen for clipping.`);
if (info.duration < 1) warn.push(`Only ${round3(info.duration)} s long.`);

// Log
fs.mkdirSync(path.join(project, 'ai'), { recursive: true });
const logFile = path.join(project, 'ai', 'ai-log.json');
const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : [];
const record = {
  file: path.relative(project, file).replace(/\\/g, '/'),
  kind: 'voiceover',
  platform: 'elevenlabs',
  ...(typeof opt.job === 'string' ? { job: opt.job } : {}),
  model: opt.model, voice: opt.voice, voiceName: opt['voice-name'],
  ...(opt.credits !== undefined ? { credits: Number(opt.credits) } : {}),
  text,
  duration: round3(info.duration), speechStart, speechEnd,
  loudness: Number.isFinite(lufs) ? lufs : null, truePeak: Number.isFinite(peak) ? peak : null,
  ...(typeof opt.note === 'string' ? { note: opt.note } : {}),
  date: new Date().toISOString().slice(0, 10),
  status: 'review',
};
fs.writeFileSync(logFile, JSON.stringify([...log.filter((r) => r.file !== record.file), record], null, 2) + '\n');

let ledgerMsg = '';
if (record.credits === undefined) warn.push('No --credits: the spend is not in usage/credits.csv. Log it with usage.mjs add.');
else if (record.job && readLedger().some((r) => r.platform === 'elevenlabs' && r.job === record.job)) ledgerMsg = 'Credits: this job is already in usage/credits.csv.';
else {
  addUsage({
    platform: 'elevenlabs', amount: record.credits, project: path.basename(project), item: name, model: opt.model,
    job: record.job, balance_after: typeof opt.balance === 'string' ? opt.balance : '',
    note: `Voice ${opt['voice-name']} (${opt.voice})${typeof opt.note === 'string' ? `. ${opt.note}` : ''}`,
  });
  ledgerMsg = `Credits: ${record.credits} logged in usage/credits.csv.`;
}

const rel = (p) => path.relative(process.cwd(), p);
console.log(`${rel(file)}  (${round3(info.duration)} s, speech ${speechStart}–${speechEnd} s, ${record.loudness} LUFS, peak ${record.truePeak} dBFS)`);
for (const w of warn) console.log(`WARN  ${w}`);
if (ledgerMsg) console.log(ledgerMsg);
console.log(`Timeline: "voiceover": { "src": "${record.file}", "in": ${round3(Math.max(0, head - 0.1))}, "start": 0.2, "gainDb": 0 }`);
console.log('Listen to it, then set "status" to "approved" or "rejected" in ai/ai-log.json.');

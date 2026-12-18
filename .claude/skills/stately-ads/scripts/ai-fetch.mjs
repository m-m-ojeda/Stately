#!/usr/bin/env node
// Brings a finished AI generation into an ad project (a Higgsfield result URL, or a file someone made on the
// Higgsfield website and downloaded), logs how it was made, and writes a review sheet to look at before
// the shot is used.
//
// Usage:
//   node ai-fetch.mjs <project-dir> <result-url | local-file> <name> --model <model-id> [--job <job-id>]
//        [--prompt "..." | --prompt-file f.txt] [--from <job-id>] [--refs id1,id2] [--credits n] [--via web] [--note "..."]
//
//   --via web   made by a person on higgsfield.ai (e.g. with the plan's unlimited generations), not through
//               the connector. --job is then optional (give it if known) and credits default to 0.
//   --credits n  what the job cost; it is also added to the repo's credit ledger (usage/credits.csv, see
//               usage.mjs), once per job. --balance n records the account balance after it.
//   A local file is copied in, never moved.
//
// Example:
//   node .claude/skills/stately-ads/scripts/ai-fetch.mjs projects/J540_PorchCoffee \
//     https://...cloudfront.net/....mp4 porch_sip --job 31725d71-... --model seedance_2_5 \
//     --prompt-file projects/J540_PorchCoffee/ai/prompts/porch_sip.txt --from 0cf8dc8d-...
//
// Writes:
//   footage/ai/<name>.<ext>          the file (png/jpg/webp for keyframes, mp4 for shots)
//   ai/ai-log.json                   one record per file: job, model, prompt, refs, parent, credits, date
//                                     (in git, unlike footage/, so the team can trace and regenerate every shot)
//   footage/ai/review/<name>.jpg     keyframes: the image with the 9x16 and 4x5 safe zones;
//                                     shots: 8 frames with the 9x16 safe zone, plus the same frames cropped to 4x5

import fs from 'node:fs';
import path from 'node:path';
import { run, probe, die, round3, SAFE_ZONE_PNG } from './lib/common.mjs';
import { contactSheet } from './lib/sheet.mjs';
import { addUsage, readLedger } from './lib/usage.mjs';

const argv = process.argv.slice(2);
const pos = [], opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
  else pos.push(argv[i]);
}
const [projectArg, src, name] = pos;
const web = opt.via === 'web';
if (opt.via && !web) die('--via takes one value: web.');
if (!projectArg || !src || !name) die('Usage: node ai-fetch.mjs <project-dir> <result-url | local-file> <name> --model <model> [--job <id>] [--prompt "..." | --prompt-file f] [--from <job>] [--refs a,b] [--credits n] [--via web] [--note "..."]');
const isUrl = /^https?:\/\//.test(src);
if (isUrl && !/^https:\/\//.test(src)) die('The result URL must start with https:// (use the result_url Higgsfield returns for the finished job).');
if (!isUrl && !fs.existsSync(src)) die(`${src} is neither an https URL nor an existing file.`);
if (!/^[A-Za-z0-9_-]+$/.test(name)) die('<name> may use letters, digits, _ and - only, e.g. porch_sip or kf_porch_b.');
if (!opt.model) die('--model is required, so the team can trace and regenerate the shot.');
if (!opt.job && !web) die('--job is required for connector generations (pass --via web for a file made on higgsfield.ai).');
// Higgsfield names downloads hf_<date>_<time>_<job-id>.<ext>: take the job id from there when not given.
if (!opt.job) opt.job = path.basename(src.split('?')[0]).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
if (!opt.job) console.warn('WARN  No --job: it is in the Higgsfield file name (hf_<date>_<time>_<job-id>.mp4); add it to the log if you can.');
const project = path.resolve(projectArg);
if (!fs.existsSync(path.join(project, 'brief.md'))) die(`${projectArg} is not an ad project (no brief.md). Create it with new-project.mjs.`);
const prompt = opt['prompt-file'] ? fs.readFileSync(path.resolve(opt['prompt-file']), 'utf8').trim() : typeof opt.prompt === 'string' ? opt.prompt : null;
if (!prompt) console.warn('WARN  No --prompt or --prompt-file: the log will not say how to regenerate this.');

const dir = path.join(project, 'footage', 'ai');
fs.mkdirSync(path.join(dir, 'review'), { recursive: true });
const ext = ((isUrl ? new URL(src).pathname : src).match(/\.(png|jpe?g|webp|mp4|mov)$/i)?.[1] ?? 'mp4').toLowerCase();
const file = path.join(dir, `${name}.${ext}`);
if (fs.existsSync(file) && !opt.force) die(`${path.relative(process.cwd(), file)} already exists. Pick a new name (keep every take), or pass --force to replace it.`);

if (isUrl) {
  const res = await fetch(src);
  if (!res.ok) die(`Download failed: HTTP ${res.status}. Result URLs expire; get a fresh one from the job.`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
} else fs.copyFileSync(src, file);

const info = probe(file);
const still = info.isImage;
const warn = [];
const ratio = info.width / info.height;
if (Math.abs(ratio - 9 / 16) > 0.02) warn.push(`Aspect is ${info.width}x${info.height}, not 9:16. Generate 9:16 so both formats can be cropped from it.`);
if (info.width < 1080) warn.push(`Only ${info.width} px wide; 1080 is the delivery width. Generate at 1080p (video) or 2k (stills), or upscale.`);
if (!still && info.hasAudio) warn.push('The shot has its own audio. Keep "audio": false in the timeline unless the brief wants it.');
if (!still && info.duration < 2) warn.push(`Only ${round3(info.duration)} s long.`);

// Review sheet
const rel = (p) => path.relative(process.cwd(), p);
const sheet = path.join(dir, 'review', `${name}.jpg`);
if (still) {
  // 9x16 with its safe zone, next to the 4x5 centre crop with its safe zone.
  const h45 = Math.round((info.width * 1350) / 1080);
  run('ffmpeg', ['-y', '-v', 'error', '-i', file, '-i', SAFE_ZONE_PNG['9x16'], '-i', SAFE_ZONE_PNG['4x5'], '-filter_complex',
    `[0:v]scale=1080:1920,format=rgba,split[a][b];[1:v]scale=1080:1920,format=rgba,colorchannelmixer=aa=0.45[s1];[2:v]scale=1080:1350,format=rgba,colorchannelmixer=aa=0.45[s2];` +
    `[a][s1]overlay[l];[b]crop=1080:1350:0:(ih-1350)/2[c];[c][s2]overlay[r];[r]pad=1080:1920:0:(oh-ih)/2:white[rp];[l][rp]hstack=2,scale=1080:-2`,
    '-frames:v', '1', '-q:v', '3', sheet]);
} else {
  const n = 8, times = Array.from({ length: n }, (_, i) => round3(((i + 0.5) * info.duration) / n));
  contactSheet(file, sheet, { times, cols: 8, width: 240, safe: '9x16' });
  const tmp = path.join(dir, 'review', `${name}_45.mp4`);
  run('ffmpeg', ['-y', '-v', 'error', '-i', file, '-vf', 'scale=1080:1920,crop=1080:1350:0:285', '-an', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', tmp]);
  const sheet45 = path.join(dir, 'review', `${name}_4x5.jpg`);
  contactSheet(tmp, sheet45, { times, cols: 8, width: 240, safe: '4x5' });
  fs.rmSync(tmp);
}

// Log
fs.mkdirSync(path.join(project, 'ai'), { recursive: true });
const logFile = path.join(project, 'ai', 'ai-log.json');
const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : [];
const record = {
  file: path.relative(project, file).replace(/\\/g, '/'),
  kind: still ? 'keyframe' : 'shot',
  ...(opt.job ? { job: opt.job } : {}), model: opt.model,
  via: web ? 'web' : 'connector',
  ...(opt.from ? { from: opt.from } : {}),
  ...(opt.refs ? { refs: String(opt.refs).split(',').map((s) => s.trim()) } : {}),
  ...(opt.credits ? { credits: Number(opt.credits) } : web ? { credits: 0 } : {}),
  prompt, size: `${info.width}x${info.height}`,
  ...(still ? {} : { duration: round3(info.duration), fps: round3(info.fps) }),
  ...(opt.note ? { note: opt.note } : {}),
  date: new Date().toISOString().slice(0, 10),
  status: 'review',
};
fs.writeFileSync(logFile, JSON.stringify([...log.filter((r) => r.file !== record.file), record], null, 2) + '\n');

// Credit ledger (usage/credits.csv): one row per job, so a --force re-download is not counted twice.
let ledgerMsg = '';
if (record.credits === undefined) warn.push('No --credits: the spend is not in usage/credits.csv. Log it with usage.mjs add.');
else if (opt.job && readLedger().some((r) => r.platform === 'higgsfield' && r.job === opt.job)) ledgerMsg = 'Credits: this job is already in usage/credits.csv.';
else {
  addUsage({
    platform: 'higgsfield', amount: record.credits, project: path.basename(project), item: name,
    model: opt.model, job: opt.job, via: record.via, balance_after: typeof opt.balance === 'string' ? opt.balance : '',
    ...(opt.note ? { note: opt.note } : {}),
  });
  ledgerMsg = `Credits: ${record.credits} logged in usage/credits.csv.`;
}

console.log(`${rel(file)}  (${info.width}x${info.height}${still ? '' : `, ${round3(info.duration)} s, ${round3(info.fps)} fps`})`);
for (const w of warn) console.log(`WARN  ${w}`);
console.log(`Review: ${rel(sheet)}${still ? '' : `  and  ${rel(sheet.replace(/\.jpg$/, '_4x5.jpg'))}`}`);
if (ledgerMsg) console.log(ledgerMsg);
console.log('Check it against the AI checklist in references/ai-shots.md, then set "status" to "approved" or "rejected" in ai/ai-log.json.');

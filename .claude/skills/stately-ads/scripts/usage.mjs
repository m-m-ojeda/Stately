#!/usr/bin/env node
// Logs credits spent on AI platforms (Higgsfield, ElevenLabs, ...) to usage/credits.csv and rebuilds
// usage/SUMMARY.md. ai-fetch.mjs logs Higgsfield files on its own; use this for everything else
// (voiceovers, music, upscales, takes that were rejected before download).
//
// Usage:
//   node usage.mjs add --platform <higgsfield|elevenlabs> --amount <n> --project <AdCode_Name>
//        --item <what it was> [--model <id>] [--job <id>] [--balance <after>] [--via web] [--note "..."] [--date YYYY-MM-DD]
//   node usage.mjs summary         rebuild usage/SUMMARY.md and print it
//
// Example:
//   node .claude/skills/stately-ads/scripts/usage.mjs add --platform elevenlabs --amount 1200 \
//     --project J540_PorchCoffee --item "VO take 2" --model eleven_v3 --balance 98800

import fs from 'node:fs';
import path from 'node:path';
import { die } from './lib/common.mjs';
import { addUsage, writeSummary, SUMMARY, LEDGER, REPO } from './lib/usage.mjs';

const [cmd, ...argv] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) die(`Unexpected argument "${argv[i]}".`);
  opt[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
}

if (cmd === 'add') {
  for (const k of ['platform', 'amount', 'project', 'item']) if (opt[k] === undefined || opt[k] === true) die(`--${k} is required.`);
  if (!fs.existsSync(path.join(REPO, 'projects', String(opt.project)))) console.warn(`WARN  projects/${opt.project} does not exist; logging it anyway.`);
  try {
    const row = addUsage({
      platform: opt.platform, amount: opt.amount, project: opt.project, item: opt.item,
      model: opt.model, job: opt.job, balance_after: opt.balance, note: opt.note,
      ...(opt.via ? { via: opt.via } : {}), ...(opt.date ? { date: opt.date } : {}),
    });
    console.log(`Logged ${row.amount} ${row.unit} on ${row.platform} for ${row.project}: ${row.item}`);
    console.log(`${path.relative(process.cwd(), LEDGER)}  /  ${path.relative(process.cwd(), SUMMARY)}`);
  } catch (e) { die(e.message); }
} else if (cmd === 'summary') {
  writeSummary();
  console.log(fs.readFileSync(SUMMARY, 'utf8'));
} else {
  die('Usage: node usage.mjs add --platform <p> --amount <n> --project <ad> --item "..." [--model] [--job] [--balance] [--via web] [--note] [--date]\n       node usage.mjs summary');
}

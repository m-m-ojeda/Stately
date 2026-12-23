#!/usr/bin/env node
// Creates a new ad project folder from the templates.
//
// Usage: node new-project.mjs <AdCode_Name> [--static] [--root projects]
//   --static  a static ad built in Figma (brief + static.json) instead of a video
// Example: node .claude/skills/stately-ads/scripts/new-project.mjs J510_DadFitsRemix

import fs from 'node:fs';
import path from 'node:path';
import { SKILL_DIR, die } from './lib/common.mjs';

const args = process.argv.slice(2);
const rootArg = args.indexOf('--root') >= 0 ? args[args.indexOf('--root') + 1] : null;
const name = args.find((a) => !a.startsWith('--') && a !== rootArg);
const isStatic = args.includes('--static');
const rootIdx = args.indexOf('--root');
if (!name || !/^[A-Za-z0-9_-]+$/.test(name)) die('Usage: node new-project.mjs <AdCode_Name>   (letters, digits, _ and - only, e.g. J510_DadFitsRemix)');

// Default root: <repo>/projects, where <repo> is two levels above .claude/skills/stately-ads
const repo = path.resolve(SKILL_DIR, '..', '..', '..');
const root = rootIdx >= 0 ? path.resolve(args[rootIdx + 1]) : path.join(repo, 'projects');
const dir = path.join(root, name);
if (fs.existsSync(dir)) die(`${dir} already exists.`);

const subs = isStatic ? ['footage', 'exports'] : ['footage', 'music', 'audio', 'graphics', 'endcard', 'exports'];
for (const sub of subs) fs.mkdirSync(path.join(dir, sub), { recursive: true });
const fill = (f) => fs.readFileSync(path.join(SKILL_DIR, 'templates', f), 'utf8').replaceAll('{{AD}}', name);
if (isStatic) {
  fs.writeFileSync(path.join(dir, 'brief.md'), fill('brief-static.md'));
  fs.writeFileSync(path.join(dir, 'static.json'), fill('static.example.json'));
  console.log(`Created ${path.relative(process.cwd(), dir)}/  (static ad, Figma)
  brief.md        fill in mode, persona, copy, Air board, layout
  static.json     example layout; replace with the real one (references/static-ads.md)
  footage/        photos downloaded from Air
  exports/        PNG exports from Figma`);
  process.exit(0);
}
fs.writeFileSync(path.join(dir, 'brief.md'), fill('brief.md'));
fs.writeFileSync(path.join(dir, 'timeline.json'), fill('timeline.example.json'));

console.log(`Created ${path.relative(process.cwd(), dir)}/
  brief.md        fill in mode, persona, script, Air board, music
  timeline.json   example edit; replace with the real one
  footage/        clips downloaded from Air
  music/          Artlist track
  audio/          voiceover, if any
  graphics/       HyperFrames overlays (ProRes 4444 / PNG with alpha)
  endcard/        endcard from Air, offer or no-offer (references/endcards.md)
  exports/        renders, review sheets, Premiere XML`);

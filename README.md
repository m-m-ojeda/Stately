# Stately Claude Video Editor

A shared Claude Code workspace for editing **Stately** video ads (9:16 and 4:5, for Meta and TikTok) in the brand's own storytelling, look and typography, with a one-command export to Premiere Pro.

The brand knowledge and tools live in the **`stately-ads` skill** (`.claude/skills/stately-ads/`). Claude loads it automatically when you open this folder and ask for anything about a Stately ad.

## Setup (once per editor)

1. **Claude Code** (desktop app or CLI), signed in.
2. **Node.js 18+**: <https://nodejs.org> (check with `node --version`).
3. **FFmpeg** with FFprobe on PATH. On Windows: `winget install Gyan.FFmpeg`. On macOS: `brew install ffmpeg`. Check with `ffmpeg -version`.
4. **Air connector** enabled in Claude (that's where the footage lives).
5. Clone this repo and open the folder in Claude Code.
6. Install the brand fonts on your machine for Premiere: `.claude/skills/stately-ads/assets/fonts/` (HK Grotesk, IvyOra Display). The renderer uses them from that folder directly.

No `npm install` needed: the scripts have no dependencies.

## Making an ad

Tell Claude what you need, e.g.:

> New Native ad J512_DadFitsWeekend for The Casualist. Footage is in the Air board "Dad Fits – October shoot", music attached in projects/J512_DadFitsWeekend/music. Script: …

Claude will:
1. create `projects/<ad>/` with a `brief.md` and `timeline.json`;
2. pick shots from the Air board (it confirms before downloading);
3. build the edit, render 9:16 and 4:5, and run QA (safe zones, specs, loudness);
4. show you the review sheets and deliver `exports/<ad>_<ver>_9x16.mp4` and `_4x5.mp4`;
5. export the Premiere XML on request (`exports/premiere/`).

To give feedback, just say what to change ("hook too long", "swap shot 3 for the one on the stairs"). Claude edits `timeline.json`, bumps the version when asked, re-renders and re-runs QA.

## Folder layout

```
.claude/skills/stately-ads/     The skill (shared, versioned)
  SKILL.md                      Workflow and non-negotiables
  references/                   Brand rules, modes, personas, storytelling, specs
  assets/                       Fonts, logos, endcards, safe zones, persona looks, examples
  scripts/                      render, qa, export-premiere, contact-sheet, new-project
  templates/                    brief.md, timeline.example.json
BrandAssets/                    Original brand material (manual, personas Excel, etc.)
projects/<ad>/                  One folder per ad (footage, music and exports are not committed)
```

## Updating the skill

The skill improves when its rules do. When Claude gets something wrong that is a brand rule (not a one-off taste call), fix it in the matching `references/*.md` file (or ask Claude to), commit, and everyone gets it on their next `git pull`.

Keep these in sync when changing text styles: `scripts/lib/styles.mjs` ↔ `references/typography-and-captions.md`.

## Notes

- Large media is not committed: project footage, music and exports, plus the reference ad videos in `BrandAssets/Reference Ads/*.mp4` (~260 MB). Share those through Air or a shared drive. The skill keeps lightweight contact sheets of every reference ad.
- **Font licensing:** HK Grotesk is OFL (free to share). IvyOra Display is a commercial font licensed for the whole Stately editing team. Don't share this repo outside the team.
- The Premiere XML export has been tested on import in Premiere Pro.

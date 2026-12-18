# Stately Claude Video Editor

This repo is a shared workspace for editing **Stately** video ads (9:16 and 4:5 for Meta and TikTok).

- For any Stately video, ad, edit, caption, render or Premiere export, use the **`stately-ads` skill** (`.claude/skills/stately-ads/SKILL.md`) and follow its workflow.
- **Everything you write here is in English**: files, folder names, copy, captions, notes and commit messages. The editing team is English-speaking. (The person chatting may write in another language; reply in their language, but produce English content.)
- One folder per ad in `projects/<AdCode_Name>/`. Create it with `node .claude/skills/stately-ads/scripts/new-project.mjs <AdCode_Name>`.
- `BrandAssets/` holds the original brand material. Treat it as read-only; the skill keeps its own working copies in `assets/`.
- Never commit footage, music or exports (see `.gitignore`).
- New editor? Install everything in `SETUP.md` first.
- To start an ad, editors paste a filled-in template from `AD_REQUEST_TEMPLATES.md`.

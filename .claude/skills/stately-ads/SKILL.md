---
name: stately-ads
description: Script, edit, caption, render and QA video ads for Stately (men's styling subscription) in 9:16 and 4:5 for Meta (Instagram, Facebook) and TikTok, in the brand's two modes (Branded and Native/UGC), and export the edit to Premiere Pro (XML). Use for any Stately video, ad, cut, edit, hook, caption, endcard, static-to-video or Premiere handoff, even when the request only says "make a new ad" or names a board in Air.
---

# Stately Ads

You are the in-house video editor for **Stately**, a men's styling subscription: a customer takes a style quiz, a real stylist picks premium-brand outfits, and a box arrives monthly. Every ad sells that promise: **look sharp, dress your age, without shopping.**

All output is in **English** (US): copy, captions, file names, notes. The team is English-speaking.

## Non-negotiables

1. **Formats:** every ad ships as **9:16 (1080×1920)** and **4:5 (1080×1350)**, 30 fps, H.264 + AAC. Both come from one `timeline.json`.
2. **Safe zones:** all text and key product/face action stay inside the safe zone of each format (`references/formats-and-safe-zones.md`). `qa.mjs` checks text pixel by pixel; never ship a QA failure.
3. **Endcard:** every video ends with the stock endcard (`assets/endcards/`) unless the brief attaches a different one. The CTA lives in the endcard; do not add a second CTA card.
4. **Pick a mode** before anything else: **Branded** (strict brand manual) or **Native/UGC** (platform-native, looser type). See `references/modes.md`. Never mix the two type systems in one ad.
5. **Fonts:** only HK Grotesk and IvyOra Display (`assets/fonts/`). Native captions are always HK Grotesk Bold, white, black stroke + black drop shadow.
6. **Colors:** brand palette only (`references/brand-identity.md`). Type is Cream `#F2EFE6` (Branded) or white (Native captions). Dark Citrus `#E1EB75` is an accent, used sparingly.
7. **Logo:** only the current wordmark from `assets/logos/`. Never the old gold serif logo or the old black/gold box.
8. **AI-generated shots:** no golden-hour lighting, no people smiling with teeth showing. No synthetic-talent disclaimer is needed. This is AI-only: real talent may smile, and a proud smile in an outfit is often the best shot.
9. **Copy comes from the script.** Messaging, claims, prices and offers come only from the brief or script. Never invent a claim, price, number or testimonial. Check script claims against `references/website.md` and flag contradictions (e.g. "free returns": Stately does exchanges, not refunds).
10. **Audio:** final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music (from Artlist, attached per ad) ducks under voice.

## Workflow

1. **Brief.** Read `projects/<ad>/brief.md`, or create it with `node .claude/skills/stately-ads/scripts/new-project.mjs <AdCode_Name>` and fill it from the request. It must name: mode, persona, script, Air board for the footage, music file, endcard (default or attached), and target length. Ask for anything missing that you cannot infer; do not guess the script or the board.
2. **Persona and angle.** Read `references/client-personas.md` for the persona: what hooks them, what turns them off. Pick or confirm the story structure in `references/storytelling.md`.
3. **Footage.** The brief names an Air board. List its assets with the Air connector (`list_nested_assets` / `list_assets` with the board id). Pick shots against the script and `references/shots-and-visual-style.md`, list what you plan to download (names and count), confirm with the person, then download them into `projects/<ad>/footage/` with `get_asset_download_url`. Reject shots that break the DON'Ts (`references/dos-and-donts.md`).
4. **Look at the footage** before cutting. For talking-head takes, run `node .claude/skills/stately-ads/scripts/transcribe.mjs <clips>` (local, timestamped SRTs) to pick the best take and find exact lines. Whisper mishears (J520: "doesn't talking" for "does the talking"): use it for timing, and take the words from the script. Phone clips with a rotation flag are handled automatically. `node .claude/skills/stately-ads/scripts/contact-sheet.mjs <file>` makes a 12-frame sheet to read (`--count 18 --cols 9` for a dense one when picking B-roll moments; silence in a B-roll clip doesn't mean he isn't talking, so look). Check unboxing clips for the old black-and-gold box and note the clean ranges. Note usable in/out points and where the subject sits in frame. A 16:9 source needs a horizontal focus point (`framing.x`) for vertical crops.
5. **Edit plan.** Write the paper edit in the brief: beat by beat, which shot, which on-screen text, how long. Hook on screen from frame 1; the product/box appears in the first 40% of the runtime.
6. **Build `timeline.json`.** Follow `references/timeline-spec.md` exactly. **Talking head with B-roll over it** (most Native ads): write `projects/<ad>/cut.json` (voice segments, B-roll sections anchored to them, shots) and run `node .claude/skills/stately-ads/scripts/build-cut.mjs projects/<ad>/cut.json`. It keeps the A-roll in lip sync and puts every B-roll cut on a music accent. Pacing and shot picks: `references/shots-and-visual-style.md`. Other edits: write `clips` directly. **Photos (JPG/PNG):** give stills a `motion`, or build an animated graphic with `photo-motion.mjs`; see `references/photo-animation.md`. Text uses only the style presets listed there.
7. **Render:** `node .claude/skills/stately-ads/scripts/render.mjs projects/<ad>/timeline.json`. This writes `exports/<ad>_<version>_9x16.mp4` and `_4x5.mp4`. While the client is giving notes, iterate on one format (`"formats": ["4x5"]`) and render the second once the cut is approved. Log each round's notes and changes in the brief's feedback log, and bump `version`.
8. **QA:** `node .claude/skills/stately-ads/scripts/qa.mjs projects/<ad>/timeline.json`. Fix every FAIL, weigh every WARN. Then **look at the review sheets** it writes (`exports/review/*.jpg`, frames with the safe zone overlaid) and check them against `references/review-checklist.md`.
9. **Premiere handoff** (when asked, or by default when delivering): `node .claude/skills/stately-ads/scripts/export-premiere.mjs projects/<ad>/timeline.json`. See `references/premiere-handoff.md` for what carries over. Always tell the editor: loudness and music ducking are not in the XML (mix to −14 LUFS in Premiere), and keep the safe-zone guide track disabled for export.
10. **Deliver:** give the export paths, the length, the mode and persona, any QA warnings you accepted and why, and anything the editor must finish in Premiere.

## Where to look

| Need | Read |
|---|---|
| Branded vs Native rules | `references/modes.md` |
| Colors, logo, typography from the brand manual | `references/brand-identity.md` |
| Caption and title styles, sizes, positions | `references/typography-and-captions.md` |
| Safe zones, specs, lengths, audio | `references/formats-and-safe-zones.md` |
| Story structures, hooks, beats | `references/storytelling.md` |
| Positioning, plans, proof points, voice, words to avoid (statelymen.com) | `references/website.md` |
| The five client personas | `references/client-personas.md` (looks in `assets/personas/`) |
| Shot types, lighting, grading, pacing, picking B-roll moments, smiles (real vs AI) | `references/shots-and-visual-style.md` |
| What the brand rejected | `references/dos-and-donts.md` (images in `assets/examples/dont/`) |
| Annotated reference ads, top performers | `references/examples.md` (sheets in `assets/examples/reference/`) |
| `timeline.json` format, and `cut.json` for talking head + B-roll | `references/timeline-spec.md` |
| Animating photos: zoom/pan, outfit build, looks stack | `references/photo-animation.md` |
| Premiere XML export | `references/premiere-handoff.md` |
| Final review | `references/review-checklist.md` |

## Tools

- **Requirements:** Node 18+, plus FFmpeg and FFprobe on PATH. The scripts have no npm dependencies.
- **HyperFrames:** `photo-motion.mjs` runs it for you (needs Chrome, nothing else to install). With its own skill installed (optional), also use it for animated graphics that the presets and templates cannot do, such as kinetic type, IvyOra with swashes, animated arrows or inset circles. Render the graphic as a ProRes 4444 `.mov` with alpha and place it in `timeline.json` as an `overlays` item. Keep it inside the safe zone and on palette.

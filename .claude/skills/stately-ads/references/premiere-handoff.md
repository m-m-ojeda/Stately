# Premiere Pro Handoff

`export-premiere.mjs` turns `timeline.json` into one Final Cut Pro 7 XML per format. Premiere Pro 2026 and 2027 import it with **File > Import**.

```bash
node .claude/skills/stately-ads/scripts/export-premiere.mjs projects/<ad>/timeline.json
```

Output in `projects/<ad>/exports/premiere/`:
- `<ad>_<ver>_9x16.xml`, `<ad>_<ver>_4x5.xml`: one sequence each (1080×1920 / 1080×1350, 30 fps).
- `graphics/<ad>_<ver>_<fmt>_<textId>.mov`: every on-screen text as ProRes 4444 with alpha.
- `<ad>_<ver>_<fmt>_captions.srt`: all on-screen text with timings, for Premiere captions if the editor prefers live text.

## Sequence layout

| Track | Content |
|---|---|
| V1 | Clips in order (original files, trimmed, scaled and positioned like the render) + endcard |
| V2 | HyperFrames/graphic overlays (full-frame photo animations are clips, on V1) |
| V3 | Text graphics (one clip per text item) |
| V4 | Safe-zone guide, **disabled**. Enable it to check framing and keep it disabled for export |
| A1 | Clip audio (where `audio: true`) and the `dialogue` segments, with gain |
| A2 | Voiceover |
| A3 | Music, with gain |
| Markers | One sequence marker per text item, with its copy, so the editor can read the script on the timeline |

## What carries over

| Carries over | Does not carry over (finish in Premiere) |
|---|---|
| Cuts, order, in/out points | Music ducking (sidechain). Add keyframes or use Essential Sound > Ducking |
| Scale and position of each clip (cover crop), and photo zooms/pans as keyframes | Music fade in/out. Add an audio transition |
| Clip, VO and music gain | Loudness normalization. Use Loudness Radar or Match Loudness to −14 LUFS |
| Text timing and look, as graphics | Editable text. The `.mov` graphics are flattened; retype in Essential Graphics or import the SRT if copy must change |
| Endcard | IvyOra swashes (also not in the render) |

## Notes for editors

- **Before exporting from Premiere:** set the mix to −14 LUFS (the render's loudness and ducking are not in the XML; the music comes in at its flat `gainDb`), and keep the safe-zone guide (V4) disabled.
- **Dialogue:** the voice is on A1 in pieces, independent of the picture, so B-roll can be moved or swapped without touching the audio. Where his face is on screen, the picture is the same take at the same source time (lip sync); keep them together if you retime.

- **Media paths** are absolute. If media shows offline (another machine or a different drive letter), use **Link Media** and point to the project folder; Premiere relinks the rest.
- **Framing check:** centered crops (focus 0.5) are exact. For clips with an off-center `framing`, toggle V4 and compare against the rendered MP4. If the position differs, adjust Position in Effect Controls.
- After changes in Premiere, the Premiere project is the source of truth for that version. Don't re-export from `timeline.json` over it without saying so.
- Export settings for delivery: H.264, match source, 1080×1920 or 1080×1350, 30 fps, VBR 2-pass ~16–20 Mbps, AAC 320 kbps 48 kHz.

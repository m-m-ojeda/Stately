# `timeline.json` Spec

One file per ad at `projects/<ad>/timeline.json`. It is the single source of truth: `render.mjs`, `qa.mjs` and `export-premiere.mjs` all read it. Paths are relative to the timeline's folder. Times are in seconds and snap to whole frames at 30 fps.

```json
{
  "ad": "J510_DadFitsRemix",
  "version": "V01",
  "mode": "native",
  "persona": "the-casualist",
  "formats": ["9x16", "4x5"],
  "clips": [ ... ],
  "text": [ ... ],
  "overlays": [ ... ],
  "music": { ... },
  "voiceover": { ... },
  "endcard": "default",
  "loudness": -14
}
```

## Top level

| Field | Required | Notes |
|---|---|---|
| `ad` | yes | `<AdCode>_<Name>`, letters/digits/`_`/`-`. Used in file names |
| `version` | no | Default `V01`. Bump it for every round of changes sent to the client |
| `mode` | yes | `"native"` or `"branded"`. Text styles must match (`native-*` / `brand-*`) |
| `persona` | no | `the-executive`, `the-dating-dude`, `the-effort-minimizer`, `the-perfect-fit-finder`, `the-casualist` (for the record) |
| `formats` | no | Default both |
| `endcard` | no | `"default"` (stock endcard), `{"9x16": "path", "4x5": "path"}` for an attached one, or `null` for none (QA warns) |
| `loudness` | no | Target LUFS, default −14 |

## `clips` (main track, played in order)

```json
{ "id": "c2", "src": "footage/after_coffee.mp4", "in": 0.4, "out": 2.0, "audio": false, "gainDb": 0,
  "framing": { "x": 0.5, "y": 0.4, "zoom": 1, "4x5": { "y": 0.3 } } }
```

| Field | Notes |
|---|---|
| `src` | Video or still image (jpg/png) |
| `in`, `out` | Source times in seconds. For stills, give `duration` instead |
| `audio` | `true` keeps the clip's own sound (speech, ambience). Default `false` |
| `gainDb` | Clip audio gain |
| `framing` | Cover-crop focus point. `x`, `y` from 0 (left/top) to 1 (right/bottom), default 0.5. `zoom` ≥ 1 punches in. Per-format overrides go under `"9x16"` / `"4x5"` |

Clips play back to back; the program time of each clip is the sum of the ones before. To place a shot at an exact time, adjust the earlier clips' durations. There are no transitions: hard cuts only (see `shots-and-visual-style.md`).

## `text`

```json
{ "id": "hook", "style": "native-caption", "text": "Dad 'fits don't have to suck.", "start": 0, "end": 5.1 }
{ "id": "head", "style": "brand-headline", "text": "For Your 9-5pm", "sub": "And Your 5-9pm", "start": 0, "end": 3 }
{ "id": "cap", "style": "brand-caption", "text": "I turned 55 this year.\nSo I started dressing *like it*.", "start": 3, "end": 6.5 }
```

| Field | Notes |
|---|---|
| `style` | A preset from `typography-and-captions.md` |
| `text` | `\n` forces a line break. `*word*` = IvyOra italic emphasis (branded caption styles only) |
| `sub` | Second line for `brand-headline` |
| `start`, `end` | Program time. Must end before the endcard starts |
| `position` | Anchor name (`top`, `upper`, `upper-left`, `center`, `center-left`, `lower`, `lower-right`, `bottom`) or `{"9x16": [x, y], "4x5": [x, y]}` |
| `align`, `valign` | With a custom position: `left`/`center`/`right`, `top`/`middle`/`bottom` |

## `overlays` (graphics with alpha, full frame)

```json
{ "id": "arrow", "src": { "9x16": "graphics/arrow_9x16.mov", "4x5": "graphics/arrow_4x5.mov" }, "start": 2.0, "end": 4.0 }
```
Full-frame ProRes 4444 `.mov` or PNG with transparency, one per format (or one `src` string for both). Made in HyperFrames for anything the text presets can't do.

## `music` / `voiceover`

```json
"music": { "src": "music/track.wav", "in": 12.0, "gainDb": -8, "fadeIn": 0, "fadeOut": 1.5, "duck": true },
"voiceover": { "src": "audio/vo.wav", "in": 0, "start": 0.2, "gainDb": 0 }
```
- `in`: where to start in the music file (start on a downbeat or a section change).
- Music runs under the whole ad and fades out over the endcard (`fadeOut` seconds before the end).
- `duck: true` lowers the music under clip audio and the voiceover.
- The final mix is normalized to `loudness` (−14 LUFS) with a true peak of −1.5 dBTP.

## Commands

```bash
node .claude/skills/stately-ads/scripts/render.mjs projects/<ad>/timeline.json [--format 9x16] [--draft]
node .claude/skills/stately-ads/scripts/qa.mjs projects/<ad>/timeline.json
node .claude/skills/stately-ads/scripts/export-premiere.mjs projects/<ad>/timeline.json
node .claude/skills/stately-ads/scripts/contact-sheet.mjs <video> [--safe 9x16] [--at 1,2.5,4]
```
Use `--draft` while iterating. Render the final without it.

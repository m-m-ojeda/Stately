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
  "dialogue": [ ... ],
  "text": [ ... ],
  "overlays": [ ... ],
  "music": { ... },
  "voiceover": { ... },
  "endcard": "offer",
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
| `formats` | no | Default both. Set `["4x5"]` (or `["9x16"]`) to iterate on one format until the client approves the cut, then remove it to render both |
| `endcard` | yes | `"offer"` or `"no-offer"`, as the brief says. Read from `projects/<ad>/endcard/<offer\|no-offer>-<format>.mp4`, downloaded from Air (`endcards.md`). Also `{"9x16": "path", "4x5": "path"}` for one the editor attaches, or `null` for none (QA warns). `"default"` is no longer valid; `"legacy"` is the old endcard, only if the editor asks for it |
| `loudness` | no | Target LUFS, default −14 |

## `clips` (main track, played in order)

```json
{ "id": "c2", "src": "footage/after_coffee.mp4", "in": 0.4, "out": 2.0, "audio": false, "gainDb": 0,
  "framing": { "x": 0.5, "y": 0.4, "zoom": 1, "4x5": { "y": 0.3 } } }
```

| Field | Notes |
|---|---|
| `src` | Video or still image (jpg/png). One file, or one per format: `{ "9x16": "…", "4x5": "…" }` |
| `in`, `out` | Source times in seconds. For stills, give `duration` instead |
| `audio` | `true` keeps the clip's own sound (speech, ambience). Default `false` |
| `gainDb` | Clip audio gain |
| `motion` | Stills only: zoom or pan, e.g. `"zoom-in"`. See `photo-animation.md` |
| `framing` | Cover-crop focus point. `x`, `y` from 0 (left/top) to 1 (right/bottom), default 0.5. `zoom` ≥ 1 punches in. Per-format overrides go under `"9x16"` / `"4x5"` |

Clips play back to back; the program time of each clip is the sum of the ones before. To place a shot at an exact time, adjust the earlier clips' durations. There are no transitions: hard cuts only (see `shots-and-visual-style.md`).

## `dialogue` (on-camera audio with B-roll over it)

Use this when someone talks to camera and B-roll covers parts of what they say. The talking-head audio is cut here, separate from the picture, and the picture clips all get `"audio": false`.

```json
"dialogue": [
  { "id": "d1", "src": "footage/Hook2.mp4", "in": 28.85, "out": 32.33 },
  { "id": "d2", "src": "footage/Body3.mp4", "in": 13.80, "out": 15.98, "gainDb": 0 }
]
```

- Segments play back to back from program 0. A segment can set its own `start` (program time) instead.
- **Lip sync:** while a talking-head clip is on screen, its `in` must match the dialogue's source time at that moment. Source time = `d.in + (program time − d.start)`.
- B-roll cuts are free. Put them on music accents (`scripts/beats.mjs`) rather than on word boundaries.
- The dialogue must end before the endcard.
- In the Premiere XML, the dialogue segments go on A1 at their program times.

## `cut.json` (talking head + B-roll, built by `build-cut.mjs`)

For the usual Native narrative (a creator to camera, B-roll over parts of it), don't write `clips` by hand. Write `projects/<ad>/cut.json` and run:

```bash
node .claude/skills/stately-ads/scripts/build-cut.mjs projects/<ad>/cut.json [--dry]
```

It writes `timeline.json`: dialogue back to back; A-roll in lip sync wherever no B-roll covers it; each B-roll section split evenly into its shots, with every cut moved to the nearest music accent (±0.25 s inside a section, ±0.2 s at its edges). With `"music": { "in": "auto" }` it first picks the music in-point that lines the accents up with the cuts. `--dry` prints the cut list without writing. `projects/J520_DadFitsTest/cut.json` is a full example.

```json
{
  "ad": "J520_DadFitsTest", "version": "V02", "mode": "native", "persona": "the-executive",
  "formats": ["4x5"],
  "music": { "src": "music/Track.mp3", "in": "auto", "gainDb": -14, "fadeOut": 2.0, "duck": true },
  "aroll": { "framing": { "4x5": { "y": 0.08 } } },
  "dialogue": [
    { "id": "d1", "src": "footage/Hook2.mp4", "in": 28.85, "out": 32.33, "line": "People decide what you're worth…" },
    { "id": "d5", "src": "footage/Body3.mp4", "in": 21.20, "out": 23.32, "line": "Check out this company called Stately." }
  ],
  "broll": [
    { "label": "Stately on his phone", "from": "d5", "to": "d5.end", "shots": [
      { "src": "footage/OverTheShoulder.mov", "in": 0.6, "framing": { "4x5": { "y": 0.5 } }, "note": "statelymen.com" }
    ] }
  ]
}
```

| Field | Notes |
|---|---|
| `dialogue[]` | As in `dialogue` above, plus an optional `line` (the words, for the reader) and per-segment `framing` for its A-roll |
| `aroll.framing` | Default framing for the talking-head picture |
| `broll[].from`, `to` | A program time in seconds, or a dialogue anchor: `"d5"` (start of d5), `"d5.end"`, `"d5+0.8"`, `"d9.end-0.3"`. Anchors survive changes to earlier segments |
| `broll[].shots[]` | `src`, `in` (the source moment to show; not for photos), optional `framing`, `note` and, for photos, `motion`. Each shot's length comes from the split; its `out` is computed |
| `music.in` | Seconds, or `"auto"`. Once the client approves a cut, write the chosen number in so later rounds keep the same music |
| `snap` | Optional: `{ "window": 0.25, "edgeWindow": 0.2, "minStrength": 0.3 }` |
| `text`, `overlays`, `voiceover`, `endcard`, `loudness` | Copied to the timeline as is |

Shots shorter than 0.4 s are refused: use fewer shots or a longer section. Change `cut.json` and rebuild; don't edit the generated `timeline.json` by hand, or the next build overwrites it.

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
node .claude/skills/stately-ads/scripts/contact-sheet.mjs <video> [--safe 9x16] [--at 1,2.5,4] [--count 18 --cols 9]
node .claude/skills/stately-ads/scripts/build-cut.mjs projects/<ad>/cut.json [--dry]
node .claude/skills/stately-ads/scripts/beats.mjs music/<track>
node .claude/skills/stately-ads/scripts/transcribe.mjs footage/<take>.mp4 ...
```
Use `--draft` while iterating. Render the final without it.

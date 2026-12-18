# Animating Photos (JPG/PNG)

Two ways to move a photo. Pick the simplest one that does the job.

| You want | Use | Editable in Premiere |
|---|---|---|
| One photo filling the frame with a slow zoom or pan | `motion` on the clip in `timeline.json` | Yes, as Scale and Position keyframes |
| Several photos animated on a brand background: an outfit that builds piece by piece, a stack of looks, or a product carousel | `photo-motion.mjs` (HyperFrames) | No, it arrives as a finished video. Move or trim it there; change the content in its JSON and render again |

Making the person in a photo move (walk, turn) is AI video and not part of this skill.

## 1. Zoom or pan on one photo

```json
{ "id": "c4", "src": "footage/blazer.jpg", "duration": 1.5, "motion": "zoom-in", "framing": { "y": 0.3 } }
```

- Presets: `zoom-in`, `zoom-out`, `pan-left`, `pan-right`, `pan-up`, `pan-down`. The name is the way the camera travels.
- Strength: `"motion": { "type": "zoom-in", "amount": 0.2 }`. The default `0.12` is calm; use 0.2–0.25 for shots under 1 s.
- Exact move: `"motion": { "from": { "x": 0.5, "y": 0.2, "zoom": 1.4 }, "to": { "x": 0.5, "y": 0.6, "zoom": 1.1 }, "ease": "in-out" }`. `x`, `y` and `zoom` mean the same as in `framing`.
- `ease`: `linear` (default, best for short shots), `in-out`, `out`.
- Zooms close in on the `framing` focus point, so set it on the face or the garment.
- In `cut.json`, a B-roll shot can be a photo: `{ "src": "footage/blazer.jpg", "motion": "zoom-in" }`. It needs no `in`.
- Never leave a photo static for more than about 0.5 s: next to video it reads as a freeze.

## 2. Animated graphics from several photos

Write `projects/<ad>/graphics/<id>.json` and run:

```bash
node .claude/skills/stately-ads/scripts/photo-motion.mjs projects/<ad>/graphics/<id>.json [--format 4x5] [--draft]
```

```json
{
  "template": "outfit-build",
  "mode": "branded",
  "background": "clay",
  "duration": 4,
  "title": "Copy from the *script*",
  "items": ["footage/blazer.jpg", "footage/sweater.jpg", { "src": "footage/shoes.png", "at": 1.5 }],
  "sync": { "src": "music/Track.mp3", "in": 54.76, "start": 12.5 }
}
```

It renders `graphics/<id>_9x16.mp4` and `_4x5.mp4` (about 15 s each) and prints the line to paste into `timeline.json`. A clip's `src` can be one file per format.

| Field | Notes |
|---|---|
| `template` | `outfit-build`: 1–8 pieces arrive one by one into a flat lay, laid out automatically. `looks`: 1–12 full photos land on each other like cards. `carousel`: see below |
| `mode` | The ad's mode. Sets the title style: HK Grotesk with IvyOra for `*emphasis*` (branded), or white HK Grotesk Bold with black stroke (native) |
| `background` | `clay` (default), `cream`, `sand`, `olive`, `dark-blue`, `medium-green`, `charcoal`, or `none` for a transparent `.mov` to use in `overlays` over footage |
| `duration` | Seconds. Leave at least 1 s after the last piece lands |
| `formats` | Default both |
| `title` | Optional, up to 2 lines, from the script. On screen from frame 1, inside the safe zone |
| `items` | File paths relative to the ad folder, in order of appearance. As an object: `src`, `at` (second it lands), `focus` (`{x, y}` crop point in `looks`; default keeps the top, where the face is), `cutout` (below) |
| `sync` | Optional. Moves each landing to the nearest music hit. `in` is the ad's `music.in`; `start` is the program time where the graphic begins |

### Carousel

Product shots slide sideways on the beat under a fixed logo, above a fixed offer, and by default end back on the first photo so the ad loops (or hold the last photo, see `ending`). Example: `projects/BoxCarouselTest/graphics/carousel.json`.

```json
{
  "template": "carousel",
  "mode": "branded",
  "background": "clay",
  "items": ["footage/regal1.jpg", "footage/sharp1.jpg"],
  "beatsPer": 2,
  "sync": { "src": "music/Track.mp3", "in": 1.765, "start": 0 },
  "logo": "charcoal",
  "offer": { "label": "Holiday Sale", "text": ["Get a bonus outfit", "in your first 2 boxes"], "code": "Code: 2BOXBONUS" }
}
```

- The script sets the duration. Each photo holds for `beatsPer` beats (default 2); without `sync`, for `hold` seconds (default 1.3). Set `in` on a downbeat from `beats.mjs`, and use the same value for `music.in` in the timeline.
- Photos: 2–12 product shots with the same proportions and framing, centered on a light, plain backdrop with margin around the product. Square works best. The backdrop is blended into the brand color, so the slides show no seams; the floor shadow stays.
- `background` must be light: `clay`, `cream` or `sand`.
- `logo`: a wordmark color from `assets/logos/`, or `false` (default `charcoal`, or `dark-citrus` over a photo background).
- `direction`: `right` (default), `left`, or `alternate` (back and forth: each slide comes in from the other side).
- `ending`: `loop` (default) slides back to the first photo; `hold` ends on the last photo, held for `endBeats` beats (default twice `beatsPer`). Use `hold` when the last box should be seen longer, and set the music `fadeOut` in `timeline.json` to cover most of that hold (e.g. 2.4 s over a 4-beat hold).
- `backgroundImage`: a photo behind everything, e.g. a blurred winter street, instead of a brand color. The product shots are then cut out: the garments with HyperFrames' background removal (an AI model, downloaded on first use), the box and its floor shadow by color. Offer text turns Clay with a soft shadow. Keep the photo calm and dark enough for the text, and check the cutouts in the review sheet.
- `snow`: `true` (or `{ "count": 140 }`) adds gently falling snow over everything. It loops seamlessly.
- `offer`: `label`, `text` and `code` are each optional. Use the exact offer in the brief and confirm it is live. Sentence case, no bold, one Dark Citrus label: a plain label, not a sticker or badge.
- Alternate box colors so neighboring slides differ.

### Which photos work

- **PNG with transparency:** best. Pieces float on the background with a soft shadow.
- **JPG on plain white:** detected automatically and blended into a light background (`clay`, `cream`, `sand`). White or very pale garments lose their edges this way: ask for a PNG.
- **Any other JPG:** shown as a photo card. Crop out clutter first.
- The script prints how it read each photo (`[alpha]`, `[white]`, `[photo]`). If it guessed wrong, set `"cutout": "alpha" | "white" | "photo"`.
- The skill does not remove backgrounds. For cutouts from busy photos, use Photoshop (Remove Background) and save a PNG.
- Photos about 1500 px or more on the long side. Phone rotation (EXIF) is handled.

### Rules

- Same brand rules as any shot: no old box or logo, no invented copy, one mode per ad.
- `qa.mjs` can't read text baked into a graphic. Check the title in the review sheet.
- First piece or look is in place from frame 1, so the graphic can open an ad.

### Requirements

Node, FFmpeg, and Google Chrome or Edge. HyperFrames runs through `npx` at a pinned version, so nobody installs it by hand; the first run downloads it and needs internet. Its usage reporting is turned off. The generated project stays in `graphics/.work/<id>_<format>/` for a custom change.

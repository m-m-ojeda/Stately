# Static ads in Figma

Static ads are built as editable layers in Figma through the Figma connector: one frame per format, with named layers, live text, brand colors and the photos uploaded from the project. `static.json` is the source of truth, like `timeline.json` for video. The brand rules of the skill still apply (palette, logo, modes, copy only from the brief, persona). This file adds the rules that apply **only to statics**, and they win where they differ.

## Formats

| Format | Size | Safe zone (text, CTA, code) |
|---|---|---|
| `4x5` | 1080 × 1350 | x 102–979, y 252–1099 (the team's guide, `formats-and-safe-zones.md`) |
| `9x16` | 1080 × 1920 | x 63–1014, y 267–1535 |

The background photo, panels and border run full bleed. The logo is placed inside the safe zone too. Each frame has a hidden "Safe zone (guide, hidden)" layer to check against.

## Static rules

1. **When there is a CTA, the logo must appear.** `figma-static.mjs` fails a spec that has a `cta` and no `logo`.
2. **All caps only in HK Grotesk** (Hanken Grotesk in Figma), set in **Light, +7% letter spacing**.
3. **Never all caps in IvyOra** (Newsreader in Figma).
4. **No bold weights.** Text is Light or Regular. This includes CTAs, codes and headlines.
5. **Italic only as IvyOra Light Italic** (Newsreader Light Italic in Figma), **or PP Playground**, and only in limited uses such as packaging. PP Playground is not available in Figma; do not use it in Figma statics.
6. **Caps only for short labels:** eyebrows, CTAs, tags, codes.
7. **About 5 words max** in caps. Anything longer is set in sentence case.

The script enforces 1, 2, 3, 4, 6 and 7, plus brand colors and approved logo colors. Rule 5 is enforced by the roles: italic only comes from `*emphasis*` (Newsreader Light Italic) or the `note` role.

### Fonts in Figma

The Figma connector works on Figma's servers and sees only Figma's fonts, not those installed on our computers. In statics built in Figma, the brand fonts are **officially replaced**:

| Brand font (video, After Effects, Premiere) | In Figma statics |
|---|---|
| HK Grotesk | **Hanken Grotesk** (the same family, as published on Google Fonts) |
| IvyOra Display (incl. Light Italic emphasis) | **Newsreader** (emphasis: Newsreader Light Italic) |

This replacement applies only to statics built in Figma. Videos, After Effects text and Premiere handoffs keep HK Grotesk and IvyOra Display.

## The references

The approved statics are in `BrandAssets/Reference Statics/` (77 files, 4x5 and 9x16, several versions each). Contact sheets, one per campaign, are in `assets/examples/static/<code>.jpg`.

**Use them for layout, photo choice and copy tone, not for type.** Several were made before the static rules and break them: bold caps headlines (J192 "WE'RE SORRY", J165/J313 "THE GOAL AT 40"), bold CTA pills, caps in IvyOra (J183 V1 "SELF IMPROVEMENT"), and the old Semibold "Skip the mall". Rebuild those looks with the rules above.

"Flatlay" in a brief or in this table means Stately clothes seen from directly above, for example folded on a bed or on a solid color (`shots-and-visual-style.md`, "Flatlay").

| Code | Campaign | Layout | Worth copying |
|---|---|---|---|
| J183 | Self Improvement | Full-bleed photo, dark overlay, centered stack, logo at the bottom | Eyebrow → serif italic headline → CTA pill |
| J192 | We're Sorry | Flat lay on a solid color, centered stack, logo on top | Joke structure: headline, sub, small italic note |
| J222 | Time Value | Photo top + Clay panel bottom, or full photo; price as the headline | "For $X you could: A or B" |
| J223 | Grab The Fit | Split: flat lay on one side, model on the other; serif title on top | Occasion titles ("Keynote-Ready") |
| J416 | Polished, not Overdressed | Split panel + photo; box with three looks | Serif italic headline, CTA in Dark Citrus |
| J454 | BFCM Skip The Mall | Olive panel + photo collage | Offer stack: event, offer, CTA |
| J456 | CM Flat Lay | Flat lay or box photo, headline on top | Underlined offer line, CTA pill |
| J509 | Missed Black Friday | Photo with a colored panel or full color | Urgency headlines, highlighted words, code chip |
| J523 | Don't Overpay Upgrade | Photo inside a colored border, centered price line | Border in Clay, Light Blue, Medium Green or Dark Citrus |
| J165, J301, J313 | Native-style | Bar scene, text over photo, product circle | Native mode, label chip |

## `static.json`

```json
{
  "ad": "J600_SelfImprovement",
  "version": "V01",
  "type": "static",
  "mode": "branded",
  "formats": ["4x5", "9x16"],
  "figma": { "fileKey": "<from create_new_file>" },
  "images": { "hero": { "src": "footage/hero.jpg", "focus": [0.5, 0.4] } },
  "background": { "type": "photo", "image": "hero", "overlay": 0.3 },
  "stack": { "anchor": "center", "align": "center" },
  "text": [
    { "role": "eyebrow", "text": "Upgrading your style is" },
    { "role": "headline", "text": "*Self Improvement*" },
    { "role": "sub", "text": "A real stylist picks head-to-toe outfits for you." },
    { "role": "cta", "text": "Take your style quiz" }
  ],
  "logo": { "color": "clay", "position": "bottom" },
  "perFormat": { "4x5": { "stack": { "anchor": "top" } } }
}
```

- **`images`**: photos in the project with a focus point (`[x, y]`, 0–1) that each crop keeps in frame. The script re-encodes them as JPG for upload.
- **`background`**:
  - `photo`: full bleed, with `overlay` (0–1) darkening it in Charcoal; the default is 0.3, and 0 turns it off.
  - `color`: a palette color.
  - `split`: a color panel and the photo; `panel` is `top`, `bottom`, `left` or `right`, and `size` is the panel's share of the frame (default 0.42).
- **`border`** (optional): `{ "color": "light-blue", "width": 32 }`, a colored frame around the whole ad (J523).
- **`stack`**: the copy column. `anchor` is `top`, `center` or `bottom`; `align` is `left`, `center` or `right`. It sits inside the safe zone, or inside the panel's part of it in a split layout.
- **`text`**, in order, top to bottom:

  | Role | Set as | Use |
  |---|---|---|
  | `eyebrow` | Hanken Grotesk Light 34, caps, +7% | Short lead-in, about 5 words |
  | `headline` | Hanken Grotesk Regular 104, `*words*` in Newsreader Light Italic; `"font": "serif"` sets the whole headline in Newsreader Light | The message |
  | `sub` | Hanken Grotesk Regular 40, +3%, 135% line height | Supporting line, sentence case |
  | `note` | Newsreader Light Italic 40 | Small aside ("Maybe look into getting a hobby?") |
  | `cta` | Pill (Dark Citrus by default), Hanken Grotesk Light 32, caps, +7% | The CTA; needs the logo |
  | `code` | Pill (Clay by default), Light 30, caps | Offer code ("Code: 2BOXBONUS"), exactly as in the brief |
  | `tag` | Light 26, caps | Small label |

  Options on any text: `size` (px), `color` (palette name; for a pill it is the pill color), `weight` (`light` or `regular`), `gap` (px of space above it). Write the text in normal case: caps roles are set in caps by Figma (text case Upper), so the text stays editable.
- **Narrow areas** (a split panel) scale text down on their own. If something still does not fit, the build warns.
- **Text color**: Cream (Clay) on dark, Charcoal on light, from the background. Set `textColor` to force one.
- **`logo`**: `color` is one of charcoal, clay, dark-citrus, medium-green, olive, black, white. `position` is `top` or `bottom`; `width` defaults to 300.
- **`perFormat`**: overrides per format, for `background`, `stack`, `logo` or the whole `text` list.
- **Versions**: one `static.json` per version (e.g. `static_v02.json` with `"version": "V02"`). Each version builds its own frames.

## Workflow

1. **Brief.** `node .claude/skills/stately-ads/scripts/new-project.mjs <AdCode_Name> --static` creates `brief.md` and `static.json`. The brief needs mode, persona, the copy, the Air board for photos and the layout.
2. **References.** Pick the closest reference statics (table above) and look at their sheets in `assets/examples/static/`.
3. **Photos.** As for video: list the Air board, confirm the picks, download them into `footage/`. Pick a focus point for each.
4. **Figma file.** The first time, create the file in the **Designs** team with `create_new_file` (name: `<AdCode_Name> Statics`). Save its key in `static.json` → `figma.fileKey`. Later versions go in the same file. Call `create_session` once per task and pass its id to every Figma call.
5. **Spec.** Write `static.json`, then run:
   ```
   node .claude/skills/stately-ads/scripts/figma-static.mjs projects/<ad>/static.json
   ```
   Fix every FAIL. It writes `figma/.work/<ad>_<version>_build.js` and `_focus.js`, and the files to upload.
6. **Build.** Run `use_figma` with the contents of `_build.js` (load the figma-use and figma-generate-design skills first). It returns:
   - the frame ids;
   - `imageNodes`: layers that still need their image;
   - `reusedImages`: layers that kept the image from the previous build;
   - `warnings`: copy that does not fit, or text outside the safe zone.
   Running it again replaces the frames, keeps their position, and keeps images that are already uploaded.
7. **Images.** If `imageNodes` is not empty:
   - call `upload_assets` with `nodeIds` set to those ids and `scaleMode` `FILL`;
   - POST each file as raw bytes: `curl -X POST -H "Content-Type: image/jpeg" --data-binary @figma/.work/upload/hero.jpg <url>`. A multipart upload renames the layer, and the crop step then cannot find it.
   - Then run `use_figma` with `_focus.js`, which crops each photo around its focus point and fits the logo.
8. **Look.** Screenshot each frame (`await node.screenshot()` in `use_figma`) and check it against `review-checklist.md` and the rules above:
   - faces clear of the copy;
   - contrast;
   - one accent color;
   - the logo present with a CTA.
9. **Export.** For each frame, call `download_assets` with its id, then download the `export` URL into `exports/<ad>_<version>_<fmt>.png`. The URLs expire within minutes.
10. **Deliver.** Give the Figma link, the PNG paths, the mode and persona, and any warning you accepted. Fine adjustments are done in Figma by the editor: the layers are named (`Copy`, `headline`, `cta pill`, `Image: hero`, `Image: logo`, `Panel`, `Overlay`).

## What the connector can and cannot do (tested Dec 2026)

- It can:
  - create files in the Designs team;
  - build frames with auto layout, live text, colors, effects and image fills;
  - upload project images (10 MB max per file);
  - export PNGs.
- It cannot:
  - use fonts installed on our computers (hence the font replacement);
  - load PP Playground.
- Test file: "Stately Static Ads - Font test" in Designs (project `projects/StaticTest`).

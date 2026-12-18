# Text in After Effects: .aep and ProRes 4444

Use this when the editor wants the ad's on-screen text in After Effects: to refine or animate it there, or to drop it into Premiere as a ProRes 4444 layer with alpha. Without that request, the render keeps burning the text in with the presets, and nothing here is needed.

`ae-text.mjs` reads the `text` items of `timeline.json` and builds them in After Effects with the same presets as the render (`lib/styles.mjs`): the same fonts, sizes, colors, tracking, line spacing, outline, shadow, label box, position and timing. One comp per format.

## Commands

```bash
# The .aep only, both formats (about 10 s)
node .claude/skills/stately-ads/scripts/ae-text.mjs projects/<ad>/timeline.json

# The .aep plus ProRes 4444 with alpha, rendered by After Effects (about 40 s for both formats)
node .claude/skills/stately-ads/scripts/ae-text.mjs projects/<ad>/timeline.json --render

# One format, or another After Effects version (default: 2026, the team's)
node .claude/skills/stately-ads/scripts/ae-text.mjs projects/<ad>/timeline.json --render --format 9x16 --ae 2027
```

**After Effects must be closed.** The script runs it with no interface and quits it at the end. If After Effects is open, the script stops and says so: ask the editor to save and close it. Never close it for them.

## What it writes

In `projects/<ad>/graphics/ae/`:

| File | What it is |
|---|---|
| `<ad>_<version>_text.aep` | Folder "Stately text", with comps `TEXT_9x16` and `TEXT_4x5` (1080×1920 and 1080×1350, 30 fps, the ad's length). There is one text layer per `text` item, named `<id>  [<style>]`. |
| `<ad>_<version>_text_<fmt>.mov` | With `--render`: the full-frame comp as ProRes 4444 with alpha ("High Quality with Alpha"). Not in git; rebuild it with `--render`. |
| `.work/` | The generated script. Not in git. |

In each comp:
- **Reference layer.** If `exports/<ad>_<version>_<fmt>.mp4` exists, the comp also holds it as a disabled, locked guide layer named "REFERENCE (render, text burned in)". Turn it on to line up against the render. It never renders.
- **Anchor point.** Each text layer's anchor point carries an expression (`sourceRectAtTime`) that keeps the block anchored like the preset: centered, left-aligned or right-aligned, top or middle. The editor can then retype the text and it stays in place.
- **Label box.** For `native-label`, the box is a shape layer just under the text, sized by expression to the text plus padding. It is one box for the whole block, where the render draws one box per line, so it looks slightly taller.
- **Shadows.** Drop Shadow effects with the preset's values. The soft shadow is the Branded one.

## Using it

- **Editor finishes in After Effects or Premiere.** Hand over the `.aep`, or the `.mov` files to put on a video track above the footage in Premiere. The text layer replaces the burned-in text, so export the Premiere sequence from a textless render: copy `timeline.json` with `"text": []` and a new `version` (e.g. `NOTEXT`), render it, and hand that over with the `.mov` files.
- **Our render with the After Effects text.** Move the `text` items out of `timeline.json` (keep them in a copy) and add the `overlays` line the script prints:
  ```json
  "overlays": [{ "id": "ae-text", "src": { "9x16": "graphics/ae/<ad>_<version>_text_9x16.mov", "4x5": "graphics/ae/<ad>_<version>_text_4x5.mov" }, "start": 0, "end": <length> }]
  ```
  `qa.mjs` checks the safe zone only for `text` items, so look at the review sheets for the overlay text.
- **Text changed after the .aep was made.** Change `timeline.json`, then run the script again. It rebuilds the `.aep` from scratch, so edits made by hand in the old one are lost: rename the old one first if the editor changed it.

## Check before handing over

1. **Fonts.** The script checks every font in After Effects. A font that is not installed is replaced by a substitute and the script names its file in `assets/fonts/`. Ask the editor to install it (right-click > Install) and run the script again. In particular, the Branded emphasis font, IvyOra Display Light Italic, has to be installed for the `*emphasis*` words.
2. **Warnings.** A warning such as `line 2 is not aligned left` means After Effects laid out the lines differently from the preset. Look at that layer.
3. **Look at it.** Lay the `.mov` over a textless render and compare it with the render that has the text burned in (e.g. a frame per text item side by side). Size, position and style should match within a few pixels.
4. **Version.** The team works in **After Effects 2026**, so the script uses 2026 by default. A `.aep` opens only in the version that made it or newer: one made in 2027 does not open in 2026. If 2026 is not installed, the script uses the newest version it finds and warns that the team cannot open the file. In that case, run it on a computer with 2026. Use `--ae 2027` only when the editor asks for it.

## For whoever changes the script

The After Effects side is ExtendScript (old JavaScript, ES3).
- No `let`, `const`, arrow functions or template strings.
- **No chained ternaries** (`a ? b : c ? d : e`): ExtendScript misreads them. Use `if`/`else`. This is what once turned every left-aligned title right-aligned.
- `TextDocument.characterRange(start, end)` styles a run of characters (font, size, tracking, leading).
- `paragraphRange(first, last)` counts paragraphs, not characters.
- `baselineLocs` gives `[x0, y0, x1, y1]` for each line, which is how the alignment check works.
- `app.newProject()` crashes After Effects 2026 when it runs with `-noui`. The headless session already starts with an empty project, so the script calls it only if something is open.
- `AfterFX.com -noui -r <script.jsx>` runs a script and waits for it. `AfterFX.exe` returns at once.
- The script writes its result as `toSource()` text.

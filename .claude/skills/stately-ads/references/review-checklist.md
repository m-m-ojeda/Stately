# Review Checklist

Run after `qa.mjs` passes. Look at `exports/review/<file>_sheet.jpg` (frames with the safe-zone overlay) for both formats and answer each line. Report any "no" to the person with how you fixed it or why it stays.

## Story
- [ ] The hook is on screen from frame 1 and readable in under 2 s.
- [ ] The hook speaks to the brief's persona in their words, with none of their turn-offs.
- [ ] The box or product appears in the first 40% of the runtime.
- [ ] The mechanism is clear (stylist picks → delivered → worn), as the script intends.
- [ ] When he names Stately, the brand is on screen (site, quiz, box).
- [ ] Talking head + B-roll: after the product reveal, B-roll shots are ~0.7–1.2 s and cut on the music; the CTA line is on camera.
- [ ] Outfit shots show him posing or showing the outfit, not explaining it.
- [ ] It ends on the endcard the brief asks for (With offer or No offer); no second CTA. The offer in the script matches the one on the endcard.

## Brand
- [ ] One mode only (Branded or Native) and its presets only.
- [ ] Palette only; type color correct for the mode.
- [ ] No old logo or old box anywhere in the footage.
- [ ] AI shots: no golden-hour light, no toothy smiles, no warped hands or garbled text, no logos on clothing, the box wordmark right. (Smiles on real talent are fine.) Every AI file is approved in `ai/ai-log.json` (`ai-shots.md`).
- [ ] Talent looks real; outfit level matches the persona.
- [ ] Every claim, price or offer on screen is in the script.
- [ ] Nothing contradicts the site (`website.md`, "Words to avoid"): no "free returns"/refunds, no "algorithm", no "pay for what you keep".

## Frame
- [ ] Faces, the box and the outfit are inside the safe zone in both formats (the 4:5 crop didn't cut heads or hooks).
- [ ] Text never covers a face and is legible on its background.
- [ ] No letterboxing or blurred fills.

## Sound
- [ ] Talking head: the voice is in sync with the lips wherever his face is on screen.
- [ ] Music doesn't fight the voice; there are no gaps between clips.
- [ ] Music fades under the endcard.
- [ ] QA loudness passed (−14 LUFS ±1, TP ≤ −1).

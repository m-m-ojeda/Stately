# Typography and Captions

All on-screen text is built from these **style presets**. They are implemented in `scripts/lib/styles.mjs`; use the preset name in `timeline.json` (`"style": "native-caption"`). Sizes are pixels on a 1080-wide frame and are the same for 9:16 and 4:5. Do not invent new styles in a timeline. If a brief needs one, add it to `styles.mjs` and to this table.

## Native/UGC presets

| Preset | Font | Size | Color | Effect | Line limit | Default position | Use |
|---|---|---|---|---|---|---|---|
| `native-caption` | HK Grotesk Bold | 62 | White | 4 px black stroke + 3 px black shadow | 24 chars × 2 lines | `lower` | Spoken captions, phrase by phrase (J300, Stately Ad) |
| `native-word` | HK Grotesk Bold | 78 | White | 5 px stroke + 4 px shadow | 14 chars × 1 line | `lower` | Word-by-word punch captions (J160) |
| `native-hook` | HK Grotesk Bold | 72 | White | 5 px stroke + 4 px shadow | 20 chars × 3 lines | `upper` | Opening hook line |
| `native-label` | HK Grotesk Bold | 56 | Black on a white box | Box | 24 chars × 3 lines | `upper` | TikTok-style text labels ("HOW I BECAME THE BEST DRESSED LAWYER IN MY BUILDING", "Comfort First") |
| `native-title` | HK Grotesk Bold Italic | 76 | White | 5 px stroke + 4 px shadow | 18 chars × 2 lines | `top` | Section titles in talking-head ads ("1. casual date") |

Native rules:
- Sentence case or lowercase reads most native. ALL CAPS is allowed for `native-hook` and `native-label`.
- Captions follow speech. Keep one phrase per caption, 1–6 words, and change on natural pauses. For `native-word`, show 1–3 words, about 0.25–0.6 s each.
- Keep minimum reading time: 0.35 s per word for phrases, never under 0.5 s on screen.
- A hook stays on screen for at least the first 2 s, often the whole first shot or longer ("Dad 'fits don't have to suck." stays the whole ad).

## Branded presets

| Preset | Font | Size | Color | Tracking | Line limit | Default position | Use |
|---|---|---|---|---|---|---|---|
| `brand-headline` | HK Grotesk Medium | 92 | Cream | +3% | 18 chars × 2 lines | `upper-left` | Short statement ("For Your 9-5pm"). Optional `sub` line in HK Grotesk Regular 46 |
| `brand-caption` | HK Grotesk Regular | 60 | Cream | +3% | 28 chars × 3 lines | `center` | Sentence over imagery. `*words*` switch to IvyOra Display Light Italic at 1.2× size |
| `brand-eyebrow` | HK Grotesk Regular, all caps | 32 | Dark Citrus | +7% | 32 chars × 1 line | `top` | Small kicker above a caption. The only colored type allowed |
| `brand-signature` | HK Grotesk Regular | 42 | Cream | +3% | 24 chars × 1 line | `lower-right` | Sign-off like "Styled By Stately" |
| `brand-dark-caption` | HK Grotesk Regular | 60 | Charcoal | +3% | 28 chars × 3 lines | `center` | `brand-caption` for light backgrounds (top-down box on white) |
| `brand-statement` | HK Grotesk Medium | 78 | Cream | +3% | 26 chars × 2 lines | `center` | One line that runs the whole ad over busy or mid-grey backgrounds (the patterned box lid). Soft shadow; `*words*` in IvyOra |
| `brand-dark-statement` | HK Grotesk Medium | 78 | Charcoal | +3% | 26 chars × 2 lines | `center` | `brand-statement` for light backgrounds. To keep a line on screen through a light/dark change, split it into two items at the frame where the background flips (ChristmasBoxTest V04: Cream over the lid, Charcoal from the frame the lid closes) |

Branded rules:
- **No all caps** except `brand-eyebrow`. No Bold/Black. No colored type except the eyebrow.
- IvyOra italic is emphasis only, 1–3 words per ad screen: "So I started dressing *like it*." / "Get *stylist-picked outfits* delivered…"
- Text sits on calm parts of the frame (a wall, dark negative space, a torso). Never over a face.
- Fewer, longer text cards: 2–4 statements per ad, each 1.5–4 s.
- IvyOra swashes cannot be switched on by the FFmpeg renderer. If a headline needs swashes, build it in HyperFrames as an overlay.

## Positions

Positions are anchors inside each format's safe zone, so one timeline works for both formats. The values live in `scripts/lib/formats.mjs`.

| Anchor | 9:16 (x, y) | 4:5 (x, y) | Alignment |
|---|---|---|---|
| `top` | 538, 300 (top edge) | 540, 282 (top edge) | center |
| `upper` | 538, 560 | 540, 440 | center |
| `upper-left` | 103, 560 | 142, 440 | left |
| `center` | 538, 900 | 540, 675 | center |
| `center-left` | 103, 900 | 142, 675 | left |
| `lower` | 538, 1060 | 540, 900 | center |
| `lower-right` | 974, 1060 | 939, 900 | right |
| `bottom` | 457, 1500 (bottom edge) | 540, 1070 (bottom edge) | center |

- In 9:16, the bottom-right corner (x > 851, y > 1151) is covered by TikTok's buttons. `lower` stays above it, and `bottom` is centered in the narrower column that is left.
- For a custom spot, give `"position": {"9x16": [x, y], "4x5": [x, y]}` with `"align": "left" | "center" | "right"`. `qa.mjs` still checks it against the safe zone.

## Line breaks

Write `\n` in the text to force a break. Otherwise the renderer wraps at the preset's character limit. Break by meaning, not by count: "I turned 55 this year.\nSo I started dressing *like it*."

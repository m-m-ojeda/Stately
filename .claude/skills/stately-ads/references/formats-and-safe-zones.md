# Formats, Safe Zones and Specs

## Deliverables

| Format | Resolution | Placement |
|---|---|---|
| `9x16` | 1080 × 1920 | TikTok, Instagram/Facebook Reels and Stories |
| `4x5` | 1080 × 1350 | Instagram/Facebook Feed |

Both are rendered from the same `timeline.json`. Default: both formats. A brief may ask for one.

## Encoding (render.mjs defaults)

- Video: H.264 High, yuv420p, 30 fps constant, CRF 18, `+faststart`.
- Audio: AAC-LC, 48 kHz stereo, 320 kbps.
- Loudness: −14 LUFS integrated (±1), true peak ≤ −1 dBTP. The reference ads sit at −15 to −18 LUFS. −14 keeps us competitive on mobile without clipping.
- File name: `<AdCode_Name>_<Version>_<format>.mp4`, e.g. `J510_DadFitsRemix_V01_9x16.mp4`. The ad code (J###) comes from the brief.

## Safe zones

From `assets/safe-zones/` (the team's own guides, measured to the pixel). Everything outside the white area can be covered by platform UI (username, caption, buttons, progress bar).

| Format | Safe area | Notes |
|---|---|---|
| `9x16` | x 63–1014, y 267–1535 | **Plus** an extra no-go block bottom-right: x > 851 and y > 1151 (TikTok like/comment/share buttons) |
| `4x5` | x 102–979, y 252–1099 | Conservative. It keeps text clear when Meta crops 4:5 in some placements |

Rules:
- **All text** must be fully inside the safe area. `qa.mjs` renders each text item and checks every pixel against the mask.
- **Faces, the box and the outfit** should sit inside the safe area too, especially in the first 3 s and in product moments. QA can't check this. Look at the review sheets.
- The endcard is pre-built for each format (`endcards.md`). Don't put anything over it.

## Reframing between formats

- One source clip, two crops. Each clip in `timeline.json` can set `framing` per format: `x`, `y` (0–1 focus point) and `zoom` (≥ 1).
- 9:16 sources: 4:5 crops off top and bottom. Check that heads and hooks survive.
- 16:9 sources (rare): only a narrow slice survives in 9:16. Set `framing.x` on the subject.
- Never letterbox, pillarbox or blur-fill a vertical ad.

## Length

| Type | Typical length (body + 2 s endcard) |
|---|---|
| Statement/branded | 10–20 s (Stately Ad 2: 11 s) |
| Before/after, transformation | 15–30 s |
| Creator UGC/testimonial | 20–35 s |
| Educational/listicle | 30–65 s (Stately Ad 3: 65 s) |

QA warns above 60 s and below 6 s. The hook must land in the first 2 s regardless of length.

## Audio

- **Music:** from Artlist, attached per ad (`projects/<ad>/music/`). Instrumental unless the brief says otherwise. Fade out under the endcard (the endcard file is silent).
- **Voice / on-camera sound:** keep the clip's own audio when the person speaks (`"audio": true` on the clip). Music ducks under it automatically (`"duck": true`).
- **No dead air:** the music or ambience must not drop out between clips.

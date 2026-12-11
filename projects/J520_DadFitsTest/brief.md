# Brief: J520_DadFitsTest

## Basics
- **Ad code / name:** J520_DadFitsTest
- **Version:** V01
- **Mode:** Native/UGC
- **Persona:** The Executive (script said "Perfect Fit Finder / Dating Dude"; switched to The Executive because Sean is 40+ and the hook talks about men over 40, confirmed 2026-12-11)
- **Formats:** 9x16, 4x5
- **Target length:** ~30 s (+ 2.5 s endcard)
- **Platforms:** Meta (Reels/Feed/Stories), TikTok

## Sources
- **Air board:** Sean McHugh Nov 26, https://app.air.inc/b/sean-mchugh-nov-26-50feadde-fe61-4e61-8ef1-202377fdc412 (all 26 clips in `footage/`)
- **Music (Artlist):** `music/Yestalgia - Chasing Dreams.mp3`
- **Endcard:** default
- **Voiceover / creator audio:** on-camera (Sean in the car, `_Hook` and `_Body` takes)
- **Extra graphics:** none. No subtitles or animations in V01; they come later.
- **Transcripts:** `transcripts/*.srt` (made with `scripts/transcribe.mjs`)

## Script
- **Rule:** mostly the guy in the car explaining. B-roll from the same board covers the key moments, muted, under the `_Body` audio.
- **Hook:** "People decide what you're worth in the first three seconds. Your clothing does the talking before you do." (from a `_Hook` take)
- **Body:** the narrative from the `_Body` takes.
- **B-roll order:**
  1. First quiz mention: him doing the quiz on his phone.
  2. Opening the box.
  3. Showing the clothes in the box to camera.
  4. Clothes laid out on the bed.
  5. Wearing the different outfits.
- **Ending:** on "Take your style quiz today", show him saying it. No B-roll.

## Story
- **Structure:** Talking-head testimonial (problem → solution → proof → CTA)
- **Hook (first 2 s):** "People decide what you're worth in the first three seconds."
- **Key message:** A real stylist dresses you so you look like you've figured it out, without shopping.

## Takes chosen
- **Hook2:** cleanest read of the hook line; the 1 s pause between its sentences is cut.
- **Body3:** complete, no flubs.
  - Body2's middle failed to transcribe, so it can't be checked.
  - Body4 stumbles on "Oh, and whatever you all like".
  - Body (take 1) is the alternate.

## Paper edit (V01)
| # | Program | Video | Audio (Sean, Body3 unless noted) |
|---|---|---|---|
| 1 | 0.00–3.48 | A-roll Hook2 28.85–32.33 | "People decide what you're worth in the first three seconds." |
| 2 | 3.48–5.68 | A-roll Hook2 33.20–35.40 (jump cut) | "Your clothing does the talking before you do." |
| 3 | 5.68–7.86 | A-roll Body3 13.80–15.98 | "And I get it. Nobody has time to shop." |
| 4 | 7.86–11.01 | A-roll Body3 16.95–20.10 (jump cut) | "But it's 2026. There are styling services for this." |
| 5 | 11.01–13.13 | A-roll Body3 21.20–23.32 | "Check out this company called Stately." |
| 6 | 13.13–15.28 | B-roll StyleQuizCU ~7.0–9.2 (picking colors on statelymen.com) | "You do a three-minute quiz and they literally…" |
| 7 | 15.28–17.40 | B-roll BoxOpen2 ~0.8–2.9 (POV: green box, "Wait till you see what's inside", lid opens) | "…hook you up with a stylist who…" |
| 8 | 17.40–19.40 | B-roll BoxOpen ~57.6–59.6 (holds the sweater up to camera) | "…sends you outfits to wear monthly…" |
| 9 | 19.40–21.53 | B-roll BoxOpen ~66.3–68.4 (holds the pants up) | "…based on dating, work, and your everyday style." |
| 10 | 21.53–23.57 | B-roll ClothingLaidOut ~1.8–3.8 (blazer + shirt on the bed) | "And whatever you don't like, you can exchange." |
| 11 | 23.57–25.30 | B-roll FirstOutfit2 ~3.0–4.7 (green quarter-zip + navy pants) | "It's not hard to look great…" |
| 12 | 25.30–27.00 | B-roll SecondOutfit3 ~3.2–4.9 (suit + tie) | "…when you have an expert…" |
| 13 | 27.00–28.75 | B-roll Mirror4 ~5.0–6.7 (blazer, open collar) | "…doing that work for you." |
| 14 | 28.75–30.28 | A-roll Body3 42.32–43.85 | "Take your style quiz today." |
| 15 | 30.28–32.75 | Default endcard | Music tail |

- **Length:** 30.3 s of edit + 2.47 s endcard = **32.75 s**.
- **Music:** Yestalgia "Chasing Dreams" under the whole ad, ducked under Sean's voice, fading out over the endcard.
- **Audio build:** B-roll is muted. Sean's audio is cut from Hook2 and Body3 and runs continuously, so the cuts under B-roll are invisible. Pauses are tightened inside rows 4 and 6–10.

## Flags
- **Old box:** BoxOpen's first ~20 s show the **old black box with gold logo** (DON'T). Only the green-box part (from ~22 s) and BoxOpen2 are used.
- **"Three-minute quiz":** not on statelymen.com, which says "quick style quiz". Confirm it's approved.
- **Product timing:** the box first appears at ~15.3 s (≈47% of the runtime). The skill's guideline is the first 40%, but the script's order puts it later. The quiz (statelymen.com on screen) comes in at 13 s.

## Notes / feedback log
- 
- 2026-12-11, V01 rendered.
  - Music starts at 54.76 s of the track (80 BPM). B-roll cuts were snapped to the nearest accent within ±0.3 s: 13.13, 15.40, 17.20, 19.47, 21.40, 23.67, 25.47, 26.97, 28.90.
  - Talking-head cuts stay on word boundaries.
  - BoxOpen2 in-point moved to 1.4 s so the lid opening is fully on screen.
  - The timeline was generated by a one-off `build-timeline.mjs` (V01), replaced by `cut.json` + `build-cut.mjs` from V02.
  - Edit the plan there and re-run it, or edit `timeline.json` directly.
  - Length 32.87 s.
  - QA: READY. The only warning is no on-screen text (by design for V01).

### V02 (2026-12-11), 4x5 only
Client notes on V01 -> changes:
- B-roll over "Check out this company called Stately": OverTheShoulder (Stately site on his phone), 11.00-13.13.
- Outfit shots are now posing / showing off to camera, not talking (smiles OK, real footage): FirstOutfit 2.9 (arms out) and 11.4 (leg up, shoes), FirstOutfit3 4.9 (thumbs up), SecondOutfit2 17.6 (blazer), Mirror5 10.0 (blue shirt), SecondOutfit3 10.3 (suit + tie).
- B-roll after the quiz doubled from 7 to 15 shots (0.7-1.2 s each, all cuts on music accents): box opening x2, products to camera x4 (sweater, pants, belt, blazer + shirt), bed x3, outfits x6.
- 9x16 parked until the 4x5 is approved.
- The edit now lives in `cut.json` (built with the skill's `build-cut.mjs`, which reproduces V02 exactly). Edit `cut.json` and rebuild; don't hand-edit `timeline.json`.
- V02 4x5 Premiere XML exported for finishing in Premiere.

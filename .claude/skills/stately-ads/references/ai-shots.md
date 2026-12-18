# AI Shots and AI Ads (Higgsfield)

AI shots are generated with the **Higgsfield** connector, then edited like any other footage: they go in `timeline.json` as clips, and render, QA and the Premiere export work the same. An AI shot follows every brand rule; the AI-only rules (no golden hour, no toothy smiles) come on top.

Worked example: `projects/AIShotTest/` (prompts, log and timeline; one Casualist porch shot, from keyframe to QA).

## Before you start

- **The full Higgsfield connector.** It has `generate_image`, `generate_video`, `media_upload` and more. A connector with only `models_list`, `balance` and `show_generations` is the read-only one and can't generate; ask the person to add the full one (higgsfield.ai/mcp, Claude tab). Each editor connects their own account.
- **Credits: spend as little as possible; the person decides when to spend more.** Check `balance` and quote every request (`estimate_image_cost` / `estimate_video_cost`) before generating. Log what you spent (`--credits` in `ai-fetch.mjs`).
- **Never generate a video without the person's OK on the model and its cost.** This holds for every video: the first take, a retry, a batch, an upscale or finalising a draft. Show the menu (below), wait for the answer, then generate exactly what they chose. An OK covers that one request only, not the next take. Stills (keyframes and fixes, about 2 credits each) need no ask, but say what they cost; ask first when a batch of stills would pass 20 credits.
- **A brief, as for any ad.** Mode, persona, script and target length. AI doesn't change where copy comes from: claims, offers and prices come from the script only.

## What AI is for, and what it isn't

| Use AI for | Don't use AI for |
|---|---|
| Lifestyle heroes: a persona-type man in his setting (porch, office, bar, golf, grocery run) | **Close-ups of the box or its wordmark.** Use the real box photos from Air (`photo-animation.md`), or animate a real photo with it as `start_image` |
| Settings and moments we have no footage for | Unboxing that shows the inside of the box (the contents and tissue are product facts) |
| Detail and texture shots (knit, cuffs, shoes) | Quiz or website screens: use screen recordings |
| B-roll to cover a voiceover | **A made-up customer giving a testimonial** ("I've used Stately for a year…"). That is an invented testimonial (non-negotiable 9). An AI person can wear the clothes and live the moment; he doesn't speak as a real customer |
| Whole ads built from AI shots (below) | Anything with on-screen text. Text and the logo are added in the edit, never generated |

Talking AI people (lipsync, `sync_so`) and AI voices need the brief to ask for them. Don't add them by default. In-video disclaimers aren't needed (SKILL.md, rule 8). Whether to switch on the platform's "AI-generated" label at upload is the media buyer's call; mention that an ad is AI-made when you deliver it.

## Models (Higgsfield, December 2026)

| Job | Model | Settings |
|---|---|---|
| Keyframe (still) from text + references | `gpt_image_2_6` (the default) | `aspect_ratio` 9:16, `resolution` 2k, `quality` high, `count` 2; about 2 credits each |
| Fix one thing, keep the rest | `seedream_5_5` | Reference 1 = the keyframe's job id, plus any reference the fix needs |
| Shot (video) from an approved keyframe | See **Video models** below: the person picks | The keyframe as `start_image`, 9:16, 5 s, silent |
| Same face across many shots | Reuse the approved keyframe as `image_references` in the next keyframes; for a long campaign train a Soul character (`soul_train_wizard`, ask first) | |

Models change; check `models_explore` (or `models_list`) when one is refused, and update this table.

## Video models: cheapest first

Credits for one 5 s, 9:16, silent shot animated from a keyframe, quoted 2026-12-15. Cost grows with duration and resolution, and prices change: always quote the exact request live; this table is only for picking candidates.

| Tier | Model (id) | Settings | Credits / 5 s | Use it for |
|---|---|---|---|---|
| **1. Try first** | Kling 3.0 Turbo (`kling3_0_turbo`) | `resolution` 1080p (720p: 7.5) | **10** | Default first take: simple motion from a keyframe (a sip, a turn, a walk-in) at full delivery width. **Tested:** on the AIShotTest porch shot it matched Seedance 1080p (face, hands, box wordmark), held the static camera that Seedance ignored, and kept the box in frame for all 5 s. It took ~9 min to render (Seedance ~2), delivers 1080x1916 and adds a generated audio track (keep `"audio": false`) |
| 1 | Kling 2.6 (`kling2_6`) | `sound` false | 5 (10 with sound) | Cheapest Kling; check the output width (it has no resolution setting) |
| 1 | MiniMax Hailuo 2.3 Fast (`minimax_hailuo`, `variant` minimax-2.3-fast) | `resolution` 768, 6 s | 4 | Quick motion tests; below 1080, so a test, not the final |
| 1 | Kling 3.0 (`kling3_0`) | `mode` std, `sound` off | 7.5 (10 with sound) | Start and end frame (`end_image`) when the shot must land on a pose |
| **2. When tier 1 fails** | MiniMax Hailuo 2.3 (`minimax_hailuo`) | `resolution` 1080, 6 s | 10 | Natural faces and body physics |
| 2 | MAGI-2 (`magi_2`) | 1080p | 12.5 | Lower-cost 1080p; slower renders |
| 2 | Kling 4.5 Preview (`kling_4_5_preview`) | 1080p (or a 480p `draft`, finalised with `draft_job_id`) | 12.5 | Newest Kling; untested here |
| 2 | Kling 4.0 (`kling4_0`) | `mode` image-to-video, 1080p | 18.75 | Better motion and detail than Turbo; ordered keyframes |
| 2 | Seedance 2.5 draft (`seedance_2_5`, `draft` true) | 480p, then finalise to 1080p with `draft_job_id` (quote the final too) | 15 + final | Check a hard Seedance shot cheaply before paying for 1080p |
| **3. Only when needed** | Seedance 2.5 (`seedance_2_5`) | `mode` omni_reference, 720p / 1080p | 35 / **80** | Several references at once (same man + outfit + box), multi-shot continuity, or motion the cheaper models got wrong twice |

**No Kling 2.5 in the connector.** It offers Kling 2.6, 3.0, 3.0 Turbo, 3.0 Omni, 4.0, 4.0 Flash and 4.5 Preview (checked 2026-12-15). Kling 2.5 Turbo exists only on the website, unlimited on the plan: see **The website route**.

**Seedance only when needed.** Use it when the shot needs references a start frame can't carry, or when a tier 1–2 take failed on something Seedance fixes; say which in the menu. The same test shot (`projects/AIShotTest`) cost 80 credits with Seedance 1080p and 10 with Kling 3.0 Turbo, and the Kling take was the better one (`exports/compare_seedance_vs_kling.mp4`).

**Delivery width.** Prefer 1080p output. A 720p shot is upscaled by the render and looks soft next to 1080p footage, so it is fine for tests and small inserts, and needs the person's OK for a hero shot.

### Silent by default

Shots are generated **without sound** unless the brief or the person asks for it. The ad's sound is music (Artlist) and voice, added in the edit, so a shot's own audio is never used. Most models generate audio unless told not to, and it can cost more: Kling 2.6 costs double with sound, Kling 3.0 a third more, and Seedance and MAGI-2 the same either way. Always pass the model's off switch:

| Parameter | Models |
|---|---|
| `generate_audio: false` | Seedance 2.5 / 2.5 Flash / 2.0, MAGI-2, Wan 3.0, Veo 3.1 Lite, Cinema Studio 3.0 / 3.5 / 4.0 |
| `sound: false` | Kling 2.6 |
| `sound: "off"` | Kling 3.0, Kling 3.0 Omni, Cinema Studio Video v2 |
| None: audio comes with it | Kling 3.0 Turbo, Kling 4.0 / 4.0 Flash / 4.5 Preview, Hailuo, Grok. The price is the same, and the clip's sound is dropped in the edit (`"audio": false`) |

When a shot does need its own sound (the brief asks for ambience or for an AI person speaking), say so in the menu and quote it with sound.

### The menu: ask before every video

Before any `generate_video` or `generate_video_batch` call, quote the candidates with `estimate_video_cost` for the exact request (model, duration, resolution, references) and ask, with `AskUserQuestion` when it is available:

> **Shot "porch_sip"** (5 s, 9:16, from keyframe kf_porch_b_fixed). Balance: 2,914 credits.
> 1. **Kling 3.0 Turbo, 1080p: 10 credits** (recommended: simple motion from one keyframe)
> 2. Kling 4.0, 1080p: 18.75 credits (better motion and detail)
> 3. Seedance 2.5, 1080p: 80 credits (only if the cheaper takes fail)
>
> 4. **Make it yourself on higgsfield.ai** with Kling 2.5 Turbo (unlimited on the plan): 0 credits. I give you the keyframe and the prompt, then bring the file in.
>
> Total for this request: 10 credits. Which one?

- **Recommend the cheapest model that can do the shot,** and say in a few words why each option is there.
- **A batch shows each shot and the total.** The person can pick one model for all of the shots, or a different one per shot.
- **A retry is a new request:** say what went wrong in the last take, and offer the same model (re-prompted) next to the next tier up.
- **After generating,** report what it actually cost (`balance` before and after), and pass it to `ai-fetch.mjs` with `--credits` (and `--balance`): it goes into the project's AI log and the repo's credit ledger (`usage/credits.csv`, see **Credit ledger** below).
- **Always offer the website route** (below) as the last option when the plan has unlimited generations for a model that can do the shot.

### The website route: unlimited generations at 0 credits

The Higgsfield plan includes **unlimited generations on the website** (higgsfield.ai) for some models, such as **Kling 2.5 Turbo**. The connector can't use them: it offers neither Kling 2.5 Turbo nor unlimited generations (checked 2026-12-15, `models_explore` with `unlim`), so everything generated through it costs credits. A person can make the shot on the website instead, for free:

1. **You prepare it.** Give the person the approved keyframe (the file in `footage/ai/`, or its Higgsfield link) and the motion prompt, saved first in `ai/prompts/<name>.txt`. Say which model and settings to pick: 9:16, 5 s, 1080p if offered, **sound off** if the model has the switch.
2. **They generate it** on the website, keyframe as the start frame, and pick the best take.
3. **You bring it in**, either way:
   - **From the history (preferred).** The connector sees website generations too: `show_generations` (type `video`) lists them with `model`, prompt and `results.rawUrl`. Find the take by its time and prompt, confirm it with the person, then run `ai-fetch.mjs` on the `rawUrl` with `--job <id> --via web`.
   - **From a downloaded file.** Pass its path in place of the URL. The file is copied in, never moved. Higgsfield names downloads `hf_<date>_<time>_<job-id>.mp4`, and the script takes the job id from that name.
4. **Review it as any other take:** both review sheets and the AI checklist. Generating it isn't up to you, so it needs no credit menu, but say what model the person used in `--model` (for example `kling2_5_turbo`).

`--via web` logs the take with `"via": "web"` and 0 credits, and makes `--job` optional.

## Workflow

1. **Shot list.** In the brief's paper edit, mark each AI shot: what it shows, persona, setting, length, and its role in the story.
2. **References.** Upload with `media_upload`: PUT the file with curl, adding the header `If-None-Match: *`, then call `media_confirm`.
   - Outfits: `assets/personas/<persona>-look-N.png`.
   - The box: a real box photo from Air.

   The persona photos show models; use them **for the clothes only** and say so in the prompt ("he is a different man, not a model").
3. **Keyframes first.** A still costs about 2 credits and a video 5–80, so settle the image before you animate it.
   - Generate 2 variants per shot with the prompt template below.
   - Save each with `ai-fetch.mjs` and check it against the checklist below.
4. **Fix pass.** When one keyframe is right except for one or two details, edit it with `seedream_5_5` instead of rerolling. The AIShotTest keyframe needed two fixes: removing a third-party logo and correcting the box wordmark.
5. **Approve.** For a whole AI ad, show the person the keyframes (one sheet) before generating any video.
6. **Animate.** Ask first: show the video model menu (above) with live quotes, and wait for the person's pick. Generate with the keyframe as `start_image`, sound off (see **Silent by default**), and a motion prompt (below). Save it with `ai-fetch.mjs`, then look at both review sheets: 9x16 and the 4x5 crop. If the take fails, show the menu again; never retry or move up a tier on your own.
7. **Edit.** Use the shot as a clip.
   - **Trim with `in`/`out`.** AI shots often drift at the end (camera creep, an object leaving frame), so keep the best 2–4 s.
   - **Frame for 4:5.** Use `framing` per format so the 4:5 crop keeps the head.
   - **Frame rate.** Most models deliver 24 fps; the render conforms it to 30.
   - **Finish as usual.** Then render, run QA and do the review checklist as for any ad.

### `ai-fetch.mjs`

```bash
node .claude/skills/stately-ads/scripts/ai-fetch.mjs projects/<ad> <result_url | local-file> <name> \
  --job <job-id> --model <model> --prompt-file projects/<ad>/ai/prompts/<name>.txt \
  [--from <parent-job-id>] [--refs id1,id2] [--credits 80] [--via web] [--note "..."]
```

It downloads (or copies) the file to `footage/ai/<name>.<ext>`, writes a review sheet to `footage/ai/review/` (keyframes: 9x16 and the 4x5 crop with safe zones; shots: 8 frames in each format), warns about a wrong aspect, low resolution or baked-in audio, and adds a record to `ai/ai-log.json`.
- **The log is in git;** the media isn't. It is how the team traces and regenerates a shot.
- **Prompts:** keep each one in `ai/prompts/<name>.txt` and pass it with `--prompt-file`.
- **Review status:** after you review a file, set its `status` in the log to `approved` or `rejected`, and say why in `note`.
- **Names:**
  - `kf_<shot>_<take>` for keyframes;
  - `<shot>_<take>` for shots;
  - append `_fixed` for a fix pass.
- **Keep every take.** The script refuses to overwrite one without `--force`.

### Credit ledger

Every paid generation, on any platform, is one row in `usage/credits.csv` at the repo root: date, platform, project, item, model, amount, unit, how it was made (connector or web), job, balance after, note. `usage/SUMMARY.md` is rebuilt from it after every row, with totals by platform, project and month and the last known balance. Both are in git.

- **`ai-fetch.mjs` logs Higgsfield files itself** when given `--credits`, once per job (a `--force` re-download isn't counted twice). Website takes (`--via web`) go in at 0.
- **Log everything else by hand** with `usage.mjs`: takes rejected before download, upscales, voiceovers, music:

  ```bash
  node .claude/skills/stately-ads/scripts/usage.mjs add --platform higgsfield --amount 10 \
    --project <AdCode_Name> --item "porch_sip take 3 (rejected, not downloaded)" --model kling3_0_turbo --job <id> --balance 2894
  node .claude/skills/stately-ads/scripts/usage.mjs summary
  ```
- **ElevenLabs takes** are logged by `vo-fetch.mjs` the same way (see `voiceover.md`).
- **A new platform** needs one line in `PLATFORMS` in `scripts/lib/usage.mjs` with the unit it bills in.
- **Check it against the account** now and then: Higgsfield `transactions` lists every spend and refund. The account also has spend from outside this repo (the website), which the ledger doesn't track.

## Prompt templates

**Keyframe.** Fill the brackets and keep every line of the last two paragraphs.

```
Vertical 9:16 photorealistic lifestyle photo, shot on a 35mm lens at eye level, natural documentary feel.
A relatable [American] man around [age from persona], [average build], [hair, stubble], [action] in [real setting from the persona's list].
He wears exactly the outfit from the first reference image: [garments in words]. Use that image only for the clothes; he is a different man, not a model.
[Box, only when needed: On the [table] sits the green STATELY box from the second reference image, closed, wordmark facing camera.]
Soft overcast daylight [or: warm practical interior light from lamps], cool-neutral and even, natural skin.
Relaxed expression with his mouth closed, [looking off to the side / at camera].
Full body (or [framing]) centered, head below the top 15% of the frame, the box and key action inside the middle 70% of the width, so the frame also crops to 4:5.
No golden hour, no sunset, no sun flare, no orange haze, no smiling with teeth, no text, no logos on clothing, no brand names anywhere except the STATELY box.
```

**Shot (motion).** Describe one simple action, with the camera stated as static:

```
Static camera, no zoom, no push-in, no camera movement. [One action, real-time, unhurried: takes a sip, lowers the mug, turns his head toward camera].
[What must stay still: the STATELY box on the table stays completely still and unchanged.]
Soft overcast daylight stays constant. No golden hour, no sun flare, no smiling with teeth, no new text or logos, no cuts.
```

## What went wrong in the first test, and the fix

| Problem | Fix |
|---|---|
| The model put a **third-party logo** on the cardigan (a red pony), copied from the persona look | "No logos on clothing" in every prompt, and check the chest and pockets |
| The box wordmark came out **gold, in a serif**: too close to the old banned logo | Use a real box photo as reference, ask for "sage-green box, STATELY in a thin sans-serif, pale lime green", and zoom in on the box in review. If it still comes out wrong, fix it with `seedream_5_5` or keep the box out of the shot |
| "A very slow, subtle push-in" became a **strong zoom** in Seedance; the box left the frame by 4 s and the 4:5 crop cut the head | Ask for a static camera ("Static camera, no zoom, no push-in": Kling 3.0 Turbo held it), trim to the clean part, and set `framing` per format |
| The box sat at the right edge, partly outside the 9:16 safe zone | "Inside the middle 70% of the width" in the prompt |

## AI checklist (every keyframe and shot)

Reject, fix or regenerate when you see any of these:
- **Light:** golden-hour light, sunset orange, sun flare.
- **Expression:** a toothy smile.
- **Logos and text:** any logo or brand name other than the current STATELY box wordmark; garbled or misspelled text.
- **The box:** the old black-and-gold box, a gold or serif wordmark, a box in the wrong color or shape.
- **Anatomy and garments:** warped hands or fingers, melted or extra garment details, clothes that change between frames.
- **The man:** plastic skin, uncanny symmetry, a model-perfect physique, or "male model" posing (the personas distrust it).
- **The scene:** a generic stock look (catalog background, staged product pile).
- **Wardrobe:** an outfit level that doesn't match the persona (`client-personas.md`); never a suit for The Casualist.
- **Framing:** a face or the box outside the safe zone in either format (the review sheets show both).
- **Motion:** objects morphing, the face changing identity, camera creep that loses the subject.

## Whole AI ads

1. **Brief and script** as usual. Pick the mode: AI lifestyle footage is Branded by default (`modes.md`).
2. **Storyboard:** 4–8 shots of 2–3 s each in the paper edit, each with its persona setting, action and wardrobe. Use one man across the ad: reuse the first approved keyframe as a reference for the rest.
3. **Keyframes for every shot.** Batch them with `generate_image_batch`, then save them with `ai-fetch.mjs` and put them on one sheet. Show it to the person: this is the approval gate before any video.
4. **Quote the videos** with the menu: each shot with its recommended model and credits, plus the total. Get the person's OK.
5. **Generate the shots** they approved (`generate_video_batch`), save and review them. Rejects go back through the menu.
6. **Edit them like any ad:**
   - text from the script, in the mode's presets;
   - Artlist music, with cuts on its beats;
   - real box photos where the box is the hero;
   - the endcard.

   Then render, run QA and do the review checklist.
7. **Deliver:** name the AI shots in the delivery note and give the credits spent.

AI voiceover is in `voiceover.md` (ElevenLabs). Not covered yet: AI music; music comes from Artlist.

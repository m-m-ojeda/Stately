# Shots and Visual Style

## The Stately look

Warm, natural and real. Men who look like customers (35–60 mostly, mixed ethnicities, real bodies), in real places, wearing clothes that fit. Premium but never flashy. The box, a sage/green Stately box with the wordmark, is the recurring hero object.

## Shot library

| Shot | What it shows | Mode | Examples |
|---|---|---|---|
| **Full-body walk-in** | Outfit head to toe, walking toward camera or through a door | Both | J430 doorway, J484 lifestyle, Stately Ad |
| **Match-cut outfit change** | Same frame and pose, new outfit on the cut | Native (also J430 branded) | Stately Ad, J304, J430 |
| **Mirror / elevator selfie** | Phone in hand, outfit check | Native | J304 |
| **Talking head** | Creator speaking to camera, chest-up, wardrobe rack behind | Native | Stately Ad 3, J300 |
| **Item to camera** | Holding up a sweater, jacket or shoe | Native | Stately Ad 3, J300 |
| **Box at the door** | Box on porch/doormat, picked up | Both | J160, J304, J484 |
| **Top-down unboxing** | Hands placing or revealing folded pieces in the box | Branded | J430 |
| **Unboxing reaction** | Lifting the lid, pulling out pieces, tags/labels visible | Native | J304, J300 |
| **Fabric / detail close-up** | Knit texture, collar, cuffs, belt, watch, shoes | Both | J480, Stately Ad 2 |
| **Faceless torso / hands** | Confident gesture, glass in hand, no face | Branded | Stately Ad 2, J435 |
| **Flatlay (flat lay)** | Stately clothes seen from directly above, for example folded on a bed or on a solid color. See "Flatlay" below | Both, and statics | Stately Ad 2 (suitcase), J192, J223, J456 |
| **Quiz screen** | Laptop/phone showing the style quiz or pattern preferences | Native | J300 |
| **Lifestyle hero** | Man in context (bar, dinner, office, outdoors), relaxed confidence | Both | J484, J165 |
| **Split screen** | Two states side by side (stiff vs sloppy) | Branded | J484 |

### Flatlay

Many briefs ask for a "Flatlay" (also written "flat lay"). It means **a shot of Stately clothes seen from directly above (top-down)**, for example folded on a bed or on a solid-color background. It appears in both videos and statics.

- The clothes are the subject. A man wearing the outfit, or clothes held up to camera, is not a flatlay.
- **In videos, full screen:** generally use video footage of the flatlay, not a still.
- **In videos, inset over another shot** (for example, the clothes in a circle on top of a take): a still image is common and fine.
- If a full-screen flatlay exists only as a photo, say so, and move it as described in `photo-animation.md`.
- To find one in Air, search for "flat lay", "laid out" and "folded on bed" as well as "flatlay".

## Pacing

- **Native:** 0.4–2 s per shot. Cut on movement (a step, a jacket flip, a turn). Jump cuts are fine in talking heads.
- **Branded:** 1.5–3 s per shot. Let product and detail shots breathe. Hold the final hero shot about 2 s before the endcard.
- Show the box or product within the first 40% of the runtime.

### Talking head + B-roll (Native narrative)

The creator tells the story to camera; B-roll covers the speech and shows what he says. Recipe from J520 (approved after one round of notes):
- **Hook on the A-roll.** The face and the first line carry the first 3–6 s.
- **The brand line gets the brand.** When he says "Stately" or "this company", cut to the brand: the site or quiz on his phone, the box, the wordmark.
- **From the product reveal on, cut fast:** 0.7–1.2 s per B-roll shot, every cut on a music accent (`build-cut.mjs` does this). One 2 s shot per sentence felt slow; the client asked for double the shots.
- **Show, then show again:** box opening → items held to camera → clothes on the bed → him wearing the outfits. Several angles of each, not one long take.
- **The CTA line goes back to camera** with no B-roll, so the ask comes from him.

## Picking B-roll moments

- **Outfit shots: posing, not talking.** Pick moments where he shows the outfit off to camera: arms out, a turn, a leg lift to show the shoes, a thumbs up, a proud smile. Skip the frames where he explains the clothes.
- **Audio can't find these moments.** B-roll clips often record no usable sound (J520's outfit clips read as silence while he was talking), so silence detection is not proof. Look: `contact-sheet.mjs <clip> --count 18 --cols 9` for a dense sheet, then check the first and last frame of each chosen cut with `--at`.
- **Check the packaging.** Unboxing clips can show the old black-and-gold box (J520's `BoxOpen` showed it for its first ~20 s). Note the clean ranges on the contact sheet and stay inside them.
- **Items to camera** (holding up the sweater, belt, blazer) are fine even if he's mid-sentence, because B-roll is silent. Keep them short and prefer frames where his mouth is closed.
- No transitions beyond hard cuts, match cuts and motivated movement cuts. No spins, glitches, zooms-through or wipes.

## Light and color

- **Natural, soft, slightly warm daylight**, or warm practical interior light (bar lamps, tungsten) for evening scenes.
- **No golden-hour look in AI-generated shots** (low sun, orange haze, sun flare, long glowing shadows). This is a hard brand rejection.
- Skin looks natural. No heavy teal-orange grades, no crushed blacks, no filters, no vignettes or film-grain effects.
- Keep the box's sage green true. It's a brand color.

## Talent and expression

- Real-looking men. No fitness-model physiques, no "male model" posing.
- **AI-generated people never smile with teeth showing.** Use a relaxed closed-mouth smile, a smirk or a neutral confident look.
- **Real footage is different:** a real creator smiling, proud of his outfit, is welcome and often the best B-roll moment. The no-smile rule applies to AI-generated shots only.
- Women may appear as partners/dates in lifestyle scenes; the man and his outfit stay the subject.

## AI-generated footage checklist

Generating AI shots (models, prompts, costs, the full checklist): `ai-shots.md`.

Reject or regenerate when you see:
- golden-hour lighting or a sunset-orange cast;
- a toothy smile;
- warped hands, garbled text, a wrong logo on the box (must be the current STATELY wordmark), or an extra or melted garment detail;
- plastic, overly perfect skin or uncanny symmetry;
- a generic stock-photo look (catalog background, staged product pile). The rejected ads looked like this.

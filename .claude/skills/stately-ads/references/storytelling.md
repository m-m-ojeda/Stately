# Storytelling

## The promise every ad carries

**A real stylist picks premium-brand outfits for you, and they show up at your door, so you look sharp (and dress your age) without shopping.**

The mechanism beats, in some order, appear in almost every Stately ad:
1. **The problem:** a stale wardrobe, dressing too young or too sloppy, no time, a bad fit, or no idea where to start.
2. **The quiz:** "I took a quiz" (laptop/phone screen recording of the style quiz).
3. **The stylist:** "a real stylist picked it", "even told them the patterns I don't like".
4. **The box:** the green Stately box at the door, then the unboxing (hands, tissue, folded pieces, premium brand labels).
5. **The result:** the outfit worn in a real-life moment (date, office, dinner, airport, kids' game).
6. **The endcard:** the quiz CTA, with or without the offer, as the brief says.

## Hooks (first 2 seconds)

The hook is text on screen **from frame 1**, plus a visual that moves. Hook families that worked for Stately:

| Family | Examples from our ads | Best for |
|---|---|---|
| **Age reframe** | "I turned 55 this year. So I started dressing *like it*." / "The goal at 40 isn't to look 25" / "Maturing is realizing dressing my age is sexy" | Executive, Casualist (35+) |
| **Identity brag** | "How I became the best dressed lawyer in my building" | Executive, Perfect Fit Finder |
| **Call-out / permission** | "Dad 'fits don't have to suck." | Casualist, Effort Minimizer |
| **Overheard question** | "bro, you keep posting new fits. how do you even have time to shop?" → "I don't" | Effort Minimizer, Dating Dude |
| **Result first** | "My dating app inbox changed: …" | Dating Dude |
| **Outfit roll** | "What I wore to business dinners this month" | Executive |
| **Contrast** | "Stiff at the office / Sloppy at the bar" → "Stately gets you outfits that work for both." | Executive, Casualist |
| **Listicle / teach** | "Let's talk about date outfits!" → "1. casual date" | Dating Dude |
| **Context title** | "Airport Style, Refined" | Executive, Perfect Fit Finder |

Hook rules:
- 4–10 words, one idea, no brand name in the hook (the brand lands later).
- Speak the persona's own words (`client-personas.md`). Never use what they hate (hustle-bro, alpha, flexing).
- The first shot already shows the person or the outfit. No logo opener, no black frames.

## Story structures

### 1. Before / After match cut (top performer: Stately Ad, J160)
Same guy, same place, sloppy → sharp on a hard cut (or a jacket-flip/stair-step transition). Repeat it in 3–5 everyday locations. One persistent hook line. Optionally insert the box/unboxing between "before" and "after". Endcard.
*Pacing:* 0.6–1.5 s per beat; the cut lands on movement.

### 2. Creator testimonial, "I don't shop" (J300)
Overheard-question hook → "I don't." → quiz on laptop → stylist preferences screen → box on porch → unboxing with labels → try-on → endcard. Phrase captions.

### 3. Identity brag (J304)
Native label hook for the whole first shot (mirror/elevator selfie) → outfit transitions → box arrives at the door → unboxing reaction → mirror check → holds box to camera → endcard.

### 4. Age reframe statement (top performer: Stately Ad 2, J165)
Branded. Faceless detail shots of a confident man in a refined setting (cabin, bar, dinner) with a two-line statement, IvyOra emphasis on the turn ("*like it*"). Cut to a top-down flat lay or suitcase of the outfit with the value line ("Get *stylist-picked outfits* delivered to your door…"). Short: 10–15 s.

### 5. Outfit roll (J430)
One locked frame (a doorway), the man walks in with a new outfit every 0.6–0.8 s; one line of text. Then top-down hands packing the box with the value line, then closed box with the quiz line. Endcard.

### 6. Contrast split (J484)
Branded. Hook headline + sub ("For Your 9-5pm / And Your 5-9pm") → split screen of the two failures ("Stiff / Sloppy") → "Stately gets you outfits that work for both." → unboxing → "Monthly outfits delivered right to your door." → lifestyle hero → endcard.

### 7. Listicle / education (top performer: Stately Ad 3; J480)
Creator to camera, energetic. Title card → numbered sections (`native-title`) → hold items to camera → wear them → "Try Stately for yourself." Long (45–65 s) but each section is its own mini hook. Phrase captions throughout.

### 8. Talking-head story with B-roll (J520)
Native. The creator talks to camera (car, couch, kitchen) and tells the whole story: hook line → the problem → "check out Stately" → quiz → box → wearing it → "Take your style quiz today." His voice runs the whole ad; B-roll covers it from the brand mention on: the site or quiz on his phone, the box opening, items to camera, clothes on the bed, then him posing in each outfit. Fast B-roll (0.7–1.2 s) on the music after the reveal; the CTA line back on his face. Build it with `build-cut.mjs` (`timeline-spec.md`, "cut.json"). Pacing and shot picks: `shots-and-visual-style.md`.

## Writing on-screen copy

- Copy, claims and offers come from the script in the brief. If the script has no on-screen text, derive it from the voiceover, not from your own ideas. For brand voice and to fact-check claims, see `website.md`.
- Use brand language: "stylist-picked outfits", "delivered to your door", "a real stylist", "premium brand pieces", "dress your age", "dressing sharp", "style quiz", "bonus outfit in your first two boxes" (only if the brief's offer says so).
- Avoid: "cheap", "deal of the year", hype superlatives, fake urgency, "alpha", "boss", fashion jargon.
- The endcard says "Take the style quiz". Don't repeat the CTA as on-screen text unless the script asks.

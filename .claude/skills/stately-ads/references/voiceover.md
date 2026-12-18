# AI voiceover (ElevenLabs)

Voiceover for Stately ads is generated with the **ElevenLabs connector** (`creative_*` tools). The script comes from the brief, word for word; the voice comes from the editor.

## Before you start

- **The connector:** "Elevenlabs MCP". It has `creative_list_voices`, `creative_generate_speech`, `creative_get_generations` and `account_get_usage`. Its agent tools (`agents_*`) are for phone agents and are not used here.
- **Credits:** about **65 credits for a 10 s line** with `eleven_v4` (quoted 2026-12-15, with the connector's 50% launch discount); the plan has 600,000 a month. Cheap, but still logged (see **Credit ledger** in `ai-shots.md`).
- **The script is the brief's.** Never write, shorten or "improve" VO copy yourself; check its claims against `website.md` like any other copy (non-negotiable 9).

## The editor picks the voice, before anything is generated

Never generate a take until the editor has picked a voice. Each voice has a **preview link** (`preview_url` from `creative_list_voices`, a short mp3 that plays in the browser), so the editor can listen first.

1. **Show the shortlist below as a table with the preview links**, in your message, so the links are clickable. Recommend 2–3 for the ad's persona and mode, and say why in a few words.
2. **Ask** which voice, with `AskUserQuestion` when it is available, quoting the cost of the take (`creative_generate_speech` with `estimate_only: true`).
3. **Offer the sample option** when the previews aren't enough: the actual script read by 2–3 candidates, one take each, at the quoted cost each. The editor listens and picks.
4. **A voice outside the shortlist:** search with `creative_list_voices` (`languages: ["en"]`, plus `gender`, `age`, `use_cases`, `descriptives`), and show the results the same way, with their preview links.

Preview links on `storage.googleapis.com` are permanent. The ones on `api.us.elevenlabs.io` carry a timestamp and may expire: if one fails, search the voice by name with `creative_list_voices` for a fresh link.

### Stately voice shortlist

American male voices that sound like a trusted friend, not an announcer (the brand sells "trust beats hype"). Checked 2026-12-15.

| Voice | Sounds like | Fits | Preview | voice_id |
|---|---|---|---|---|
| **Easton** | Late 30s, calm, gentle, authentic; soft sell | The Casualist, The Effort Minimizer; Branded default | [listen](https://storage.googleapis.com/eleven-public-prod/database/workspace/78c62d256e4c42e0a69510b87e3d4014/voices/CJwaa6QLx3f9LXu0uBeq/9a1f022b-8418-4fda-a657-f8e258c5dc78.mp3) | `CJwaa6QLx3f9LXu0uBeq` |
| **Christian** | Warm, charismatic, rich tone with a slight rasp; premium brand reads | The Executive, Branded | [listen](https://storage.googleapis.com/eleven-public-prod/database/workspace/aedf3a19313444639b88407d4b1a6479/voices/VcxG3gS9LOeusVhjV6fs/cdEvk65Z3u7pPEafS9m9.mp3) | `VcxG3gS9LOeusVhjV6fs` |
| **Mike W** | Mid 40s, confident, smooth | The Executive | [listen](https://storage.googleapis.com/eleven-public-prod/database/workspace/4ec2262c46fd406bb46ee535a1e53a92/voices/PeBp0Rr6ERdGp7q7ZHZI/5eddc146-2f39-4a0e-ab0a-fc39e982fb78.mp3) | `PeBp0Rr6ERdGp7q7ZHZI` |
| **JP** | Older, steady, deliberate, laid-back authority | The Executive (50+) | [listen](https://api.us.elevenlabs.io/v1/voices/V8xfa4oJ6gPSz4yfnJns/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiJjMGIyODMzYTA1YjY0Y2NjYmZkMWNhNjkxYTBlNmYzOSIsImZpbGVuYW1lIjoiNWY2NzlhYzYtMmQ3MC00MjFmLWFlMjktNTIwMTYxNjcyOWRiLm1wMyIsInRpbWVzdGFtcCI6MTc5NzM3MjAwMDAwMDAwMH0%3D) | `V8xfa4oJ6gPSz4yfnJns` |
| **Nick** | Late 30s, casual but professional | The Casualist, The Perfect Fit Finder | [listen](https://storage.googleapis.com/eleven-public-prod/database/user/iXVaLQANKTW96rBJDGA3G3G9TkW2/voices/xKhbyU7E3bC6T89Kn26c/kgi6fsLZLXU0krFxiBrl.mp3) | `xKhbyU7E3bC6T89Kn26c` |
| **Rob** | Grounded, conversational, a real person talking to you | Native/UGC, TikTok | [listen](https://api.us.elevenlabs.io/v1/voices/Cz0K1kOv9tD8l0b5Qu53/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI3YmRkNjlkOWU1ODE0ODFhOGVhNTIxNjQ5MzI3MWY4MSIsImZpbGVuYW1lIjoiZFFGNFBFelRpTmtEZ1d0SDJFUXAubXAzIiwidGltZXN0YW1wIjoxNzk3MzcyMDAwMDAwMDAwfQ%3D%3D) | `Cz0K1kOv9tD8l0b5Qu53` |
| **Josh** | Young, friendly, approachable | The Dating Dude, The Perfect Fit Finder | [listen](https://storage.googleapis.com/eleven-public-prod/database/user/FRG9eBYz8ogKLVm7y3tLhgw1gv13/voices/ZoiZ8fuDWInAcwPXaVeq/9EwzECjtvTDxjoH3F7fg.mp3) | `ZoiZ8fuDWInAcwPXaVeq` |

**Rejected for Stately:** radio-announcer and hard-sell voices (e.g. "Jacob L. – Energetic Radio & Promo"), automotive-spot narrators, and voices whose description promises stumbles or gibberish. When the editor approves a new voice for an ad, add it to this table with its preview link.

### The menu

> **VO for J540_PorchCoffee** (The Casualist, Branded, 11 s script). Cost: about 65 credits per take; balance 586,000.
>
> | Voice | | Preview |
> |---|---|---|
> | Easton (recommended: calm, soft sell, the Casualist's age) | | [listen](…) |
> | Nick (casual, late 30s) | | [listen](…) |
> | Christian (warmer, more premium) | | [listen](…) |
>
> Which voice? Or: the script read by all three, 195 credits, so you can compare.

## Generate

- **Model:** `eleven_v4` by default (it takes inline direction tags such as `[calm]`, `[warmly]`; read `creative_get_model_guide` before using them). `eleven_multilingual_v2` is the fallback if v4 misreads a word.
- **One take per request:** pass `generations_count: 1` (the tool defaults to 2). More takes only when the editor asks.
- **The prompt is the script only,** exactly as in the brief. Save it first as `ai/prompts/vo_<voice>_<take>.txt`.
- **Keep one flow per ad:** pass the `flow_id` of the first generation to the next ones, so every take sits in one ElevenLabs flow the editor can open.
- **Don't retry on your own.** A new take is a new request: ask again.

## Bring it in: `vo-fetch.mjs`

Get the take's `full_res_url` with `creative_get_generations` (flow_id + generation id), then:

```bash
node .claude/skills/stately-ads/scripts/vo-fetch.mjs projects/<ad> "<full_res_url>" vo_easton_1 \
  --voice CJwaa6QLx3f9LXu0uBeq --voice-name Easton --model eleven_v4 --job <generation-id> \
  --text-file projects/<ad>/ai/prompts/vo_easton_1.txt --credits 65 [--balance n] [--note "..."]
```

It saves the take to `audio/<name>.mp3`, measures length, loudness, true peak and the silence before and after the speech, logs a `voiceover` record in `ai/ai-log.json` and a row in `usage/credits.csv` (once per job), and prints the `voiceover` line for the timeline. A local file works in place of the URL. It refuses to overwrite a take without `--force`.

**Names:** `vo_<voice>_<take>`, e.g. `vo_easton_1`, `vo_nick_1`.

## Review and edit

- **Listen.** You can't hear it: the editor must. Ask them to check pronunciation (brand name "Stately", prices, codes), pacing and tone, then set `status` to `approved` or `rejected` in `ai/ai-log.json`.
- **Pronunciation fixes:** spell it the way it should sound in the prompt (e.g. a code read letter by letter: "S-T-Y-L-E 20"), or use a pronunciation dictionary (`agents_create_pronunciation_dictionary`) for a word that comes up in every ad.
- **Timeline:** `"voiceover": { "src": "audio/vo_easton_1.mp3", "in": <speechStart − 0.1>, "start": 0.2, "gainDb": 0 }` and `"duck": true` on the music (see `timeline-spec.md`). The render brings the mix to −14 LUFS; ElevenLabs takes arrive at about −19.
- **Captions:** in Native mode, transcribe the take for word timings with `transcribe.mjs` like any other voice.

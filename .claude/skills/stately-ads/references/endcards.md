# Endcards

Every video ends on the current Stately endcard. It lives in Air, so the team can update it there:

**Board:** [Stately End Cards – Current](https://app.air.inc/b/stately-end-cards-current-7aa94bb8-7117-4ced-8a13-bc304a59ea1e) (board id `7aa94bb8-7117-4ced-8a13-bc304a59ea1e`)

| Version | Sub-board | `endcard` in `timeline.json` | On screen (Dec 23, 2026) |
|---|---|---|---|
| **With offer** | With Offer | `"offer"` | Wordmark, "GET $200 IN BONUS CLOTHES", "TAKE THE STYLE QUIZ" |
| **No offer** | No Offer | `"no-offer"` | Wordmark, "TAKE THE STYLE QUIZ" |

Each version comes in 9x16, 4x5 and 1x1 (we use 9x16 and 4x5). They are about 2 s long and silent.

## Which one

The brief says it: **With offer** or **No offer**. If it doesn't, ask the editor before building the timeline. Never pick one for them, not even when the script mentions an offer.

With offer: the offer in the script or on screen must be the same as the one on the endcard. If they differ, tell the editor.

## Get it from Air

Do this for every new ad, so it carries the current version. The editor's choice is the go-ahead: there is no need to confirm this download.

1. List the board with `list_nested_assets`. Tell the versions apart by the offer line in each file's name and thumbnail, or list the sub-board (`list_boards` with `parentBoardId`, then `list_assets`). Don't rely on ids or exact file names from an earlier ad: they change when the team updates the endcard.
2. For each format of the ad, get `get_asset_download_url` and download the file with that exact name:
   ```
   curl -f -o projects/<ad>/endcard/offer-9x16.mp4 "<url>"
   curl -f -o projects/<ad>/endcard/offer-4x5.mp4 "<url>"
   ```
   Use `no-offer-9x16.mp4` and `no-offer-4x5.mp4` for the other version.
3. Set `"endcard": "offer"` or `"no-offer"` in `timeline.json` (or `cut.json`). The scripts pick the file for each format, and stop if it is missing.
4. Look at the endcard in the review sheet: right version, right offer.

The files stay in the project folder and out of git.

## The old endcard

`assets/endcards/` holds the previous endcard ("GET A BONUS OUTFIT IN YOUR FIRST TWO BOXES"). It is kept as a backup and **no longer used**. `"endcard": "default"` stops with an error: older ads that still have it need the editor to choose a version before they render again. `"legacy"` renders the old one, only if the editor asks for it.

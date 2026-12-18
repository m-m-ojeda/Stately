# Setup for editors

Everything an editor installs once to make Stately ads with Claude. Windows, PowerShell commands.

## 1. Base software

| # | What | How |
|---|---|---|
| 1 | **Claude app** (Code tab), signed in to your account | Download from claude.ai/download |
| 2 | **Git** | `winget install Git.Git` |
| 3 | **Node.js** 18+ | `winget install OpenJS.NodeJS.LTS` |
| 4 | **FFmpeg**, *full* build (it includes Whisper for transcription) | `winget install Gyan.FFmpeg` |
| 5 | **Google Chrome** (HyperFrames uses it) | Skip it if you already have it |

Close and reopen the terminal, then check:

```powershell
node -v; ffmpeg -version | Select-Object -First 1; ffmpeg -hide_banner -filters | findstr whisper
```

You should see a Node version, an FFmpeg version and a line with `whisper`. If `whisper` is missing, you have the *essentials* build. Install the *full* one (`Gyan.FFmpeg`).

**HyperFrames needs no install.** The scripts download it on first use. It only needs Chrome.

## 2. Get the repo

```powershell
git clone https://github.com/m-m-ojeda/Stately.git
```

Get the latest changes later with `git pull`. Once the repo is private, you need a GitHub account added as a collaborator.

## 3. Fonts

Open `.claude\skills\stately-ads\assets\fonts\`, select every `.ttf`, then right-click and choose **Install for all users**. Install them for all users, or After Effects may not find them.

The IvyOra license covers the team only. Do not share these files outside Stately.

## 4. Transcription model (once, ~148 MB)

It lets Claude pick the best talking-head takes. Run this from the `Stately` folder:

```powershell
New-Item -ItemType Directory -Force .claude\skills\stately-ads\tools\whisper; curl.exe -L -o .claude\skills\stately-ads\tools\whisper\ggml-base.en.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin
```

## 5. Adobe (as needed)

- **Premiere Pro**, to open the XML handoffs.
- **After Effects 2026**, only to work on the text in After Effects.

## 6. Connectors in Claude

Add them in Claude under **Settings → Connectors**. Each editor signs in with their own account.

| Connector | For | Note |
|---|---|---|
| **Air** | Downloading footage and photos from boards | Needs access to the Stately workspace. Everyone needs it |
| **Figma** | Static ads | Needs edit access to the **Designs** team. Everyone needs it |
| **Higgsfield MCP** | AI shots | The full connector, **not** "Higgsfield AI" (read-only). Uses your account's credits |
| **ElevenLabs** | AI voiceover | Uses your account's credits |

## 7. Test

Open the `Stately` folder in the Claude Code tab and type *"Make a new ad"*. Claude should ask whether it is a **static** or a **video** ad. That means the `stately-ads` skill is loaded.

To start a real ad, copy a template from [AD_REQUEST_TEMPLATES.md](AD_REQUEST_TEMPLATES.md), fill it in and paste it.

## Rules

- Footage, music and exports never go to git (`.gitignore` excludes them).
- `BrandAssets/` is read-only.
- Write everything in English: files, copy, notes, commits.

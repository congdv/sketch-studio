# Work in your own video folder

Install Sketch Studio once. Each video folder can contain multiple projects and has its own component library, recordings, voice profiles, exports and most recently opened project.

## Create or connect a folder

From the Sketch Studio installation, after `npm run setup`, run the following. Replace the example path with your own. Relative paths start at the installation. Quote paths with spaces.

```sh
npm run studio -- init "../My Videos"
```

Open **My Videos** in Codex or Claude Code. Try `$make-video Explain the phases of the moon in three scenes` in Codex, or `/make-video Explain the phases of the moon in three scenes` in Claude Code. The assistant can create and check projects without starting the web editor.

To review the result, run this in **My Videos** and open the printed localhost URL.

```sh
node .sketch-studio/run.mjs dev
```

Choose the project from the top-left menu. Browser changes save into this folder and agent edits appear live. Wait for **Saved** before switching between manual and agent edits. The tab title shows the workspace folder name.

## Commands in the video folder

```sh
node .sketch-studio/run.mjs help
node .sketch-studio/run.mjs projects
node .sketch-studio/run.mjs components
node .sketch-studio/run.mjs create .studio-media/drafts/rain.json
node .sketch-studio/run.mjs check "Rain Cycle"
node .sketch-studio/run.mjs frame "Rain Cycle" --scene all
```

The last three commands assume that you have a [JSON draft](chat-prompt.md) named `rain.json` with the project name “Rain Cycle”. Paths for drafts and relative `--out` arguments resolve from the workspace folder. The local guide in `.sketch-studio/agent-workflow.md` covers revisions.

Run a server per workspace when working side by side. Use each server's printed address. For local voice generation pass that address to `voice` with `--url`, for example `node .sketch-studio/run.mjs voice "Rain Cycle" --url http://localhost:5174`. Studio checks that the server matches the workspace before generating audio.

## What lives where

| Location | Contents |
| --- | --- |
| Application checkout | Source, dependencies, FFmpeg, fonts, optional Python installation and shared `.env.local` configuration |
| `studio-data/` | Saved projects, components, selection and voice settings |
| `.studio-media/` | Drafts, audio, rendered frames, exports, publishing kits and retrospectives |
| `.sketch-studio/` | Generated launcher pointing to the installation and local reference guides |
| `.agents/skills/` and `.claude/skills/` | Workspace copies of the four skills |

Initialization creates missing instruction files, preserves existing local instructions and custom skills, and appends local ignore rules to `.gitignore`. Ignore rules cannot untrack files already in Git. Keep your private content out of public repositories. Only initialize folders you trust.

## Move, back up or update

- **Existing work in the checkout** continues to open with `npm run dev`. Nothing is migrated automatically. To move it, stop Studio, copy both `studio-data/` and `.studio-media/` into a fresh folder and initialize that folder. Verify the copy before removing originals. Avoid merging unrelated folders by hand.
- **Backups** should include both data folders and any custom skills or instructions. Show hidden files to see the media directory.
- **After an update or moving the installation**, rerun `npm run studio -- init "<workspace path>"` from the installation. This refreshes the launcher, generated guides and unmodified managed skills. A moved workspace on the same machine can use the same application installation.
- **On another computer**, install Studio there and run the same initialization command against the copied folder. Configure credentials in the installation separately.

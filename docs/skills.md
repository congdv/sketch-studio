# Studio skills for Codex and Claude Code

For a separate video folder, follow the [workspace guide](workspaces.md). Initializing or refreshing that folder installs both sets of skills and adapts commands to the workspace. The rest of this section covers installation **inside the application checkout**.

Install Studio with `npm run setup`. This installs the four skills in the current checkout for both assistants. It also creates `AGENTS.md` and `CLAUDE.md` when absent. Existing instructions stay in place.

Already set up? From the repository root run one command.

| Install or update | Command |
| --- | --- |
| Both assistants | `npm run skills` |
| Codex only | `npm run skills -- codex` |
| Claude Code only | `npm run skills -- claude` |

Open the checkout in your assistant. If it was already open, start a new session. In Codex type `$make-video`. In Claude Code type `/make-video`. The skills use Studio's project files and CLI, so keep the assistant in this checkout. Start `npm run dev` in a separate terminal to watch changes, use voice generation or export a video.

## Try a production workflow

1. [Make a video](../skills/make-video/SKILL.md) — `$make-video Create a 30-second video called Rain Cycle for middle school students. Use drawings and narration text only.`
2. [Review it](../skills/review-video/SKILL.md) — `$review-video Check Rain Cycle for factual errors, hard-to-read labels and mistimed reveals. Report issues before editing.`
3. Play the project in Studio. Adjust the scene or component you want to change. When ready, use **Export → Make my Short**.
4. [Prepare publishing files](../skills/publish-video/SKILL.md) — `$publish-video Prepare a thumbnail and description for Rain Cycle. Include an SRT if the project has timed captions.` This prepares local files and leaves posting to you.
5. [Review the process](../skills/video-retro/SKILL.md) — `$video-retro Compare the first draft of Rain Cycle with my feedback. Suggest two improvements for my next video.`

Use the same examples with a slash instead of a dollar sign in Claude Code. A project ID works when titles overlap. Find it with `node .sketch-studio/run.mjs projects` in a video folder or `npm run studio -- projects` in the checkout.

## Local copies and privacy

The shared source lives under `skills/`. Installation copies only the four named skill instructions into [Codex's project directory](https://developers.openai.com/codex/skills/) at `.agents/skills/` and [Claude Code's project directory](https://code.claude.com/docs/en/skills) at `.claude/skills/`. It needs no global installation, account credentials or access to project data.

Rerun the installer after pulling new versions. It updates only copies that still match their installation checksum. Existing custom folders, edited copies and linked directories stay in place. To adopt a public version in a conflicting location, move your custom folder somewhere safe first and rerun the installer. To uninstall, remove only the managed skill folders marked with `.studio-sha256`. Running setup again reinstalls missing skills.

Keep personal instructions in your local `AGENTS.md` or `CLAUDE.md` and private retrospectives in `.studio-media/retrospectives/`. Git ignores these paths in this repository. The installer never copies them back into `skills/`. When using an AI assistant, project context may be sent to its provider. Share only the material needed for the task.

[Return to the setup guide](../README.md) · [How agents edit and verify projects](agent-workflow.md)

# Sketch Studio

Describe a video to **Codex, ChatGPT or Claude**. Get an editable project with scenes, hand-drawn artwork, captions, animation and a narration script. Open Studio in your browser to check the result, fine-tune a scene or component, add audio and export an MP4.

**[Watch the 81-second Short ↗](https://www.youtube.com/shorts/ejxbYPASz1A)** · [Explore the scene breakdown](docs/example.md) · [More from Sketch Me How](https://www.youtube.com/@SketchMeHow/shorts)

[![Sketch Studio editing The Northern Three, with the map, scene inspector and caption timeline visible. Click to watch the Short on YouTube.](docs/screenshots/editor.png)](https://www.youtube.com/shorts/ejxbYPASz1A)

*The Northern Three*, scene 4 of 7 in [Why Canada Has 10 Provinces and 3 Territories](https://www.youtube.com/shorts/ejxbYPASz1A).

## Start here

Install [Node.js 24](https://nodejs.org/en/download) with npm and [Git](https://git-scm.com/downloads). Open Terminal or PowerShell and run these commands one at a time.

```sh
git clone https://github.com/congdv/sketch-studio.git
cd sketch-studio
npm run setup
npm run studio -- init "../My Videos"
cd "../My Videos"
node .sketch-studio/run.mjs dev
```

Setup downloads the editor dependencies and FFmpeg. Press **Enter** at the voice prompt to skip local voice cloning. The editor works without an AI account. You can still record, import audio and export videos. Setup refreshes `node_modules` using `npm ci`, so stop a running server before rerunning it.

Open **My Videos** in Codex or Claude Code. Open the localhost link printed in the terminal to review changes. Stop the editor with **Ctrl+C**. Next time, run just `node .sketch-studio/run.mjs dev` from that video folder.

Use any new or existing folder in place of `../My Videos`. One Studio installation can serve several independent workspaces. Keep the installation on disk. To continue working inside the application checkout, use `npm run dev` there as before. [Workspace guide](docs/workspaces.md)

## Create your first video with AI

### Work directly in the project folder

Workspace initialization installs four skills for both assistants. Open the video folder in a new assistant session to discover them.

| Task | Codex | Claude Code |
| --- | --- | --- |
| Build a video from a topic | `$make-video` | `/make-video` |
| Check facts, drawings and export readiness | `$review-video` | `/review-video` |
| Prepare files for manual publishing | `$publish-video` | `/publish-video` |
| Learn from revisions and feedback | `$video-retro` | `/video-retro` |

Try this in Codex, or replace `$make-video` with `/make-video` in Claude Code.

> $make-video Make a 30-second explainer about how rain forms. Use three scenes with editable drawings, captions and narration text. Save it in Studio, check the project and show me the preview frames.

Pick the new project from the top-left menu in Studio. Press **Play all**. For the next revision, try *“In scene 2 only, make the cloud larger and delay the first raindrop by half a second.”* Saved changes appear in the open editor.

[Skill installation and examples](docs/skills.md) · [Agent workflow and scene editing guide](docs/agent-workflow.md)

### Use ChatGPT or Claude in a browser

In Studio, open **AI → Copy prompt**. Paste it into your chat, add your topic, then paste the JSON reply back into Studio and click **Create new project**. Each import creates a separate project. The assistant needs no filesystem access. [View the prompt](docs/chat-prompt.md).

### Generate inside Studio

With a signed-in Codex or Claude Code CLI, choose **New lesson with AI** in the project menu. Select **ChatGPT** (via Codex) or **Claude Code**, enter the topic and choose **Write script**. Review the words, then choose **Sketch it** to draw all scenes. Prompts and drawing context go to the selected provider.

### Review and customize

Select a scene in the timeline to change a caption, position a drawing or adjust its timing. Select **Edit component** to change a single placed copy. Use **Voice** for narration and **Export → Make my Short** for a local MP4. You can also start manually with **Pen** or **Shape**.

## Optional local voice cloning

In the application checkout, install Python **3.11 or 3.12** with `venv` and pip. Allow several GB for packages and model files. Answer **y** during setup or run the following from the application checkout.

```sh
npm run setup -- --f5
```

Restart the editor from your video workspace.

Setup creates an ignored `.venv-f5` folder and installs PyTorch, torchaudio and F5-TTS there. Studio finds it automatically. The import check can take a minute. The first generation downloads model weights, so keep an internet connection available.

1. Select **Voice** and enter a short script.
2. In **Voice setup**, record a short reference for your chosen rhythm or add an audio clip. Enter the exact words you recorded.
3. Choose **Make voice**, preview the result and select **Use in scene**.

![Voice editor with a sample script and reference recording controls](docs/screenshots/voice.png)

Use only voices you have permission to use. [F5-TTS licenses its pretrained models under CC BY-NC](https://github.com/SWivid/F5-TTS#license). Check the model terms before commercial use.

Already have F5-TTS installed? Set `F5_TTS_PYTHON` to the full path of its Python executable in `.env.local`. Setup checks this environment without installing packages into it. This setting takes precedence over the managed environment. For GPU-specific installations, follow the [upstream instructions](https://github.com/SWivid/F5-TTS#installation).

## Check your installation

Run `npm run doctor` in the application checkout. It checks Node, editor packages and FFmpeg. Optional features can stay disabled. The checks do not generate speech, validate API keys or sign you in.

| Problem | What to try |
| --- | --- |
| Terminal cannot find npm | Install Node.js 24 and reopen the terminal. |
| Dependencies or FFmpeg missing | Check your connection and rerun `npm run setup -- --no-f5`. This also skips prompts for automated installs. |
| Python or venv unavailable | Install Python 3.11 or 3.12 with venv support, then rerun setup with `--f5`. On Linux, install the matching Python venv package. |
| Voice setup failed | The editor still works if its installation completed. Check the Python error above the failure. For an incomplete environment, move `.venv-f5` aside and retry. |
| A setting did not take effect | Restart the server after changing `.env.local`. |

## Other optional tools

- **Cloud narration** uses `OPENAI_API_KEY`. In the application checkout, copy [the example settings](.env.example) to `.env.local` if you do not already have one, uncomment the setting and add your key. Provider charges may apply.
- **Manual publishing** uses `node .sketch-studio/run.mjs thumbnail <project>` and `node .sketch-studio/run.mjs srt <project>` to generate a PNG thumbnail and SRT captions locally. Replace `<project>` with a project ID from `node .sketch-studio/run.mjs projects`.

## Your files

Back up both `studio-data/` (projects, components and voice settings) and `.studio-media/` (recordings and exports). Keep these folders and `.env.local` out of Git. Keep the server private because it can access local files and command-line tools. The static build alone lacks the storage and export APIs. The page requests Nunito from Google Fonts.

## Development and license

Sketch Studio is [MIT licensed](LICENSE). You can build and run it for free, including for commercial work. See [licensing](docs/licensing.md) and [contributing](CONTRIBUTING.md). Third-party dependencies retain their own licenses. The bundled Gaegu fonts use the [SIL Open Font License](public/fonts/OFL.txt). The sound effects are [synthesized locally](public/sounds/README.md).

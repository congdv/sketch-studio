# Sketch Studio

Draw a scene, animate each stroke, add narration and music, and export an MP4. Sketch Studio runs in your browser and saves your work on your computer.

![Sketch Studio editing a rain lesson with the scene inspector and timeline](docs/screenshots/editor.png)

## Start here

Install [Node.js 24](https://nodejs.org/en/download) with npm and [Git](https://git-scm.com/downloads). Open Terminal or PowerShell and run these commands one at a time.

```sh
git clone --branch dev https://github.com/congdv/sketch-studio.git
cd sketch-studio
npm run setup
npm run dev
```

Setup downloads the editor dependencies and FFmpeg. Press **Enter** at the voice prompt to skip Python and AI entirely. You can still record, import audio and export videos. Setup refreshes `node_modules` using `npm ci`, so stop a running server before rerunning it.

Open the localhost link printed in the terminal. Leave that window open while editing. Stop the server with **Ctrl+C**. Next time, open a terminal in the project folder and run just `npm run dev`.

**Try your first scene.** Choose **Pen**, sketch a shape and add a caption in the right panel. Click **Play all** to preview the animation. Choose **Export → Make my Short** to render locally.

## Optional local voice cloning

Install Python **3.11 or 3.12** with `venv` and pip. Allow several GB for packages and model files. Answer **y** during setup or run the following from the project folder.

```sh
npm run setup -- --f5
npm run dev
```

Setup creates an ignored `.venv-f5` folder and installs PyTorch, torchaudio and F5-TTS there. Studio finds it automatically. The import check can take a minute. The first generation downloads model weights, so keep an internet connection available.

1. Select **Voice** and enter a short script.
2. In **Voice setup**, record a short reference for your chosen rhythm or add an audio clip. Enter the exact words you recorded.
3. Choose **Make voice**, preview the result and select **Use in scene**.

![Voice editor with a sample script and reference recording controls](docs/screenshots/voice.png)

Use only voices you have permission to use. [F5-TTS licenses its pretrained models under CC BY-NC](https://github.com/SWivid/F5-TTS#license). Check the model terms before commercial use.

Already have F5-TTS installed? Set `F5_TTS_PYTHON` to the full path of its Python executable in `.env.local`. Setup checks this environment without installing packages into it. This setting takes precedence over the managed environment. For GPU-specific installations, follow the [upstream instructions](https://github.com/SWivid/F5-TTS#installation).

## Check your installation

Run `npm run doctor` in the project folder. It checks Node, editor packages and FFmpeg. Optional features can stay disabled. The checks do not generate speech, validate API keys or sign you in.

| Problem | What to try |
| --- | --- |
| Terminal cannot find npm | Install Node.js 24 and reopen the terminal. |
| Dependencies or FFmpeg missing | Check your connection and rerun `npm run setup -- --no-f5`. This also skips prompts for automated installs. |
| Python or venv unavailable | Install Python 3.11 or 3.12 with venv support, then rerun setup with `--f5`. On Linux, install the matching Python venv package. |
| Voice setup failed | The editor still works if its installation completed. Check the Python error above the failure. For an incomplete environment, move `.venv-f5` aside and retry. |
| A setting did not take effect | Restart the server after changing `.env.local`. |

## Other optional tools

- **AI drawing** uses a signed-in Codex or Claude Code CLI on your PATH. Prompts and drawing context go to the selected provider.
- **Cloud narration** uses `OPENAI_API_KEY`. Copy [the example settings](.env.example) to `.env.local` if you do not already have one, uncomment the setting and add your key. Provider charges may apply.
- **Manual publishing** uses `npm run studio -- thumbnail <project>` and `npm run studio -- srt <project>` to generate a PNG thumbnail and SRT captions locally. Replace `<project>` with a project ID from `npm run studio -- projects`.

## Your files

Back up both `studio-data/` (projects, components and voice settings) and `.studio-media/` (recordings and exports). Keep these folders and `.env.local` out of Git. Keep the server private because it can access local files and command-line tools. The static build alone lacks the storage and export APIs. The page requests Nunito from Google Fonts.

## Development and license

Sketch Studio is [MIT licensed](LICENSE). You can build and run it for free, including for commercial work. See [licensing](docs/licensing.md) and [contributing](CONTRIBUTING.md). Third-party dependencies retain their own licenses. The bundled Gaegu fonts use the [SIL Open Font License](public/fonts/OFL.txt). The sound effects are [synthesized locally](public/sounds/README.md).

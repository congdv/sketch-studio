# Sketch Studio

Make hand-drawn animated explainers in a local browser editor. Build scenes from sketches, time each stroke, add narration and music, and export a 1080 × 1920 MP4.

**Open source under the [MIT License](LICENSE).** You can build and run Sketch Studio for free, including for commercial work. See [Licensing](docs/licensing.md) for redistribution, branding and plans for official downloads.

## Run locally

Use Node.js 24 and npm. Installation downloads FFmpeg for audio and video processing.

```sh
npm ci
npm run dev
```

Open the localhost address printed by Vite. Keep the server private. It has access to local files and optional command-line tools. The static build alone lacks the storage and export APIs.

On a fresh start, start with the blank project. Add a scene, draw a shape, set its animation in the inspector and preview the timeline. Drag shapes in the list to reorder them. Record or upload narration, then choose **Make my Short** to render locally.

## Data and optional services

Back up both `studio-data/` (projects, components and voice settings) and `.studio-media/` (recordings and exports). Keep both out of Git.

Drawing and rendering need no AI account. The page requests Nunito from Google Fonts. Optional features include

- Component generation via a signed-in Codex or Claude Code CLI on PATH. Prompts and drawing context go to the provider.
- Cloud narration via `OPENAI_API_KEY` in an ignored `.env.local` file. Restart the server after changes. Provider charges may apply.
- Local voice synthesis via a separate F5-TTS installation. Set `F5_TTS_PYTHON` to its Python executable. Use voices you have permission to use and check model terms separately.

For manual publishing, use `npm run studio -- thumbnail <project>` and `npm run studio -- srt <project>` to generate a PNG thumbnail and SRT captions locally.

## Development

See [contributing](CONTRIBUTING.md) for checks and the contribution policy. Third-party dependencies retain their own licenses. The bundled Gaegu fonts use the [SIL Open Font License](public/fonts/OFL.txt). The sound effects are [synthesized locally](public/sounds/README.md).

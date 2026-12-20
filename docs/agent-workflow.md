# Make videos with Codex or Claude Code

Open the video folder in your coding assistant. Leave `npm run dev` running in a separate terminal for live previews. Use the URL printed by this workspace when working with voice.

> Create a 30-second project called “Where does rain come from?” for a curious eight-year-old. Show water evaporating, clouds forming and rain falling. Draw each step with editable shapes. Write the narration but leave audio for later. Check the project and show me the three finished frames.

## Instructions for the assistant

When asked to make a video, create an editable Studio project. Keep the work in the user's local workspace. Never add generated projects, media, credentials or voice references to Git. Do not change application code to create a video.

### Build a new project

1. Run `npm run studio -- projects` and `npm run studio -- components`. Use a distinct name. Plan the explanation as scenes, each with a visual change, timing, narration and a short caption. Check factual claims and use the requested language.
2. Read [the draft format](chat-prompt.md). Write the JSON to a new file under `.studio-media/drafts/` (create the folder if needed). Use seconds in the draft. For an existing library drawing, you can also use `{"shape":{"type":"component","name":"Exact library name","x":372,"y":340,"scale":1},"start":0,"duration":1}`. Use only names returned by the CLI.
3. Run `npm run studio -- create .studio-media/drafts/rain.json`, replacing the filename with yours. This prints the new project ID. Each successful call creates a separate project. Save the ID for revisions.
4. Run the checks below on that ID. Tell the user which project to pick from the top-left menu. An open editor receives disk updates automatically. Avoid switching away from their active work.

### Revise a scene or component

> In the rain project, change only scene 2. Make the cloud larger and have the raindrops appear after the cloud. Keep my edits to scenes 1 and 3, the narration and the audio.

- Run `npm run studio -- scenes <id>`. Read the latest `studio-data/projects/<id>.json` before editing. Confirm the target if multiple projects match. Wait for any browser saves to finish.
- Run `npm run studio -- schema` for the saved project types. Saved durations and animation starts use **milliseconds**. Change only the requested fields. Preserve the project ID, unrelated scenes, sound settings, subtitle cues and existing media references. If changed narration makes audio stale, flag it for review.
- A placed component is a group with its own elements. Change that copy for a local edit. Edit a shared library file only when explicitly requested. Inspect later scenes that inherit a changed drawing.
- Save the proposed JSON to a temporary sibling ending in `.tmp` beside the intended project file. Run `npm run studio -- validate <temp-file>` before replacing the project. If the original changed on disk while you worked, reread and reconcile. Check the ID matches the target, then atomically rename the temporary file to `studio-data/projects/<id>.json`. Do not run `create` for a revision.
- For a new native project, use a fresh UUID and the same validation procedure. Create `studio-data/projects/` if missing. Never replace an unrelated project.

### Review before handing off

Replace `<id>` with the printed ID. Scene numbers start at 1.

```sh
npm run studio -- scenes <id>
npm run studio -- check <id>
npm run studio -- frame <id> --scene all
npm run studio -- frame <id> --scene 1 --at 1.5
```

Inspect the PNGs at the paths printed by the CLI. Check legibility, overlaps, drawing order and space above captions. Fix problems and repeat. Report unresolved warnings. A narration script is text. Generate audio only when requested and configured. Review in Studio with **Play all** and use **Export → Make my Short** for the final MP4.

## Review in the browser

- **One scene** — click its timeline tab. Use **Select** to move shapes, edit the caption or change the length. Drag timing bars to align reveals with the narration.
- **One component** — select a placed component and choose **Edit component**. This edits just that copy. Use **Library** for reusable artwork.
- **Another scene** — click the sparkle beside the timeline to add a scene with AI. **Sketch it** in the full lesson wizard redraws every scene.
- **Final check** — wait for **Saved** before asking the assistant for another revision. Play the whole project once before exporting.

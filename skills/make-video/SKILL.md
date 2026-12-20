---
name: make-video
description: Create a new editable Sketch Studio explainer from a topic or script, including timed drawings, narration text, captions and visual checks. Use for requests to make a video or lesson.
---

# Make a video

Run Studio commands from the Sketch Studio checkout. Read `docs/agent-workflow.md` and `docs/chat-prompt.md`. Use the user's requested language, audience, style and runtime. If the topic is missing, ask for it. If the user wants a plan first, deliver that before creating files.

1. Run `npm run studio -- projects` and `npm run studio -- components`. Start a new project unless the request identifies an existing one. For revisions follow the guide's scoped editing instructions. Never import another project's branding, voice or closing scene by default.
2. Plan the opening question, the visual change in each scene and a concrete ending. Check factual claims. For each scene pair the narration with a short caption and a sequence of drawing beats. Reuse available components, or draw primitives when the library is empty. Keep labels clear of the caption area.
3. Write a unique draft in `.studio-media/drafts/`. Use seconds and the combined script and drawing format from the guide. For portrait drafts use at most 12 scenes and 180 seconds total. For landscape or longer projects use the native Project schema from `npm run studio -- schema`, milliseconds, a new UUID and the guide's validation and atomic write procedure.
4. For a chat draft run `npm run studio -- create <draft-file>` once. Retain the printed ID for revisions. Run `npm run studio -- check <id>` and `npm run studio -- frame <id> --scene all`. Inspect every frame. Check a mid-reveal with `--scene 1 --at 1.5` when useful. Fix overlaps, clipping, confusing order and unreadable text in the saved project. Treat suggestions about hook length or target runtime as editorial guidance. Keep the requested length.
5. Narration text does not produce audio. Only use a requested, configured reference voice with permission. With Studio running, `npm run studio -- voice <id> --scene <n> --url <local-url>` writes audio and subtitle timing. Recheck timing and frames after voicing. If voice is unavailable, leave the script editable and explain what remains.
6. Give the user the project name, ID, duration, preview locations and any open issues. Verify playback in Studio if available. State which checks actually ran. For requested exports, review the project first and use Studio's **Export → Make my Short** action.

Keep projects, drafts, generated media and personal preferences local. Do not edit the application to create a video.

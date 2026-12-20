---
name: publish-video
description: Prepare a local publishing kit for an exported Sketch Studio video, or generate a requested thumbnail, timed captions or upload description. Leaves actual posting to the user.
---

# Prepare publishing files

Run from the Sketch Studio checkout. Resolve the exact project ID with `npm run studio -- projects`. Use the requested platform and language. Only produce the requested deliverables. A standalone thumbnail or captions request does not require an MP4.

1. For a complete kit, verify a matching finished export. In `.studio-media/exports/` match job JSON by `projectId`, status `complete` and a nonempty MP4 with the same job ID. Compare the export time with the project file and check for later edits. If the export is missing, stale or ambiguous, explain what needs re-exporting in Studio before calling the kit ready.
2. Create a fresh folder under `.studio-media/publishing/` using the project ID and a unique suffix. Copy the verified MP4 there for a full kit. Keep the original export and previous kits intact.
3. Inspect candidate frames using `npm run studio -- frame <id> --scene all`. Choose a clear visual and a short accurate title. Use only Studio's thumbnail renderer, for example `npm run studio -- thumbnail <id> --scene 1 --title "Short title" --out "<folder>/thumbnail.png"`. Use `--at` for a specific second or `--focus x,y,w,h` for a region. Inspect the result at small size and adjust as needed.
4. Run `npm run studio -- srt <id> --out "<folder>/captions.srt"` for timed captions. Check coverage, order, names, numbers and the last cue against the video. If cues are missing, report that gap. Never invent timestamps or silently substitute narration text.
5. Write `upload.md` with a title, description, relevant search terms, confirmed credits and any platform-specific handoff steps. Keep unverified rights or audience choices in a separate checklist. Use only public-facing details supplied for this video.
6. Return the folder path, preview the thumbnail and list missing deliverables. Keep everything local. Do not sign in, post, schedule or change the project.

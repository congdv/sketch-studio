---
name: review-video
description: Review an existing Sketch Studio video before export. Check factual claims, drawings, narration, caption timing, audio and export readiness. Use for reviews, quality checks or requested fixes.
---

# Review a video

Work from the Sketch Studio checkout. Identify the project with `npm run studio -- projects`. Use its exact ID and resolve ambiguity before proceeding. Review without changing the project unless fixes were requested.

1. Run `npm run studio -- scenes <id>` and `npm run studio -- check <id>`. Read `studio-data/projects/<id>.json` for the script, captions, subtitle cues and text inside groups. Compare spoken wording, displayed values, units and labels. Verify material claims against appropriate primary sources, cite them and flag anything unverified. Separate creative choices from factual errors.
2. Run `npm run studio -- frame <id> --scene all`. Inspect the rendered images at viewing size. Check that the illustration explains the claim, including direction, relative scale and positions. Look for clipped text, hidden objects, captions covering artwork and unintended changes in inherited scenes.
3. For animation concerns render `npm run studio -- frame <id> --scene <n> --at <seconds>` before and after the reveal. Check playback in Studio when available. Compare scene lengths with clip durations and cue times. Listen for missing speech, abrupt cuts and music masking the voice. Distinguish intentional silence from missing audio. Mark checks you could not perform.
4. Report blockers first, then optional improvements. Locate each finding by scene and time, give evidence and suggest a specific fix. State whether the project is ready, blocked or only partially verified. Do not treat a clean CLI check as proof of factual or visual accuracy.
5. For requested fixes, follow `docs/agent-workflow.md` to edit only the affected content. Recheck the saved result and downstream inherited scenes. Flag existing exports that need regeneration. Do not export or upload as part of a review alone.

---
name: video-retro
description: Run a retrospective on a Sketch Studio video after revisions or publication. Identify repeatable improvements from available feedback and propose private workflow lessons.
---

# Learn from a video

Work from the Sketch Studio checkout. Resolve the requested project with `npm run studio -- projects`. Use only this project's relevant revisions and feedback. Do not search unrelated projects, assistant session histories, credentials or private account data.

1. Run `npm run studio -- scenes <id>` and inspect the final project. Compare available drafts, review notes, user-provided corrections or analytics with the finished result. Render a frame with `npm run studio -- frame <id> --scene <n>` to verify a visual issue. Use revision timestamps only as supporting evidence.
2. For each meaningful correction, identify the original problem, what changed, why it helped and a check that could catch it earlier. Distinguish observed outcomes from guesses. If only the final project exists, offer a limited review and ask for missing feedback when needed. Never invent a revision history or performance results.
3. Separate reusable production practices from one-off creative choices and personal channel preferences. Propose only lessons supported by the evidence. Show the user a short list with a concrete next action for each.
4. If the user asks to save lessons, write an agreed summary under `.studio-media/retrospectives/<id>/` in a new dated Markdown file. Avoid raw transcripts and sensitive details. Keep channel-specific guidance local. Do not rewrite shared skills, publish findings, modify the video or commit private files.

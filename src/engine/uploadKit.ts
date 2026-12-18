// What a scheduled YouTube upload needs from a publish-video kit:
//   upload.md "## Title" / "## Description" / "## Tags" code blocks -> UploadKit
//   "2026-12-05 09:00" (local) or ISO with offset -> publish Date
// Pure: no IO, so the CLI and tests share it.

export interface UploadKit { title: string; description: string; tags: string[] }

// YouTube Data API limits for a video's snippet.
const TITLE_MAX = 100;
const DESCRIPTION_MAX = 5000;
const TAGS_MAX = 500;
const ANGLE_BRACKETS = /[<>]/;

// YouTube needs time to process the upload before it can go public.
const MIN_LEAD_MINUTES = 15;
const MS_PER_MINUTE = 60_000;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(Z|[+-]\d{2}:\d{2})?$/;

const SECTIONS = ['Title', 'Description', 'Tags'] as const;

// "## Title\n\n```text\nX\n```" -> "X"
function codeBlock(markdown: string, heading: string): string | undefined {
  const pattern = new RegExp(`^## ${heading}[ \\t]*\\n\\s*\`\`\`[\\w-]*\\n([\\s\\S]*?)\\n\`\`\``, 'm');
  return markdown.match(pattern)?.[1].trim() || undefined;
}

export function parseKit(markdown: string): UploadKit {
  const [title, description, tagText] = SECTIONS.map((s) => codeBlock(markdown, s));
  const missing = SECTIONS.filter((_, i) => ![title, description, tagText][i]);
  if (missing.length || !title || !description || !tagText) {
    throw new Error(`upload.md has no ${missing.join(', ')} code block`);
  }

  // Same rules YouTube applies, so the upload doesn't fail halfway.
  if (title.length > TITLE_MAX) { throw new Error(`Title is over ${TITLE_MAX} characters`); }
  if (description.length > DESCRIPTION_MAX) { throw new Error(`Description is over ${DESCRIPTION_MAX} characters`); }
  if (ANGLE_BRACKETS.test(title + description)) { throw new Error('Title and description cannot contain < or >'); }

  const tags = tagText.split(/[,\n]/).map((t) => t.trim()).filter(Boolean);
  if (tags.join(',').length > TAGS_MAX) { throw new Error(`Tags are over ${TAGS_MAX} characters`); }
  return { title, description, tags };
}

// When the video goes public. No offset means this computer's time zone.
export function publishTime(input: string, now: Date): Date {
  const match = input.trim().match(DATE_TIME);
  if (!match) { throw new Error(`Use YYYY-MM-DD HH:MM for the time, e.g. 2026-12-05 09:00 (got "${input}")`); }

  const [, year, month, day, hour, minute, offset] = match;
  const at = offset
    ? new Date(`${year}-${month}-${day}T${hour}:${minute}${offset}`)
    : new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));

  // Date rolls 2026-02-30 over to March; catch that.
  const local = !offset && (at.getMonth() + 1 !== Number(month) || at.getDate() !== Number(day));
  if (Number.isNaN(at.getTime()) || local) { throw new Error(`"${input}" is not a real date`); }

  if (at.getTime() - now.getTime() < MIN_LEAD_MINUTES * MS_PER_MINUTE) {
    throw new Error(`Schedule at least ${MIN_LEAD_MINUTES} minutes from now`);
  }
  return at;
}

// One Studio export record (.studio-media/exports/<name>.json) plus its file time.
export interface ExportRecord { name: string; projectId: string; status: string; mtimeMs: number }

const COMPLETE = 'complete';

// The project's current export: its newest complete one.
export function currentExport(records: ExportRecord[], projectId: string): ExportRecord | undefined {
  return records
    .filter((r) => r.projectId === projectId && r.status === COMPLETE)
    .reduce<ExportRecord | undefined>((best, r) => (!best || r.mtimeMs > best.mtimeMs ? r : best), undefined);
}

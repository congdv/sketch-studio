// File names for downloads, from a project name:
//   "Why are 10 called provinces?" -> "why-are-10-called-provinces"
const MAX_LENGTH = 80;
const FALLBACK = 'sketch-studio-video';

export function fileSlug(name: string): string {
  const slug = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) { return FALLBACK; }
  if (slug.length <= MAX_LENGTH) { return slug; }
  // Cut at the last whole word that fits.
  const cut = slug.slice(0, MAX_LENGTH + 1);
  return cut.slice(0, cut.lastIndexOf('-')) || slug.slice(0, MAX_LENGTH);
}

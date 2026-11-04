import type { SceneElement } from './types.ts';

// Simple groups: parts tagged with the same group name are picked together.
// Only a tag, so drawing, timing and saving work as before.

const PREFIX = 'Group ';

export function groupName(e: SceneElement): string | undefined {
  return 'group' in e && typeof e.group === 'string' ? e.group : undefined;
}

// Tag picked parts with the next free "Group N" name.
export function groupParts<T extends SceneElement>(elements: T[], indexes: number[]): T[] {
  const used = new Set(elements.map(groupName));
  let n = 1;
  while (used.has(`${PREFIX}${n}`)) { n++; }
  const name = `${PREFIX}${n}`;
  return elements.map((e, i) => indexes.includes(i) && e.type !== 'group' ? { ...e, group: name } : e);
}

export function ungroupParts<T extends SceneElement>(elements: T[], name: string): T[] {
  return elements.map((e) => {
    if (groupName(e) !== name) { return e; }
    const { group: _drop, ...rest } = e as T & { group?: string };
    void _drop;
    return rest as T;
  });
}

// The part and every other part in its group.
export function groupMembers(elements: SceneElement[], index: number): number[] {
  const name = groupName(elements[index]);
  if (!name) { return [index]; }
  return elements.flatMap((e, i) => groupName(e) === name ? [i] : []);
}

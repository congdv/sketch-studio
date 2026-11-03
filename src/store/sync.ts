// Which items need writing or deleting, compared with what was last saved.
// saved: id -> JSON text of the last saved version.
export function changes<T extends { id: string }>(saved: Map<string, string>, list: T[]): { put: T[]; remove: string[] } {
  const ids = new Set(list.map((item) => item.id));
  return {
    put: list.filter((item) => saved.get(item.id) !== JSON.stringify(item)),
    remove: [...saved.keys()].filter((id) => !ids.has(id)),
  };
}

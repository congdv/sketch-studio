// Pin saves to the workspace that supplied this tab's initial project list.
let workspaceId: string | undefined;

export function bindWorkspace(id: string) {
  workspaceId = id;
}

export function workspaceFetch(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (workspaceId) { headers.set('X-Studio-Workspace', workspaceId); }
  return fetch(path, { ...options, headers });
}

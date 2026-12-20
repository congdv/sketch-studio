// External folders have a local launcher and guides, but no package.json or source tree.
export const workspaceCommand = 'node .sketch-studio/run.mjs';

export function workspaceText(text: string) {
  return text.replaceAll('npm run studio --', workspaceCommand)
    .replaceAll('npm run dev', workspaceCommand + ' dev')
    .replaceAll('docs/agent-workflow.md', '.sketch-studio/agent-workflow.md')
    .replaceAll('docs/chat-prompt.md', '.sketch-studio/chat-prompt.md')
    .replaceAll('Sketch Studio checkout', 'video workspace');
}

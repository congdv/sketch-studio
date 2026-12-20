import { useState } from 'react';
import prompt from '../../docs/chat-prompt.md?raw';
import { parseChatDraft } from '../engine/lesson';
import type { DrawingComponent, Project } from '../engine/types';
import { Button, Card } from './ui';
import { Variant } from './variant';

interface Props {
  components: DrawingComponent[];
  onCreate: (project: Project) => void;
}

export function ChatDraft({ components, onCreate }: Props) {
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);

  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); }
    catch { setManual(true); }
  }

  function create() {
    try {
      const project = parseChatDraft(reply, components);
      onCreate(project);
      setReply(''); setError(''); setCopied(false);
    } catch (e) { setError((e as Error).message); }
  }

  return <>
    <Card title="Work with Codex or Claude Code">
      <span className="hint">Open this folder in your assistant. Ask it to follow docs/agent-workflow.md and build your video. Pick the saved project from the top-left menu to review it here.</span>
    </Card>
    <Card title="Start in ChatGPT or Claude">
      <span className="hint">Copy the prompt, add your topic in chat, then paste the JSON reply here.</span>
      <Button className="wide" onClick={copy}>{copied ? '✓ Prompt copied' : 'Copy prompt'}</Button>
      {manual && <textarea className="textarea" aria-label="Prompt to copy" readOnly rows={4} value={prompt} onFocus={e => e.target.select()} />}
      <textarea className="textarea" aria-label="Chat reply" placeholder="Paste the JSON reply" rows={3}
        value={reply} onChange={e => { setReply(e.target.value); setError(''); }} />
      {error && <span className="error" role="alert">{error}</span>}
      <Button variant={Variant.Primary} className="wide" disabled={!reply.trim()} onClick={create}>Create new project</Button>
    </Card>
  </>;
}

import { useLayoutEffect, useRef, useState } from "react";
import { parseProject } from "../engine/validate";
import type { Project } from "../engine/types";

const DEBOUNCE_MS = 400;

// Keep [x, y] pairs on one line.
function format(p: Project): string {
  return JSON.stringify(p, null, 2).replace(/\[\s*(-?[\d.]+),\s*(-?[\d.]+)\s*\]/g, "[$1, $2]");
}

interface Props {
  project: Project;
  onChange: (p: Project) => void;
}

export function JsonEditor({ project, onChange }: Props) {
  const [text, setText] = useState(() => format(project));
  const [error, setError] = useState("");
  const timer = useRef<number>(0);
  const lastEmitted = useRef<Project>(project);
  const activeProject = useRef(project);

  // Reload text when the project changes from outside (switch, add scene...).
  useLayoutEffect(() => {
    activeProject.current = project;
    window.clearTimeout(timer.current);
    if (project !== lastEmitted.current) {
      lastEmitted.current = project;
      setText(format(project));
      setError("");
    }
    return () => window.clearTimeout(timer.current);
  }, [project]);

  function edit(next: string) {
    setText(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (activeProject.current !== project) { return; }
      try {
        const parsed = parseProject(next);
        setError("");
        lastEmitted.current = parsed;
        onChange(parsed);
      } catch (e) {
        setError((e as Error).message);
      }
    }, DEBOUNCE_MS);
  }

  return (
    <>
      <textarea className="jsonEditor" aria-label="Project JSON" value={text} spellCheck={false} onChange={(e) => edit(e.target.value)} />
      <div className="error">{error}</div>
    </>
  );
}

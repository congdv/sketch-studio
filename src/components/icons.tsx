// One-colour icons drawn in the text colour, for symbols Unicode has no plain glyph for.

// Microphone, sized to the surrounding text.
export function MicIcon() {
  return <svg className="icon" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="8.5" y="3" width="7" height="12" rx="3.5" />
    <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V21M8.5 21h7" />
  </svg>;
}

// Eye: shown. With a slash: hidden while editing.
export function EyeIcon({ off = false }: { off?: boolean }) {
  return <svg className="icon" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
    <circle cx="12" cy="12" r="2.8" />
    {off && <path d="M4 4l16 16" />}
  </svg>;
}

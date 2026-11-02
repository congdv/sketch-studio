export const NO_COLOR = "none";

export const PALETTE: Record<string, string> = {
  ink: "#222",
  muted: "#8a8a8a",
  outline: "#8a8a8a",
  body: "#e6e5e0",
  blue: "#2f55b8",
  lightBlue: "#a9c4ee",
  sky: "#8fb4ec",
  gray: "#9a9a9a",
  darkGray: "#6d6d6d",
  pink: "#eba898",
  rose: "#d98a78",
  orange: "#e0a040",
  yellow: "#e4b92e",
  green: "#4f9a5b",
  red: "#c8473d",
  none: NO_COLOR,
};

// Palette name or raw CSS color.
export function resolveColor(name: string | undefined, fallback = NO_COLOR): string {
  if (!name) {
    return fallback;
  }
  return PALETTE[name] ?? name;
}

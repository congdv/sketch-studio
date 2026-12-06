// Video format follows the canvas: portrait paper makes a YouTube Short,
// landscape paper makes a regular long video.
export const VideoFormat = { Short: 'short', Long: 'long' } as const;
export type VideoFormat = typeof VideoFormat[keyof typeof VideoFormat];

const MINUTE_MS = 60_000;
const SHORT_FRAME: [number, number] = [1080, 1920];
const LONG_FRAME: [number, number] = [1920, 1080];

export interface FormatLimits { maxDuration: number; maxParts: number; exportTimeout: number }

const LIMITS: Record<VideoFormat, FormatLimits> = {
  [VideoFormat.Short]: { maxDuration: 3 * MINUTE_MS, maxParts: 2000, exportTimeout: 20 * MINUTE_MS },
  [VideoFormat.Long]: { maxDuration: 15 * MINUTE_MS, maxParts: 12000, exportTimeout: 120 * MINUTE_MS },
};

export function videoFormat(size: [number, number]): VideoFormat {
  return size[0] > size[1] ? VideoFormat.Long : VideoFormat.Short;
}

export function exportSize(size: [number, number]): [number, number] {
  return videoFormat(size) === VideoFormat.Long ? [...LONG_FRAME] : [...SHORT_FRAME];
}

// Height of a preview image of the given width, in the export's aspect.
export function previewHeight(size: [number, number], width: number): number {
  const [w, h] = exportSize(size);
  return Math.round(width * h / w);
}

export function formatLimits(format: VideoFormat): FormatLimits {
  return LIMITS[format];
}

import { resolve } from 'node:path';
import { Resvg, renderAsync } from '@resvg/resvg-js';

// The one SVG renderer for video frames, preview PNGs and text measuring, so
// what an agent sees is what the export draws.

// Gaegu in every weight used by text and captions, so bold renders as real bold.
const FONT_FILES = ['Light', 'Regular', 'Bold'].map((w) => resolve(`public/fonts/Gaegu-${w}.ttf`));
const FONTS = { loadSystemFonts: false, fontFiles: FONT_FILES, defaultFontFamily: 'Gaegu' };
const PAPER = '#f8f5ea';
const MEASURE_SIZE = 100;
const xmlText = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// RGBA pixels of one frame.
export async function renderPixels(svg: string): Promise<Buffer> {
  const image = await renderAsync(svg, { background: PAPER, font: FONTS });
  return Buffer.from(image.pixels);
}

export async function renderPng(svg: string): Promise<Buffer> {
  const image = await renderAsync(svg, { background: PAPER, font: FONTS });
  return Buffer.from(image.asPng());
}

// Width of one line of Gaegu text, measured at 100px and scaled.
export function measureText(text: string, size: number, weight: number): number {
  if (!text.trim()) { return 0; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${text.length * MEASURE_SIZE}" height="${MEASURE_SIZE * 2}">`
    + `<text x="0" y="${MEASURE_SIZE}" font-size="${MEASURE_SIZE}" font-weight="${weight}" font-family="Gaegu">${xmlText(text)}</text></svg>`;
  const box = new Resvg(svg, { font: FONTS }).getBBox();
  return box ? box.width * size / MEASURE_SIZE : 0;
}

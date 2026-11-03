import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captionBox, captionSvg, parseCaptionStyle, CaptionLook, CaptionPlace, CaptionSize } from '../src/engine/caption.ts';
import { compileTimeline } from '../src/engine/timeline.ts';
import { PALETTE } from '../src/engine/palette.ts';

const SIZE: [number, number] = [744, 860];

test('default caption is the paper box at the bottom', () => {
  const svg = captionSvg('Hello world', SIZE);
  assert.ok(svg.includes('font-size="30"'));
  assert.ok(svg.includes('fill="#f8f5ea"'));
  const box = captionBox('Hello world', SIZE);
  assert.equal(box.y + box.h, SIZE[1] - 40);
});

test('looks change the box and text colours', () => {
  const dark = captionSvg('Hi', SIZE, { look: CaptionLook.Dark });
  assert.ok(dark.includes('fill="#222"') && dark.includes('fill="#fff"'));
  const outline = captionSvg('Hi', SIZE, { look: CaptionLook.Outline });
  assert.ok(!outline.includes('<rect') && outline.includes('paint-order="stroke"'));
  const marker = captionSvg('Hi', SIZE, { look: CaptionLook.Highlight });
  assert.ok(marker.includes(PALETTE.yellow));
  const red = captionSvg('Hi', SIZE, { color: 'red' });
  assert.ok(red.includes(`fill="${PALETTE.red}"`));
});

test('size and position move and scale the caption', () => {
  assert.ok(captionSvg('Hi', SIZE, { size: CaptionSize.Large }).includes('font-size="38"'));
  assert.equal(captionBox('Hi', SIZE, { place: CaptionPlace.Top }).y, 40);
  const mid = captionBox('Hi', SIZE, { place: CaptionPlace.Middle });
  assert.equal(Math.round(mid.y + mid.h / 2), SIZE[1] / 2);
  const small = captionBox('a long caption that wraps onto more lines than usual for sure', SIZE, { size: CaptionSize.Small });
  const large = captionBox('a long caption that wraps onto more lines than usual for sure', SIZE, { size: CaptionSize.Large });
  assert.ok(large.h > small.h);
});

test('frames use the project caption style', () => {
  const t = compileTimeline({ id: 'p', name: 'P', size: SIZE, paper: 'plain', captionStyle: { look: CaptionLook.Dark },
    scenes: [{ duration: 1000, caption: 'Styled', elements: [] }] });
  assert.ok(t.frame(500).includes('fill="#222"'));
});

test('parseCaptionStyle accepts known values only', () => {
  assert.equal(parseCaptionStyle(undefined), undefined);
  assert.deepEqual(parseCaptionStyle({ look: 'dark', size: 'large', place: 'top', color: 'red' }),
    { look: 'dark', size: 'large', place: 'top', color: 'red' });
  assert.throws(() => parseCaptionStyle({ look: 'neon' }));
  assert.throws(() => parseCaptionStyle({ color: 5 }));
});

test('export rejects an unknown caption style', async () => {
  const { exportProject } = await import('../server/media/validate.ts');
  const p = { id: 'p', name: 'P', size: SIZE, scenes: [{ duration: 1000, caption: 'x', elements: [] }] };
  assert.equal(exportProject({ ...p, captionStyle: { look: 'dark' } }).captionStyle?.look, 'dark');
  assert.throws(() => exportProject({ ...p, captionStyle: { look: 'neon' } }), /caption/);
});

test('background colour fills the box, the marker or the outline', () => {
  assert.ok(captionSvg('Hi', SIZE, { background: 'blue' }).includes(`fill="${PALETTE.blue}"`));
  assert.ok(captionSvg('Hi', SIZE, { look: CaptionLook.Dark, background: 'red' }).includes(`fill="${PALETTE.red}"`));
  assert.ok(captionSvg('Hi', SIZE, { look: CaptionLook.Highlight, background: 'pink' }).includes(`fill="${PALETTE.pink}"`));
  assert.ok(captionSvg('Hi', SIZE, { look: CaptionLook.Outline, background: 'blue' }).includes(`stroke="${PALETTE.blue}"`));
  assert.ok(captionSvg('Hi', SIZE, { background: 'none' }).includes('fill="none"'));
  assert.equal(parseCaptionStyle({ background: 'green' })?.background, 'green');
  assert.throws(() => parseCaptionStyle({ background: 7 }));
});

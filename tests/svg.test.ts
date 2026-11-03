import { test } from 'node:test';
import assert from 'node:assert/strict';
import { svgToParts } from '../src/engine/svg.ts';
import { parseComponent } from '../src/engine/components.ts';

const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 400 300">
  <rect x="20" y="30" width="100" height="50" fill="none" stroke="#2f55b8"/>
  <circle cx="200" cy="100" r="40" style="fill:#c63d3d;stroke:none"/>
  <g transform="translate(100 100)">
    <path d="M 0 0 L 50 0 L 50 50 Z" stroke="black" fill="none"/>
    <line x1="0" y1="0" x2="10" y2="10" stroke="green"/>
  </g>
  <polygon points="300,200 350,250 300,250"/>
  <text x="50" y="250" font-size="24">Ontario</text>
  <linearGradient id="g"><stop offset="0"/></linearGradient>
</svg>`;

test('svgToParts converts common SVG shapes into sketch parts', () => {
  const { size, elements } = svgToParts(svg);
  assert.deepEqual(size, [400, 300]);
  const types = elements.map((e) => e.type);
  assert.deepEqual(types, ['rect', 'ellipse', 'polygon', 'line', 'polygon', 'text']);
  const rect = elements[0];
  assert.ok(rect.type === 'rect' && rect.x === 10 && rect.y === 10, 'shifted by the viewBox origin');
  assert.ok(rect.type === 'rect' && rect.stroke === '#2f55b8' && rect.fill === 'none');
  const circle = elements[1];
  assert.ok(circle.type === 'ellipse' && circle.w === 80 && circle.fill === '#c63d3d');
  const tri = elements[2];
  assert.ok(tri.type === 'polygon' && tri.points[1][0] === 140 && tri.points[1][1] === 80, 'group translate applied');
  const text = elements[5];
  assert.ok(text.type === 'text' && text.text === 'Ontario' && text.size === 24);
  parseComponent({ id: 'x', name: 'x', size, elements });
});

test('svgToParts samples curves and caps points per part', () => {
  const curve = `<svg viewBox="0 0 100 100"><path d="M0 50 C 0 0 100 0 100 50 S 0 100 0 50" fill="none" stroke="ink"/></svg>`;
  const [part] = svgToParts(curve).elements;
  assert.ok(part.type === 'path' || part.type === 'polygon');
  assert.ok('points' in part && part.points.length >= 8 && part.points.length <= 200);
});

test('svgToParts rejects text that is not an SVG drawing', () => {
  assert.throws(() => svgToParts('hello'), /SVG/);
  assert.throws(() => svgToParts('<svg viewBox="0 0 10 10"></svg>'), /shapes/);
});

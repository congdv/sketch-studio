import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animationTiming, remainingTime } from '../src/engine/timing.ts';

test('drawing pacing fits dense scenes within their target duration', () => {
  const pacing = animationTiming(14000, 80);
  assert.ok((pacing.draw + pacing.pause) * 80 < 14000);
  assert.equal(remainingTime({ duration: 8000, hold: 1800 }, 3000), 5000);
  assert.equal(remainingTime({ duration: 8000 }, 9000), 0);
  assert.equal(remainingTime({ hold: 2500 }, 3000), 2500);
});

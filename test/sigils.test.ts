import { describe, it, expect } from 'vitest';
import { FIRE_BOLT, SANDBOX_SIGIL } from '../src/core/Sigils';
import { pathLength } from '../src/core/Trace';

describe('fire bolt sigil', () => {
  it('is one stroke inside the template box, two units tall', () => {
    const xs = FIRE_BOLT.points.map((p) => p.x);
    const ys = FIRE_BOLT.points.map((p) => p.y);
    for (const v of [...xs, ...ys]) expect(Number.isFinite(v) && Math.abs(v) <= 1.0001).toBe(true);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(2, 1);
    expect(pathLength(FIRE_BOLT.points)).toBeGreaterThan(4);
  });

  it('starts at the bottom and ends inside the flame, so its direction is clear', () => {
    const start = FIRE_BOLT.points[0]!;
    const end = FIRE_BOLT.points[FIRE_BOLT.points.length - 1]!;
    expect(start.y).toBeGreaterThan(0.8);
    expect(Math.hypot(start.x - end.x, start.y - end.y)).toBeGreaterThan(0.8);
  });

  it('is the sandbox sigil', () => {
    expect(SANDBOX_SIGIL).toBe(FIRE_BOLT);
    expect(FIRE_BOLT.parSeconds).toBeGreaterThan(0);
  });
});

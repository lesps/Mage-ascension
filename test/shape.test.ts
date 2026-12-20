import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { fitCircle, readShape } from '../src/core/Shape';
import { Pt } from '../src/core/Trace';
import { RUNS } from './props';

function circle(cx: number, cy: number, r: number, start: number, turns: number, wobble = 0, n = 60): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = start + (i / n) * turns * 2 * Math.PI;
    const rr = r * (1 + wobble * Math.sin(a * 3 + 1));
    return { x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) };
  });
}

function line(x0: number, y0: number, x1: number, y1: number, bow = 0, n = 30): Pt[] {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const len = Math.hypot(dx, dy);
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = i / n;
    const off = bow * len * Math.sin(Math.PI * s);
    return { x: x0 + dx * s - (dy / len) * off, y: y0 + dy * s + (dx / len) * off };
  });
}

describe('fitting a circle', () => {
  it('finds the centre and radius of an arc, even a part of one', () => {
    const fit = fitCircle(circle(150, 220, 70, 1, 0.6))!;
    expect(fit.center.x).toBeCloseTo(150, 6);
    expect(fit.center.y).toBeCloseTo(220, 6);
    expect(fit.radius).toBeCloseTo(70, 6);
  });
});

describe('reading the shape step', () => {
  it('ignores a tap', () => {
    expect(readShape([{ x: 4, y: 4 }])).toBeNull();
    expect(readShape(line(100, 100, 110, 104))).toBeNull();
  });

  it('reads a line drawn any way, keeping where it starts and ends', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 360 }),
        fc.integer({ min: 0, max: 640 }),
        fc.double({ min: 0, max: 6.28, noNaN: true }),
        fc.integer({ min: 50, max: 400 }),
        fc.double({ min: -0.12, max: 0.12, noNaN: true }),
        (x, y, a, len, bow) => {
          const pts = line(x, y, x + len * Math.cos(a), y + len * Math.sin(a), bow);
          const s = readShape(pts)!;
          expect(s.kind).toBe('line');
          if (s.kind === 'line') {
            expect(s.from).toEqual(pts[0]);
            expect(s.to).toEqual(pts[pts.length - 1]);
          }
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('reads a circle drawn either way round from any start, most of the way round or a little over', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 30, max: 330 }),
        fc.integer({ min: 30, max: 600 }),
        fc.integer({ min: 25, max: 150 }),
        fc.double({ min: 0, max: 6.28, noNaN: true }),
        fc.double({ min: 0.8, max: 1.4, noNaN: true }),
        fc.boolean(),
        fc.double({ min: 0, max: 0.15, noNaN: true }),
        (cx, cy, r, start, turns, ccw, wobble) => {
          const s = readShape(circle(cx, cy, r, start, ccw ? -turns : turns, wobble))!;
          expect(s.kind).toBe('circle');
          if (s.kind === 'circle') {
            expect(Math.hypot(s.center.x - cx, s.center.y - cy)).toBeLessThan(r * 0.2);
            expect(Math.abs(s.radius - r)).toBeLessThan(r * 0.2);
          }
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('calls a half circle, a zigzag or a spiral a scribble', () => {
    expect(readShape(circle(180, 300, 80, 0, 0.5))!.kind).toBe('scribble');
    const zig = Array.from({ length: 12 }, (_, i) => ({ x: 100 + i * 15, y: 300 + (i % 2) * 60 }));
    expect(readShape(zig)!.kind).toBe('scribble');
    const spiral = Array.from({ length: 120 }, (_, i) => {
      const a = (i / 120) * 3 * 2 * Math.PI;
      const r = 10 + i;
      return { x: 180 + r * Math.cos(a), y: 300 + r * Math.sin(a) };
    });
    expect(readShape(spiral)!.kind).toBe('scribble');
  });
});

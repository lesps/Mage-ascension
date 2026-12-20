import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { fitView, SHORT_SIDE, toView } from '../src/render/Viewport';
import { RUNS } from './props';

const size = fc.integer({ min: 200, max: 4000 });
const inset = fc.integer({ min: 0, max: 60 });

describe('fitView', () => {
  it('makes a portrait phone 360 logical units wide', () => {
    const v = fitView(390, 844);
    expect(v.width).toBeCloseTo(SHORT_SIDE);
    expect(v.height).toBeCloseTo((844 / 390) * SHORT_SIDE);
    expect(v.scale).toBeCloseTo(390 / 360);
  });

  it('makes a landscape computer 360 logical units tall', () => {
    const v = fitView(1440, 900);
    expect(v.height).toBeCloseTo(SHORT_SIDE);
    expect(v.width).toBeCloseTo(576);
  });

  it('keeps clear of the safe-area insets', () => {
    const v = fitView(390, 844, { top: 47, right: 0, bottom: 34, left: 0 });
    expect(v.x).toBe(0);
    expect(v.y).toBe(47);
    expect(v.height * v.scale).toBeCloseTo(844 - 47 - 34);
  });

  it('always gives 360 units on the short side and fills the safe area', () => {
    fc.assert(
      fc.property(size, size, inset, inset, inset, inset, (w, h, t, r, b, l) => {
        const v = fitView(w, h, { top: t, right: r, bottom: b, left: l });
        expect(Math.min(v.width, v.height)).toBeCloseTo(SHORT_SIDE, 6);
        expect(v.width * v.scale).toBeCloseTo(w - l - r, 6);
        expect(v.height * v.scale).toBeCloseTo(h - t - b, 6);
      }),
      { numRuns: RUNS },
    );
  });

  it('maps the safe area corners to the view corners', () => {
    fc.assert(
      fc.property(size, size, inset, inset, (w, h, t, l) => {
        const v = fitView(w, h, { top: t, right: 0, bottom: 0, left: l });
        const a = toView(v, l, t);
        const b = toView(v, w, h);
        expect(a.x).toBeCloseTo(0, 6);
        expect(a.y).toBeCloseTo(0, 6);
        expect(b.x).toBeCloseTo(v.width, 6);
        expect(b.y).toBeCloseTo(v.height, 6);
      }),
      { numRuns: RUNS },
    );
  });

  it('never divides by zero on a collapsed window', () => {
    const v = fitView(0, 0, { top: 10, right: 10, bottom: 10, left: 10 });
    expect(Number.isFinite(v.scale) && v.scale > 0).toBe(true);
  });
});

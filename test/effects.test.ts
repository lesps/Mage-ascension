import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { emptyFx, spawnCast, stepFx, Fx } from '../src/render/Effects';
import { OUTCOMES, Outcome } from '../src/core/Trace';
import { RUNS } from './props';

/** A small seeded random source so effects tests repeat. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cast(outcome: Outcome, seed = 1): Fx {
  const fx = emptyFx();
  spawnCast(fx, outcome, { x: 180, y: 300 }, 1, seeded(seed));
  return fx;
}

describe('cast effects', () => {
  it('gets bigger as the cast gets better, from fizzle up to overchannel', () => {
    const [, fizzle, clean, over] = OUTCOMES.map((o) => cast(o));
    expect(clean!.particles.length).toBeGreaterThan(fizzle!.particles.length);
    expect(over!.particles.length).toBeGreaterThan(clean!.particles.length);
    expect(over!.rings.length).toBeGreaterThan(clean!.rings.length);
    expect(over!.flash).not.toBeNull();
  });

  it('launches a bolt only when the spell casts', () => {
    expect(cast('clean').bolts).toHaveLength(1);
    expect(cast('overchannel').bolts).toHaveLength(1);
    expect(cast('fizzle').bolts).toHaveLength(0);
    expect(cast('backfire').bolts).toHaveLength(0);
  });

  it('shakes the screen and flashes red on a backfire', () => {
    const fx = cast('backfire');
    expect(fx.shake).toBeGreaterThan(0);
    expect(fx.flash?.color).toMatch(/^#ff/);
  });

  it('always dies away within a few seconds and stays finite on the way', () => {
    fc.assert(
      fc.property(fc.constantFrom(...OUTCOMES), fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 20, max: 120 }), (o, seed, fps) => {
        const rng = seeded(seed);
        const fx = cast(o, seed);
        for (let t = 0; t < 5; t += 1 / fps) {
          stepFx(fx, 1 / fps, rng);
          for (const p of fx.particles) expect(Number.isFinite(p.x + p.y + p.size)).toBe(true);
        }
        expect(fx.particles.length + fx.rings.length + fx.bolts.length).toBe(0);
        expect(fx.flash).toBeNull();
        expect(fx.shake).toBeLessThan(0.01);
      }),
      { numRuns: Math.min(RUNS, 300) },
    );
  });
});

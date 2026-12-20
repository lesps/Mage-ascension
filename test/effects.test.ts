import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { emptyFx, fxAlive, spawnBeam, spawnBlast, spawnBolt, spawnCast, spawnCircle, spawnEmber, spawnFloater, spawnHit, spawnLink, stepFx, Fx } from '../src/render/Effects';
import { seeded } from './seeded';
import { OUTCOMES, Outcome } from '../src/core/Trace';
import { RUNS } from './props';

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

  it('launches nothing from the trace itself: the spell goes off where its shape puts it', () => {
    for (const o of OUTCOMES) expect(cast(o).bolts).toHaveLength(0);
  });

  it('flies a bolt to its target and bursts there when it hit', () => {
    const fx = emptyFx();
    const rng = seeded(4);
    spawnBolt(fx, { x: 100, y: 500 }, { x: 100, y: 200 }, 0.3, true, 1);
    for (let t = 0; t < 0.29; t += 0.01) stepFx(fx, 0.01, rng);
    expect(fx.bolts[0]!.y).toBeLessThan(220);
    const before = fx.particles.length;
    stepFx(fx, 0.05, rng);
    expect(fx.bolts).toHaveLength(0);
    expect(fx.particles.length).toBeGreaterThan(before);
  });

  it('lets every spell effect and floating number die away', () => {
    const fx = emptyFx();
    const rng = seeded(5);
    const c = { x: 180, y: 300 };
    spawnBolt(fx, c, { x: 180, y: 100 }, 0.2, true, 2);
    spawnBeam(fx, c, { x: 300, y: 50 }, 1, rng);
    spawnBlast(fx, c, 80, 1.5, rng);
    spawnCircle(fx, c, 60, 'ward', rng);
    spawnCircle(fx, c, 60, 'dispel', rng);
    spawnLink(fx, c, { x: 250, y: 300 }, rng);
    spawnHit(fx, c, 'fire', rng);
    spawnEmber(fx, c, rng);
    spawnFloater(fx, c, '−12', '#fff');
    for (let t = 0; t < 5; t += 1 / 60) stepFx(fx, 1 / 60, rng);
    expect(fxAlive(fx)).toBe(false);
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

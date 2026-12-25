import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { classify, normalize, pathLength, powerOf, resample, scoreTrace, speedScore, OUTCOMES } from '../src/core/Trace';
import { FIRE_BOLT } from '../src/core/Sigils';
import { TUNING } from '../src/core/Tuning';
import { traceOf } from './traceKit';
import { RUNS } from './props';

const par = FIRE_BOLT.parSeconds;
const unit = fc.double({ min: 0, max: 1, noNaN: true });

describe('resample', () => {
  it('gives exactly n points, keeps both ends and spaces them evenly along the path', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ x: fc.integer({ min: -500, max: 500 }), y: fc.integer({ min: -500, max: 500 }) }), { minLength: 2, maxLength: 40 }),
        fc.integer({ min: 2, max: 128 }),
        (pts, n) => {
          fc.pre(pathLength(pts) > 1);
          const r = resample(pts, n);
          expect(r).toHaveLength(n);
          expect(r[0]!.x).toBeCloseTo(pts[0]!.x, 6);
          expect(r[n - 1]!.y).toBeCloseTo(pts[pts.length - 1]!.y, 6);
          const step = pathLength(pts) / (n - 1);
          for (let i = 1; i < n; i++) {
            const d = Math.hypot(r[i]!.x - r[i - 1]!.x, r[i]!.y - r[i - 1]!.y);
            expect(d).toBeLessThanOrEqual(step + 1e-6);
          }
        },
      ),
      { numRuns: RUNS },
    );
  });
});

describe('normalize', () => {
  it('centres the shape and gives it a root-mean-square radius of 1', () => {
    const n = normalize(resample(FIRE_BOLT.points, 64));
    const cx = n.reduce((s, p) => s + p.x, 0) / n.length;
    const cy = n.reduce((s, p) => s + p.y, 0) / n.length;
    const rms = Math.sqrt(n.reduce((s, p) => s + p.x * p.x + p.y * p.y, 0) / n.length);
    expect(cx).toBeCloseTo(0, 9);
    expect(cy).toBeCloseTo(0, 9);
    expect(rms).toBeCloseTo(1, 9);
  });
});

describe('scoring a trace', () => {
  it('ignores a tap or a tiny scratch', () => {
    expect(scoreTrace([{ x: 10, y: 10, t: 0 }], FIRE_BOLT)).toBeNull();
    expect(scoreTrace(traceOf(FIRE_BOLT, { size: 10 }), FIRE_BOLT)).toBeNull();
  });

  it('overchannels a perfect, quick trace', () => {
    const s = scoreTrace(traceOf(FIRE_BOLT, { seconds: par }), FIRE_BOLT)!;
    expect(s.precision).toBeCloseTo(1, 6);
    expect(s.speed).toBe(1);
    expect(s.outcome).toBe('overchannel');
  });

  it('scores the shape, not where or how big it was drawn', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 60, max: 300 }),
        fc.integer({ min: 60, max: 600 }),
        fc.integer({ min: 80, max: 340 }),
        fc.double({ min: 0, max: 0.08, noNaN: true }),
        fc.double({ min: 0, max: 6.28, noNaN: true }),
        (x, y, size, wobble, phase) => {
          const a = scoreTrace(traceOf(FIRE_BOLT, { wobble, phase }), FIRE_BOLT)!;
          const b = scoreTrace(traceOf(FIRE_BOLT, { x, y, size, wobble, phase }), FIRE_BOLT)!;
          expect(b.precision).toBeCloseTo(a.precision, 6);
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('casts clean through a careful finger’s drift, and fizzles a sloppy one', () => {
    for (const phase of [0, 1, 2, 3, 4, 5]) {
      const careful = scoreTrace(traceOf(FIRE_BOLT, { wobble: 0.03, phase, seconds: par * 1.4 }), FIRE_BOLT)!;
      expect(['clean', 'overchannel']).toContain(careful.outcome);
      const sloppy = scoreTrace(traceOf(FIRE_BOLT, { wobble: 0.12, phase, seconds: par }), FIRE_BOLT)!;
      expect(['fizzle', 'backfire']).toContain(sloppy.outcome);
    }
  });

  it('never casts a sigil drawn backwards', () => {
    const s = scoreTrace(traceOf(FIRE_BOLT, { reverse: true, seconds: par }), FIRE_BOLT)!;
    expect(['fizzle', 'backfire']).toContain(s.outcome);
  });

  it('backfires on a scribble', () => {
    const zigzag = Array.from({ length: 60 }, (_, i) => ({ x: 100 + (i % 2) * 120, y: 200 + i * 3, t: i * 16 }));
    expect(scoreTrace(zigzag, FIRE_BOLT)!.outcome).toBe('backfire');
  });

  it('keeps every score in range and gives one error per sample', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.4, noNaN: true }), fc.double({ min: 0.1, max: 10, noNaN: true }), fc.boolean(), (wobble, seconds, reverse) => {
        const s = scoreTrace(traceOf(FIRE_BOLT, { wobble, seconds, reverse }), FIRE_BOLT)!;
        for (const v of [s.precision, s.speed, s.quality]) expect(v >= 0 && v <= 1).toBe(true);
        expect(s.errors).toHaveLength(TUNING.samples);
        expect(s.points).toHaveLength(TUNING.samples);
        expect(s.seconds).toBeCloseTo(seconds, 6);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('speed', () => {
  it('gives full marks at par or faster and none at the slow limit', () => {
    expect(speedScore(par * 0.5, FIRE_BOLT)).toBe(1);
    expect(speedScore(par, FIRE_BOLT)).toBe(1);
    expect(speedScore(par * TUNING.speed.slowFactor, FIRE_BOLT)).toBe(0);
    expect(speedScore(par * 99, FIRE_BOLT)).toBe(0);
  });

  it('never rewards being slower', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 20, noNaN: true }), fc.double({ min: 0, max: 20, noNaN: true }), (a, b) => {
        const [fast, slow] = a < b ? [a, b] : [b, a];
        expect(speedScore(slow, FIRE_BOLT)).toBeLessThanOrEqual(speedScore(fast, FIRE_BOLT));
      }),
      { numRuns: RUNS },
    );
  });
});

describe('outcomes', () => {
  const rank = (o: string) => OUTCOMES.indexOf(o as (typeof OUTCOMES)[number]);

  it('never gives a worse outcome for a better trace', () => {
    fc.assert(
      fc.property(unit, unit, unit, unit, (p1, q1, p2, q2) => {
        const lo = classify(Math.min(p1, p2), Math.min(q1, q2));
        const hi = classify(Math.max(p1, p2), Math.max(q1, q2));
        expect(rank(hi)).toBeGreaterThanOrEqual(rank(lo));
      }),
      { numRuns: RUNS },
    );
  });

  it('orders power: backfire hurts, fizzle does nothing, clean casts, overchannel is strongest', () => {
    fc.assert(
      fc.property(unit, (q) => {
        expect(powerOf('backfire', q)).toBeLessThan(0);
        expect(powerOf('fizzle', q)).toBe(0);
        expect(powerOf('clean', q)).toBeGreaterThan(0);
        expect(powerOf('overchannel', q)).toBeGreaterThan(powerOf('clean', q));
      }),
      { numRuns: RUNS },
    );
  });

  it('gives a clean cast close to its written power', () => {
    expect(powerOf('clean', TUNING.cleanAt)).toBeCloseTo(TUNING.power.cleanMin);
    expect(powerOf('clean', TUNING.overchannelAt)).toBeCloseTo(TUNING.power.cleanMax);
  });
});

describe('the lane and the learning stage', () => {
  const wobbly = (seconds: number) => traceOf(FIRE_BOLT, { size: 380, wobble: 0.06, seconds });

  it('counts anything inside the lane as on the line', () => {
    const strict = scoreTrace(wobbly(FIRE_BOLT.parSeconds), FIRE_BOLT)!;
    const lane = scoreTrace(wobbly(FIRE_BOLT.parSeconds), FIRE_BOLT, TUNING, { lane: 18, learning: false })!;
    expect(lane.precision).toBeGreaterThan(strict.precision);
    const perfect = scoreTrace(traceOf(FIRE_BOLT, { size: 380, seconds: FIRE_BOLT.parSeconds }), FIRE_BOLT)!;
    expect(perfect.precision).toBe(1);
  });

  it('always casts while learning, with precision setting the power and no overchannel', () => {
    const learning = { lane: 0, learning: true };
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.4, noNaN: true }), fc.double({ min: 0, max: Math.PI * 2, noNaN: true }), (wobble, phase) => {
        const s = scoreTrace(traceOf(FIRE_BOLT, { size: 380, wobble, phase, seconds: 3 }), FIRE_BOLT, TUNING, learning)!;
        expect(s.outcome).toBe('clean');
        expect(s.power).toBeGreaterThanOrEqual(TUNING.mastery.learningPower);
        expect(s.power).toBeLessThanOrEqual(1);
        expect(s.learning).toBe(true);
        const strict = scoreTrace(traceOf(FIRE_BOLT, { size: 380, wobble, phase, seconds: 3 }), FIRE_BOLT)!;
        expect(s.assisted).toBe(strict.precision < TUNING.fizzleBelow);
      }),
      { numRuns: RUNS },
    );
  });

  it('doesn’t count speed while learning', () => {
    const learning = { lane: 0, learning: true };
    const quick = scoreTrace(wobbly(FIRE_BOLT.parSeconds), FIRE_BOLT, TUNING, learning)!;
    const slow = scoreTrace(wobbly(FIRE_BOLT.parSeconds * 6), FIRE_BOLT, TUNING, learning)!;
    expect(slow.power).toBe(quick.power);
    expect(slow.quality).toBe(quick.quality);
  });
});

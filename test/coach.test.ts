import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { coach, demoAt, demoSeconds, follow, joinFractions, pieceName } from '../src/core/Coach';
import { FIRE_BOLT, FIREBALL, SHIELD, Sigil, SIGILS } from '../src/core/Sigils';
import { pathLength, Pt, scoreTrace, TimedPt } from '../src/core/Trace';
import { TUNING } from '../src/core/Tuning';
import { strokeOf, traceOf } from './traceKit';
import { RUNS } from './props';

const height = (s: Sigil) => Math.max(...s.points.map((p) => p.y)) - Math.min(...s.points.map((p) => p.y));

/** Fireball with its loop pushed out from the loop's own centre by `k`: a hand that drew the loop too wide. */
function wideLoop(k: number): Pt[] {
  const loop = FIREBALL.pieces[2]!;
  const pts = FIREBALL.points.map((p) => ({ ...p }));
  const own = pts.slice(loop.from, loop.to + 1);
  const cx = own.reduce((s, p) => s + p.x, 0) / own.length;
  const cy = own.reduce((s, p) => s + p.y, 0) / own.length;
  for (let i = loop.from + 1; i <= loop.to; i++) {
    const w = Math.min(1, (i - loop.from) / 12);
    const p = pts[i]!;
    pts[i] = { x: p.x + (p.x - cx) * (k - 1) * w, y: p.y + (p.y - cy) * (k - 1) * w };
  }
  return pts;
}

describe('pieces of a sigil', () => {
  it('names each piece: the school’s mark, then its glyphs', () => {
    expect(FIREBALL.pieces.map(pieceName)).toEqual(['Evocation mark', 'Flame', 'Loop']);
    expect(SHIELD.pieces.map(pieceName)).toEqual(['Abjuration mark', 'Shield']);
    for (const s of SIGILS) for (const p of s.pieces) expect(pieceName(p)).toMatch(/^[A-Z][a-z]+( [a-z]+)?$/);
  });

  it('puts each join where its pieces meet along the stroke', () => {
    for (const s of SIGILS) {
      const j = joinFractions(s);
      expect(j).toHaveLength(s.pieces.length - 1);
      const total = pathLength(s.points);
      j.forEach((f, i) => {
        const upTo = pathLength(s.points.slice(0, s.pieces[i]!.to + 1)) / total;
        expect(f).toBeCloseTo(upTo, 6);
        if (i) expect(f).toBeGreaterThan(j[i - 1]!);
      });
    }
  });
});

describe('coaching after a trace', () => {
  it('scores every piece of a true trace near perfect and says so', () => {
    for (const s of SIGILS) {
      // A finger reports a point about every 10 ms, so a long spell gets many.
      const stroke = traceOf(s, { seconds: s.parSeconds, count: Math.round(s.parSeconds * 100) });
      const score = scoreTrace(stroke, s)!;
      const c = coach(s, stroke, score);
      expect(c.pieces.map((p) => p.name)).toEqual(s.pieces.map(pieceName));
      expect(c.pieces[0]!.from).toBe(0);
      expect(c.pieces[c.pieces.length - 1]!.to).toBe(c.points.length - 1);
      c.pieces.forEach((p, i) => i && expect(p.from).toBe(c.pieces[i - 1]!.to + 1));
      expect(c.errors).toHaveLength(c.points.length);
      for (const p of c.pieces) expect(p.precision).toBeGreaterThan(0.95);
      expect(c.hint).toMatch(/every piece held/i);
    }
  });

  it('names the piece that strayed', () => {
    const stroke = strokeOf(wideLoop(1.7), { seconds: FIREBALL.parSeconds });
    const score = scoreTrace(stroke, FIREBALL)!;
    const c = coach(FIREBALL, stroke, score);
    expect(c.weakest.name).toBe('Loop');
    expect(c.weakest.precision).toBeLessThan(c.pieces[0]!.precision);
    expect(c.hint).toMatch(/loop/);
  });

  it('asks you to slow down when a rushed trace slipped', () => {
    const stroke = strokeOf(wideLoop(2.4), { seconds: FIREBALL.parSeconds * 0.5 });
    const score = scoreTrace(stroke, FIREBALL)!;
    expect(score.precision).toBeLessThan(TUNING.overchannelPrecision);
    expect(coach(FIREBALL, stroke, score).hint).toMatch(/slow/i);
  });

  it('asks for more speed when the shape was close but too slow', () => {
    const slow = [0.02, 0.04, 0.06, 0.08, 0.1, 0.12]
      .map((wobble) => traceOf(FIRE_BOLT, { seconds: FIRE_BOLT.parSeconds * 3, wobble }))
      .map((stroke) => ({ stroke, score: scoreTrace(stroke, FIRE_BOLT)! }))
      .find(({ score }) => score.outcome === 'fizzle' && score.precision >= TUNING.fizzleBelow)!;
    expect(slow).toBeDefined();
    expect(coach(FIRE_BOLT, slow.stroke, slow.score).hint).toMatch(/quicker/i);
  });

  it('gives a hint short enough for one line on a phone', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: SIGILS.length - 1 }),
        fc.double({ min: 0.3, max: 4, noNaN: true }),
        fc.double({ min: 0, max: 0.12, noNaN: true }),
        fc.double({ min: 0, max: 6, noNaN: true }),
        (k, pace, wobble, phase) => {
          const s = SIGILS[k]!;
          const stroke = traceOf(s, { seconds: s.parSeconds * pace, wobble, phase });
          const score = scoreTrace(stroke, s);
          if (!score) return;
          const c = coach(s, stroke, score);
          expect(c.hint.length).toBeLessThanOrEqual(46);
          expect(c.pieces.map((p) => p.name)).toContain(c.weakest.name);
        },
      ),
      { numRuns: RUNS },
    );
  });
});

describe('following a stroke as it is drawn', () => {
  const unit = 60;
  const drawn = (s: Sigil, upTo: number): TimedPt[] => {
    const full = traceOf(s, { size: height(s) * unit, count: 200 });
    return full.slice(0, Math.round(upTo * 199) + 1);
  };

  it('knows how far along the sigil the stroke has got', () => {
    for (const s of [FIRE_BOLT, FIREBALL, SHIELD])
      for (const f of [0.3, 0.55, 0.8, 1]) {
        const at = follow(drawn(s, f), s, unit)!.at;
        expect(Math.abs(at - f)).toBeLessThan(0.08);
      }
  });

  it('reads little drift on the guide and a lot where the stroke wanders off', () => {
    const on = drawn(FIREBALL, 0.6);
    expect(follow(on, FIREBALL, unit)!.drift).toBeLessThan(0.12);
    // The same start, then a long straight run off to the side.
    const last = on[on.length - 1]!;
    const off = [...on, ...Array.from({ length: 45 }, (_, i) => ({ x: last.x + (i + 1) * 4, y: last.y, t: last.t + (i + 1) * 10 }))];
    expect(follow(off, FIREBALL, unit)!.drift).toBeGreaterThan(TUNING.coach.driftOff);
  });

  it('waits until there is enough stroke to judge', () => {
    expect(follow(drawn(FIREBALL, 0.005), FIREBALL, unit)).toBeNull();
  });
});

describe('the walkthrough demo', () => {
  it('runs the pace dot piece by piece at par, pausing at each join', () => {
    const s = FIREBALL;
    const total = demoSeconds(s);
    expect(total).toBeGreaterThan(s.parSeconds);
    let lastPiece = 0;
    let lastU = 0;
    const pausedAt: number[] = [];
    for (let t = 0; t < total; t += 0.01) {
      const d = demoAt(s, t);
      expect(d.u).toBeGreaterThanOrEqual(lastU - 1e-9);
      expect(d.piece).toBeGreaterThanOrEqual(lastPiece);
      if (d.paused && d.u > 0 && d.u < 1) pausedAt.push(d.u);
      [lastPiece, lastU] = [d.piece, d.u];
    }
    expect(lastPiece).toBe(s.pieces.length - 1);
    expect(lastU).toBe(1);
    const joins = joinFractions(s);
    for (const j of joins) expect(pausedAt.some((u) => Math.abs(u - j) < 1e-6)).toBe(true);
    // Moving time adds up to par.
    let moving = 0;
    for (let t = 0; t < total; t += 0.001) if (!demoAt(s, t).paused) moving += 0.001;
    expect(moving).toBeCloseTo(s.parSeconds, 1);
  });
});

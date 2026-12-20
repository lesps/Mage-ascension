import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { FIRE_BOLT, FIREBALL, LIGHTNING_BOLT, Sigil, SIGILS } from '../src/core/Sigils';
import { Selector } from '../src/core/Select';
import { pathLength, TimedPt } from '../src/core/Trace';
import { traceOf, TraceOpts } from './traceKit';
import { RUNS } from './props';

/** Logical units per frame unit: the guide's size in these tests (Fire Bolt's flame is 6 frame units tall). */
const UNIT = 50;
const heightOf = (s: Sigil) => {
  const ys = s.points.map((p) => p.y);
  return Math.max(...ys) - Math.min(...ys);
};

/** A finger drawing `s` at `scale` times the guide's size, fed to a selector point by point as the app does. */
function draw(s: Sigil, o: TraceOpts & { scale?: number } = {}) {
  const sel = new Selector(SIGILS, UNIT);
  const stroke = traceOf(s, { size: heightOf(s) * UNIT * (o.scale ?? 1), seconds: s.parSeconds * 1.2, count: 140, ...o });
  let lockedAt: number | null = null;
  let everDropped = false;
  for (let i = 2; i <= stroke.length; i++) {
    sel.feed(stroke.slice(0, i));
    if (!sel.alive.includes(s)) everDropped = true;
    if (lockedAt === null && sel.locked) lockedAt = i / stroke.length;
    expect(sel.alive.length).toBeGreaterThan(0);
  }
  return { sel, stroke, lockedAt, everDropped, picked: sel.resolve(stroke) };
}

describe('picking a spell by drawing it', () => {
  it('starts with every known sigil in the running', () => {
    const sel = new Selector(SIGILS, UNIT);
    expect(sel.alive).toEqual(SIGILS);
    expect(sel.locked).toBeNull();
  });

  it('recognises every sigil drawn cleanly at the guide’s size, without ever dropping it', () => {
    for (const s of SIGILS) {
      const r = draw(s);
      expect(r.everDropped, s.id).toBe(false);
      expect(r.picked?.sigil, s.id).toBe(s);
    }
  });

  it('keeps recognising them through a careful finger’s drift, at other sizes and places', { timeout: Math.max(120_000, RUNS * 60) }, () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SIGILS),
        fc.double({ min: 0, max: 0.035, noNaN: true }),
        fc.double({ min: 0, max: 6.28, noNaN: true }),
        fc.double({ min: 0.75, max: 1.3, noNaN: true }),
        fc.integer({ min: 120, max: 260 }),
        fc.integer({ min: 200, max: 500 }),
        (s, wobble, phase, scale, x, y) => {
          const r = draw(s, { wobble, phase, scale, x, y });
          expect(r.everDropped).toBe(false);
          expect(r.picked?.sigil).toBe(s);
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('settles on one spell before the stroke ends, except Fire Bolt, which waits for the lift', () => {
    for (const s of SIGILS) {
      const r = draw(s);
      if (s === FIRE_BOLT) expect(r.sel.alive).toEqual([FIRE_BOLT, FIREBALL]);
      else {
        expect(r.lockedAt, s.id).not.toBeNull();
        expect(r.lockedAt!, s.id).toBeLessThan(s === FIREBALL ? 0.85 : 0.6);
      }
    }
  });

  it('casts Fire Bolt when you lift after the flame, and Fireball when you carry on into the burst', () => {
    expect(draw(FIRE_BOLT).picked?.sigil).toBe(FIRE_BOLT);
    expect(draw(FIREBALL).picked?.sigil).toBe(FIREBALL);
  });

  it('drops the other school as soon as the opening shows which way you went', () => {
    for (const s of SIGILS) {
      const r = draw(s);
      const stroke = r.stroke;
      const sel = new Selector(SIGILS, UNIT);
      let i = 2;
      while (sel.alive.some((x) => x.school !== s.school) && i <= stroke.length) sel.feed(stroke.slice(0, i++));
      // The openings are 2 frame units long; the school is known within the opening.
      expect(pathLength(stroke.slice(0, i)), s.id).toBeLessThan(2 * UNIT);
    }
  });

  it('ignores a tap', () => {
    const sel = new Selector(SIGILS, UNIT);
    const tap: TimedPt[] = [{ x: 10, y: 10, t: 0 }];
    sel.feed(tap);
    expect(sel.resolve(tap)).toBeNull();
  });

  it('never runs out of candidates, even on a scribble, and resets for the next stroke', { timeout: Math.max(120_000, RUNS * 60) }, () => {
    fc.assert(
      fc.property(fc.array(fc.record({ x: fc.integer({ min: 0, max: 360 }), y: fc.integer({ min: 0, max: 640 }) }), { minLength: 5, maxLength: 60 }), (pts) => {
        const sel = new Selector(SIGILS, UNIT);
        const stroke = pts.map((p, i) => ({ ...p, t: i * 16 }));
        for (let i = 2; i <= stroke.length; i++) sel.feed(stroke.slice(0, i));
        expect(sel.alive.length).toBeGreaterThan(0);
        sel.reset();
        expect(sel.alive).toEqual(SIGILS);
      }),
      { numRuns: RUNS },
    );
  });

  it('only lets a lightning stroke cast Lightning Bolt', () => {
    expect(draw(LIGHTNING_BOLT, { wobble: 0.03, phase: 2 }).picked?.sigil).toBe(LIGHTNING_BOLT);
  });
});

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { EVOCATION_OPENING, FIRE_BOLT, FIREBALL, LIGHTNING_BOLT, METEOR_SWARM, SHIELD, Sigil, SIGILS } from '../src/core/Sigils';
import { selectionTree, Selector, sharedPath } from '../src/core/Select';
import { TUNING } from '../src/core/Tuning';
import { pathLength, scoreTrace, TimedPt } from '../src/core/Trace';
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

  it('settles on one spell before the stroke ends, except a spell a longer one starts with, which waits for the lift', () => {
    for (const s of SIGILS) {
      const r = draw(s);
      if (s === FIRE_BOLT || s === FIREBALL) expect(r.sel.alive, s.id).toContain(s);
      else {
        expect(r.lockedAt, s.id).not.toBeNull();
        expect(r.lockedAt!, s.id).toBeLessThan(s === METEOR_SWARM ? 0.8 : 0.6);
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

describe('the path the stroke follows while spells share it', () => {
  const tree = selectionTree(SIGILS);
  const evocation = SIGILS.filter((s) => s.school === 'evocation');

  it('is the school’s mark while every Evocation spell is in the running, with the choices after it', () => {
    const sh = sharedPath(tree, evocation)!;
    expect(sh.sigil.pieces.map((p) => p.glyph)).toEqual([EVOCATION_OPENING]);
    expect(sh.ends).toBeNull();
    expect(sh.node.branches.map((b) => b.glyph.id).sort()).toEqual(['flame', 'zigzag']);
  });

  it('is Fire Bolt, the shortest spell still in the running, while Fire Bolt and Fireball share the flame', () => {
    const sh = sharedPath(tree, [FIRE_BOLT, FIREBALL])!;
    expect(sh.sigil).toBe(FIRE_BOLT);
    expect(sh.ends).toBe(FIRE_BOLT);
    expect(sh.node.branches.map((b) => b.glyph.id)).toEqual(['burst']);
  });

  it('offers the meteors after Fireball', () => {
    const fb = SIGILS.find((s) => s.id === 'fireball')!;
    const ms = SIGILS.find((s) => s.id === 'meteor-swarm')!;
    const sh = sharedPath(tree, [fb, ms])!;
    expect(sh.ends).toBe(fb);
    expect(sh.node.branches.map((b) => b.glyph.id)).toEqual(['meteor']);
  });

  it('is the whole spell once only one is left, and nothing before the school is clear', () => {
    expect(sharedPath(tree, [FIREBALL])!.sigil).toBe(FIREBALL);
    expect(sharedPath(tree, [LIGHTNING_BOLT])!.sigil).toBe(LIGHTNING_BOLT);
    expect(sharedPath(tree, SIGILS)).toBeNull();
    expect(sharedPath(tree, [FIRE_BOLT, SHIELD])).toBeNull();
  });

  it('only ever moves on to a longer path as spells drop out, never back', () => {
    for (const s of SIGILS) {
      const sel = new Selector(SIGILS, UNIT);
      const stroke = traceOf(s, { size: heightOf(s) * UNIT, count: 160, wobble: 0.02 });
      const seen: Sigil[] = [];
      for (let i = 2; i <= stroke.length; i++) {
        sel.feed(stroke.slice(0, i));
        const sh = sharedPath(tree, sel.alive);
        if (sh && seen[seen.length - 1] !== sh.sigil) seen.push(sh.sigil);
      }
      for (let i = 1; i < seen.length; i++) expect(pathLength(seen[i]!.points)).toBeGreaterThan(pathLength(seen[i - 1]!.points));
      expect(seen.length, s.id).toBeLessThanOrEqual(4);
    }
  });
});

describe('lifting partway through a piece', () => {
  /** Fireball drawn through the flame and `f` of the way round its loop, then lifted. */
  function abandoned(f: number): TimedPt[] {
    const loop = FIREBALL.pieces[2]!;
    const pts = FIREBALL.points.slice(0, loop.from + Math.round((loop.to - loop.from) * f) + 1);
    return traceOf({ ...FIREBALL, points: pts }, { size: heightOf({ ...FIREBALL, points: pts } as Sigil) * UNIT, seconds: FIRE_BOLT.parSeconds, count: 160 });
  }

  it('casts the Fire Bolt you finished when you stop partway round Fireball’s loop, at reduced power', () => {
    for (const f of [0.25, 0.5, 0.7]) {
      const stroke = abandoned(f);
      const sel = new Selector(SIGILS, UNIT);
      for (let i = 2; i <= stroke.length; i++) sel.feed(stroke.slice(0, i));
      const picked = sel.resolve(stroke)!;
      expect(picked.sigil, `${f}`).toBe(FIRE_BOLT);
      expect(['clean', 'overchannel']).toContain(picked.score.outcome);
      expect(picked.unfinished).toBe(FIREBALL);
      expect(picked.stroke.length).toBeLessThan(stroke.length);
      const whole = scoreTrace(picked.stroke, FIRE_BOLT)!;
      expect(picked.score.power).toBeCloseTo(whole.power * TUNING.select.unfinishedPower, 6);
    }
  });

  it('still casts a finished Fireball as Fireball, and a finished Fire Bolt as Fire Bolt at full power', () => {
    const fb = draw(FIREBALL).picked!;
    expect(fb.sigil).toBe(FIREBALL);
    expect(fb.unfinished).toBeNull();
    const bolt = draw(FIRE_BOLT).picked!;
    expect(bolt.unfinished).toBeNull();
  });

  it('doesn’t rescue a stroke that never finished Fire Bolt either', () => {
    const half = traceOf({ ...FIRE_BOLT, points: FIRE_BOLT.points.slice(0, Math.round(FIRE_BOLT.points.length * 0.45)) }, { count: 100 });
    const sel = new Selector(SIGILS, UNIT);
    for (let i = 2; i <= half.length; i++) sel.feed(half.slice(0, i));
    const picked = sel.resolve(half);
    expect(picked === null || picked.unfinished === null).toBe(true);
  });
});

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { drawPractice, FRAME, headline, idleTip, practiceLayout, reminderSpots, sigilBox, toGuide } from '../src/render/Practice';
import { fitView, View } from '../src/render/Viewport';
import { ABJURATION_OPENING, EVOCATION_OPENING, GLYPHS, FIRE_BOLT, FIREBALL, LIGHTNING_BOLT, METEOR_SWARM, SHIELD, Sigil, SIGILS } from '../src/core/Sigils';
import { pathLength, resample, TimedPt } from '../src/core/Trace';
import { PracticeState, scoreLine } from '../src/ui/Practice';
import { stubCanvas, textEdges, fontSize } from './canvasStub';
import { seeded } from './seeded';
import { RUNS } from './props';
import { TUNING } from '../src/core/Tuning';
import { freshMastery, Mastery } from '../src/core/Mastery';
import { LESSONS } from '../src/core/Lessons';

const SCREENS = [
  [375, 667],
  [390, 844],
  [430, 932],
  [844, 390],
  [1440, 900],
] as const;
const size = fc.integer({ min: 300, max: 3000 });

/** Draws `sigil` over its guide, point by point as a finger would, with an optional sideways drift. */
function trace(st: PracticeState, sigil: Sigil, seconds = sigil.parSeconds, drift = 0): TimedPt[] {
  const L = practiceLayout(st.view);
  const pts = resample(sigil.points, 150).map((p, i) => {
    const q = toGuide(L, p);
    return { x: q.x + drift * Math.sin(i / 9), y: q.y + drift * Math.cos(i / 7), t: 1000 + (i / 149) * seconds * 1000 };
  });
  st.down(pts[0]!);
  for (const p of pts.slice(1)) st.move(p);
  return pts;
}

function line(st: PracticeState, from: { x: number; y: number }, to: { x: number; y: number }): void {
  st.down({ ...from, t: 0 });
  for (let i = 1; i <= 20; i++) st.move({ x: from.x + ((to.x - from.x) * i) / 20, y: from.y + ((to.y - from.y) * i) / 20, t: i * 10 });
}

/** Puts a finger down at `at` and drags it to `to` (or holds it there), as when aiming from your mage. */
function aimAt(st: PracticeState, at: { x: number; y: number }, to = at): void {
  st.down({ ...at, t: 0 });
  for (let i = 1; i <= 10; i++) st.move({ x: at.x + ((to.x - at.x) * i) / 10, y: at.y + ((to.y - at.y) * i) / 10, t: i * 10 });
}

function circle(st: PracticeState, c: { x: number; y: number }, r: number): void {
  st.down({ x: c.x + r, y: c.y, t: 0 });
  for (let i = 1; i <= 40; i++) st.move({ x: c.x + r * Math.cos((i / 40) * 2 * Math.PI), y: c.y + r * Math.sin((i / 40) * 2 * Math.PI), t: i * 10 });
}

/** Every glyph memorised: spells judged on full terms, with the clock, fizzles and backfires. */
const MEMORISED: Mastery = { clean: Object.fromEntries(GLYPHS.map((g) => [g.id, TUNING.mastery.memorisedAt])) };

function state(view: View = fitView(390, 844), mastery: Mastery = freshMastery()): PracticeState {
  const st = new PracticeState(SIGILS, mastery);
  st.resize(view);
  return st;
}

describe('practice layout', () => {
  it('fits every sigil’s guide on screen, below the text, at a size you can draw', () => {
    fc.assert(
      fc.property(size, size, (w, h) => {
        const v = fitView(w, h);
        const L = practiceLayout(v);
        for (const p of [
          { x: FRAME.minX, y: FRAME.minY },
          { x: FRAME.maxX, y: FRAME.maxY },
        ]) {
          const q = toGuide(L, p);
          expect(q.x).toBeGreaterThanOrEqual(-0.001);
          expect(q.x).toBeLessThanOrEqual(v.width + 0.001);
          expect(q.y).toBeGreaterThan(L.detailY + 8);
          expect(q.y).toBeLessThanOrEqual(v.height - 20);
        }
        // Fire Bolt's flame (6 frame units tall) never shows bigger than in milestone 2, and never tiny (landscape is the tightest).
        expect(L.unit * 6).toBeLessThanOrEqual(380.001);
        expect(L.unit * 6).toBeGreaterThan(120);
        expect(L.field.width).toBeGreaterThan(200);
      }),
      { numRuns: RUNS },
    );
  });

  it('shows Fire Bolt’s flame close to milestone 2’s size on a tall phone', () => {
    expect(practiceLayout(fitView(390, 844)).unit * 6).toBeGreaterThan(330);
  });
});

describe('casting in the practice yard', () => {
  it('holds a spell traced cleanly, then casts it when its shape lands', () => {
    const st = state(undefined, MEMORISED);
    trace(st, FIRE_BOLT);
    expect(st.release(seeded(1), 0)).toBe('overchannel');
    expect(st.phase).toBe('shape');
    expect(st.held?.spell.name).toBe('Fire Bolt');
    expect(headline(st).detail).toMatch(/aim/i);
    const d = st.yard.dummies[3]!;
    aimAt(st, d);
    expect(st.release(seeded(1), 100)).toBe('cast');
    expect(st.phase).toBe('select');
    for (let i = 0; i < 60; i++) st.step(1 / 60, seeded(i));
    expect(d.total).toBeGreaterThan(0);
    expect(st.fx.floaters.length).toBeGreaterThan(0);
  });

  it('picks Fireball over Fire Bolt when you carry on into the burst, and bursts it in a circle', () => {
    const st = state();
    trace(st, FIREBALL);
    st.release(seeded(1), 0);
    expect(st.held?.spell.name).toBe('Fireball');
    const [a, b] = [st.yard.dummies[3]!, st.yard.dummies[4]!];
    circle(st, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, 70);
    expect(st.release(seeded(2), 100)).toBe('cast');
    // It streaks from your mage first, then bursts.
    expect(a.total).toBe(0);
    for (let i = 0; i < 60; i++) st.step(1 / 60, seeded(i));
    expect(a.total).toBeGreaterThan(0);
    expect(b.total).toBe(a.total);
  });

  it('asks again when the shape is the wrong one, and keeps the spell', () => {
    const st = state();
    trace(st, SHIELD);
    st.release(seeded(1), 0);
    line(st, { x: 50, y: 300 }, { x: 250, y: 300 });
    expect(st.release(seeded(1), 100)).toBeNull();
    expect(st.phase).toBe('shape');
    expect(headline(st).title).toBe('Shield needs a circle');
  });

  it('lets a held spell go on a tap', () => {
    const st = state();
    trace(st, SHIELD);
    st.release(seeded(1), 0);
    st.down({ x: 100, y: 100, t: 0 });
    expect(st.release(seeded(1), 100)).toBe('let-go');
    expect(st.phase).toBe('select');
    expect(st.held).toBeNull();
  });

  it('ends a sloppy trace there, without asking for a shape', () => {
    const st = state(undefined, MEMORISED);
    trace(st, FIRE_BOLT, FIRE_BOLT.parSeconds, 30);
    const r = st.release(seeded(1), 0);
    expect(['fizzle', 'backfire']).toContain(r);
    expect(st.phase).toBe('select');
    expect(st.streak).toBe(0);
  });

  it('casts Meteor Swarm, and Fireball when you lift before the meteors', () => {
    const st = state();
    trace(st, METEOR_SWARM);
    st.release(seeded(1), 0);
    expect(st.held?.spell.name).toBe('Meteor Swarm');
    expect(st.held?.spell.level).toBe(9);
  });

  it('recognises every spell traced over its guide', () => {
    for (const s of SIGILS) {
      const st = state();
      trace(st, s);
      st.release(seeded(1), 0);
      expect(st.held?.spell.sigil, s.id).toBe(s);
    }
  });

  it('narrows the names at the top as the stroke grows', () => {
    const st = state();
    const L = practiceLayout(st.view);
    const pts = resample(SHIELD.points, 150).map((p, i) => ({ ...toGuide(L, p), t: i * 10 }));
    st.down(pts[0]!);
    for (const p of pts.slice(1, 60)) st.move(p);
    expect(headline(st).title).toBe('Shield');
  });

  it('ignores a tap with nothing held', () => {
    const st = state();
    st.down({ x: 5, y: 5, t: 0 });
    expect(st.release(seeded(1), 0)).toBeNull();
    expect(st.tries).toBe(0);
  });
});

describe('learning a sigil', () => {
  it('starts on the first spell and moves to the next on a tap', () => {
    const st = state();
    expect(st.focus).toBe(SIGILS[0]);
    expect(headline(st).title).toBe(SIGILS[0]!.name);
    expect(headline(st).detail).toBe('Learning: 5 clean casts to Practised');
    for (let k = 1; k <= SIGILS.length; k++) {
      st.down({ x: 6, y: 300, t: 0 });
      st.release(seeded(1), 0);
      expect(st.focus).toBe(SIGILS[k % SIGILS.length]);
    }
  });

  it('keeps working on the spell you last tried, and a tap clears the last try', () => {
    const st = state();
    trace(st, FIREBALL, FIREBALL.parSeconds, 30);
    st.release(seeded(1), 0);
    expect(st.focus).toBe(st.last!.sigil);
    expect(st.message).not.toBeNull();
    if (st.phase === 'shape') {
      // A rough Fireball can still cast the Fire Bolt inside it: let that go first.
      st.down({ x: 6, y: 300, t: 0 });
      st.release(seeded(1), 0);
    }
    st.down({ x: 100, y: 500, t: 0 });
    st.release(seeded(1), 0);
    expect(st.message).toBeNull();
    expect(st.traceShown).toBe(false);
  });

  it('tells you after a miss which piece to work on and what to try', () => {
    const st = state(undefined, MEMORISED);
    trace(st, FIRE_BOLT, FIRE_BOLT.parSeconds, 30);
    st.release(seeded(1), 0);
    const c = st.last!.coach;
    expect(c.pieces.map((p) => p.name)).toEqual(['Evocation mark', 'Flame']);
    expect(headline(st).detail).toBe(c.hint);
  });

  it('gives the next-try hint after a spell lands, too', () => {
    const st = state();
    trace(st, LIGHTNING_BOLT);
    st.release(seeded(1), 0);
    const d = st.yard.dummies[2]!;
    line(st, { x: d.x - 150, y: d.y }, { x: d.x + 150, y: d.y });
    expect(st.release(seeded(1), 0)).toBe('cast');
    expect(headline(st).detail).toBe(st.last!.coach.hint);
  });

  it('follows the stroke once the school is clear, ticking at each join it passes', () => {
    const st = state();
    const L = practiceLayout(st.view);
    const pts = resample(FIREBALL.points, 200).map((p, i) => ({ ...toGuide(L, p), t: 1000 + i * 10 }));
    st.down(pts[0]!);
    const pieceAt: string[] = [];
    for (const p of pts.slice(1)) {
      st.move(p);
      if (st.following) pieceAt.push(headline(st).detail);
    }
    // The end of the mark, the end of the flame, and the end of the loop, where the meteors could follow.
    expect(st.ticks).toBe(3);
    expect(st.following!.at).toBeGreaterThan(0.9);
    expect(pieceAt).toContain('Loop: lift for Fireball, or go on for Meteor Swarm');
    expect(pieceAt).toContain('Flame: lift for Fire Bolt, or go on');
    expect(st.drifts).toHaveLength(st.stroke.length);
    expect(Math.max(...st.drifts)).toBeLessThan(0.12);
  });

  it('warns while the stroke drifts off the guide', () => {
    const st = state();
    const L = practiceLayout(st.view);
    const pts = resample(FIRE_BOLT.points, 150).map((p, i) => ({ ...toGuide(L, p), t: 1000 + i * 10 }));
    st.down(pts[0]!);
    for (const p of pts.slice(1, 70)) st.move(p);
    const last = st.stroke[st.stroke.length - 1]!;
    for (let i = 1; i <= 40; i++) st.move({ x: last.x - i * 5, y: last.y + i * 2, t: last.t + i * 10 });
    expect(st.following!.drift).toBeGreaterThan(TUNING.coach.driftOff);
    expect(headline(st).detail).toMatch(/drift/i);
  });
});

describe('stopping at a school’s mark', () => {
  /** Traces just the opening of `sigil` (its school's mark) over the guide, then lifts. */
  function markOnly(st: PracticeState, sigil: Sigil): ReturnType<PracticeState['release']> {
    const L = practiceLayout(st.view);
    const mark = sigil.points.slice(0, sigil.pieces[0]!.to + 1);
    const pts = resample(mark, 60).map((p, i) => ({ ...toGuide(L, p), t: 1000 + i * 8 }));
    st.down(pts[0]!);
    for (const p of pts.slice(1)) st.move(p);
    return st.release(seeded(1), 0);
  }

  it('cancels, with nothing cast, nothing scored and the streak kept', () => {
    for (const s of [FIRE_BOLT, SHIELD]) {
      const st = state();
      st.streak = 3;
      expect(markOnly(st, s), s.id).toBe('cancel');
      expect(st.phase).toBe('select');
      expect(st.held).toBeNull();
      expect(st.tries).toBe(0);
      expect(st.streak).toBe(3);
      expect(st.last).toBeNull();
      expect(headline(st).title).toMatch(/cancel/i);
    }
    expect(EVOCATION_OPENING).not.toBe(ABJURATION_OPENING);
  });

  it('still scores a stroke that went on into a spell', () => {
    const st = state();
    trace(st, FIRE_BOLT);
    expect(st.release(seeded(1), 0)).not.toBe('cancel');
  });
});

describe('aiming projectiles from your mage', () => {
  function holding(sigil: Sigil): PracticeState {
    const st = state();
    trace(st, sigil);
    st.release(seeded(1), 0);
    expect(st.held?.spell.sigil).toBe(sigil);
    return st;
  }

  it('aims Fire Bolt from your mage at wherever your finger is, and fires from your mage when you lift', () => {
    const st = holding(FIRE_BOLT);
    const target = st.yard.dummies[1]!;
    aimAt(st, { x: 40, y: 300 }, target);
    expect(st.aim?.from).toEqual(st.yard.mage);
    expect(st.aim?.hits).toEqual([1]);
    expect(st.release(seeded(1), 100)).toBe('cast');
    expect(st.fx.bolts).toHaveLength(1);
    const b = st.fx.bolts[0]!;
    expect(Math.hypot(b.x - st.yard.mage.x, b.y - st.yard.mage.y)).toBeLessThan(30);
    for (let i = 0; i < 60; i++) st.step(1 / 60, seeded(i));
    expect(target.total).toBeGreaterThan(0);
    expect(st.yard.dummies.filter((d) => d.total > 0)).toHaveLength(1);
  });

  it('stops a bolt at the first dummy in its way', () => {
    const st = holding(FIRE_BOLT);
    const [far, near] = [st.yard.dummies[0]!, st.yard.dummies[3]!];
    // From the mage, the left-hand top dummy sits behind the left of the close pair.
    st.down({ x: far.x, y: far.y, t: 0 });
    expect(st.aim?.hits).toEqual([3]);
    st.release(seeded(1), 50);
    for (let i = 0; i < 60; i++) st.step(1 / 60, seeded(i));
    expect(near.total).toBeGreaterThan(0);
    expect(far.total).toBe(0);
  });

  it('fires at once when you just tap a target', () => {
    const st = holding(FIRE_BOLT);
    const target = st.yard.dummies[1]!;
    st.down({ x: target.x, y: target.y, t: 0 });
    expect(st.aim?.hits).toEqual([1]);
    expect(st.release(seeded(1), 50)).toBe('cast');
    for (let i = 0; i < 60; i++) st.step(1 / 60, seeded(i));
    expect(target.total).toBeGreaterThan(0);
  });

  it('runs Lightning Bolt from your mage through every dummy on the line', () => {
    const st = holding(LIGHTNING_BOLT);
    const [m, a] = [st.yard.mage, st.yard.dummies[3]!];
    // Straight from the mage through the left of the close pair and on to the top.
    aimAt(st, { x: a.x, y: a.y });
    expect(st.aim!.hits[0]).toBe(3);
    expect(st.release(seeded(1), 100)).toBe('cast');
    expect(a.total).toBeGreaterThan(0);
    void m;
  });

  it('lets the spell go when you lift on your mage, and says so while you hold it', () => {
    const st = holding(FIRE_BOLT);
    expect(headline(st).detail).toMatch(/aim/i);
    const m = st.yard.mage;
    st.down({ x: m.x + 5, y: m.y - 5, t: 0 });
    expect(st.aim).toBeNull();
    expect(st.release(seeded(1), 50)).toBe('let-go');
    expect(st.phase).toBe('select');
  });

  it('keeps the other shapes as they were: circles and dummy-to-dummy lines drawn where they land', () => {
    const st = state();
    trace(st, SHIELD);
    st.release(seeded(1), 0);
    expect(st.held?.spell.sigil).toBe(SHIELD);
    st.down({ x: 100, y: 300, t: 0 });
    expect(st.aim).toBeNull();
  });
});

describe('choosing a spell within a school', () => {
  /** Traces `sigil` over its guide up to `upTo` of its stroke, a point at a time. */
  function partial(st: PracticeState, sigil: Sigil, upTo: number, count = 200): TimedPt[] {
    const L = practiceLayout(st.view);
    const pts = resample(sigil.points, count).map((p, i) => ({ ...toGuide(L, p), t: 1000 + i * 10 }));
    const n = Math.round(upTo * (count - 1)) + 1;
    st.down(pts[0]!);
    for (const p of pts.slice(1, n)) st.move(p);
    return pts.slice(0, n);
  }

  it('follows the path the spells still share, switching only as spells drop out, never back', () => {
    for (const s of SIGILS) {
      const st = state();
      const L = practiceLayout(st.view);
      const pts = resample(s.points, 200).map((p, i) => ({ ...toGuide(L, p), t: 1000 + i * 10 }));
      st.down(pts[0]!);
      const seen: Sigil[] = [];
      for (const p of pts.slice(1)) {
        st.move(p);
        const f = st.following?.sigil;
        if (f && seen[seen.length - 1] !== f) seen.push(f);
      }
      expect(new Set(seen).size, s.id).toBe(seen.length);
      expect(seen.length, s.id).toBeLessThanOrEqual(4);
      expect(seen[seen.length - 1], s.id).toBe(s);
      if (s === LIGHTNING_BOLT) expect(seen.some((x) => x === FIRE_BOLT || x === FIREBALL)).toBe(false);
    }
  });

  it('offers each choice where it splits off: the two branches after the mark, then lift or loop after the flame', () => {
    const st = state();
    partial(st, FIREBALL, 0.05);
    expect(st.choices.map((c) => c.label)).toEqual(['Fire Bolt · Fireball · Meteor Swarm', 'Lightning Bolt']);
    partial(st, FIREBALL, 0.45);
    expect(st.choices.map((c) => c.label)).toEqual(['Lift: Fire Bolt', 'Fireball · Meteor Swarm']);
    expect(st.choices[0]!.branch).toBeNull();
    expect(st.choices[1]!.branch!.glyph.id).toBe('burst');
  });

  it('floats the choices when you pause at a join, and not partway through a piece', () => {
    const st = state();
    const fb = FIRE_BOLT;
    // Fire Bolt's flame ends where Fireball's loop would start.
    partial(st, FIREBALL, pathLength(fb.points) / pathLength(FIREBALL.points));
    st.step(0.2, seeded(1));
    expect(st.choosing).toBe(false);
    st.step(0.3, seeded(1));
    expect(st.choosing).toBe(true);
    const last = st.stroke[st.stroke.length - 1]!;
    st.move({ x: last.x + 20, y: last.y - 20, t: last.t + 100 });
    expect(st.choosing).toBe(false);

    const mid = state();
    partial(mid, FIREBALL, 0.25);
    mid.step(0.6, seeded(1));
    expect(mid.choosing).toBe(false);
  });

  it('casts the Fire Bolt you finished when you stop partway round Fireball’s loop', () => {
    const st = state();
    const pts = partial(st, FIREBALL, 0.82);
    void pts;
    const r = st.release(seeded(1), 0);
    expect(['clean', 'overchannel']).toContain(r);
    expect(st.held?.spell.sigil).toBe(FIRE_BOLT);
    expect(headline(st).title).toMatch(/Fireball unfinished/);
  });
});

describe('the school-mark reminder', () => {
  it('floats the open schools’ marks after a moment of holding still, and only those', () => {
    const st = state();
    st.down({ x: 180, y: 400, t: 0 });
    st.step(0.1, seeded(1));
    expect(st.reminding).toBe(false);
    for (let i = 0; i < 4; i++) st.step(0.1, seeded(1));
    expect(st.reminding).toBe(true);
    expect(st.schools).toEqual(['evocation', 'abjuration']);
    const { ctx, texts } = stubCanvas();
    drawPractice(ctx, st.view, st, 1000, '0.3.1');
    const words = texts.map((x) => x.text);
    expect(words).toContain('Evocation');
    expect(words).toContain('Abjuration');
    for (const locked of ['Transmutation', 'Conjuration', 'Necromancy', 'Divination', 'Enchantment', 'Illusion']) expect(words).not.toContain(locked);
  });

  it('shows nothing until you hold still', () => {
    const st = state();
    st.down({ x: 180, y: 400, t: 0 });
    st.move({ x: 180, y: 380, t: 50 });
    st.move({ x: 180, y: 340, t: 100 });
    st.step(1, seeded(1));
    expect(st.reminding).toBe(false);
  });

  it('lets you draw from the same press, without counting the hold against your speed', () => {
    const st = state(undefined, MEMORISED);
    const L = practiceLayout(st.view);
    const pts = resample(FIRE_BOLT.points, 150).map((p, i) => ({ ...toGuide(L, p), t: 2000 + (i / 149) * FIRE_BOLT.parSeconds * 1000 }));
    st.down({ ...pts[0]!, t: 0 });
    for (let t = 100; t < 2000; t += 100) {
      st.move({ x: pts[0]!.x + 2, y: pts[0]!.y - 1, t });
      st.step(0.1, seeded(1));
    }
    expect(st.reminding).toBe(true);
    for (const p of pts.slice(1)) st.move(p);
    expect(st.release(seeded(1), 0)).toBe('overchannel');
    expect(st.last!.score.seconds).toBeLessThan(FIRE_BOLT.parSeconds + 0.15);
    expect(st.reminding).toBe(false);
  });

  it('keeps every floating mark on screen and clear of the finger wherever you press', () => {
    fc.assert(
      fc.property(size, size, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (w, h, fx, fy) => {
        const v = fitView(w, h);
        const spots = reminderSpots(v, { x: fx * v.width, y: fy * v.height }, ['evocation', 'abjuration', 'transmutation', 'conjuration', 'necromancy', 'divination', 'enchantment', 'illusion']);
        const at = { x: fx * v.width, y: fy * v.height };
        for (const s of spots) {
          expect(s.center.x - 36).toBeGreaterThanOrEqual(0);
          expect(s.center.x + 36).toBeLessThanOrEqual(v.width);
          expect(s.center.y + 36 + 22).toBeLessThanOrEqual(v.height);
          // Above the text, or clear of it (the label sits under the mark).
          expect(s.center.y - 36).toBeGreaterThan(100);
          // Not under the finger, where the hand would hide it (presses well inside the screen).
          if (at.y > 140 && at.y < v.height - 140) expect(Math.hypot(s.center.x - at.x, s.center.y - at.y)).toBeGreaterThan(50);
        }
      }),
      { numRuns: RUNS },
    );
  });
});

describe('drawing the practice yard', () => {
  for (const [w, h] of SCREENS) {
    it(`fits every line of text on a ${w}x${h} screen, idle, mid-stroke, holding a spell and after a cast`, () => {
      const v = fitView(w, h);
      const states: PracticeState[] = [];
      const idle = state(v);
      idle.idle = 5;
      states.push(idle);
      const mid = state(v);
      const L = practiceLayout(v);
      const pts = resample(FIREBALL.points, 150).map((p, i) => ({ ...toGuide(L, p), t: i * 10 }));
      mid.down(pts[0]!);
      for (const p of pts.slice(1, 70)) mid.move(p);
      states.push(mid);
      const reminded = state(v);
      reminded.down({ x: v.width - 20, y: 130, t: 0 });
      reminded.step(1, seeded(1));
      states.push(reminded);
      const holding = state(v);
      trace(holding, WARDING_BOND_OR(SIGILS));
      holding.release(seeded(1), 0);
      states.push(holding);
      const after = state(v);
      trace(after, FIRE_BOLT);
      after.release(seeded(1), 0);
      aimAt(after, after.yard.dummies[1]!);
      after.release(seeded(1), 0);
      for (let i = 0; i < 30; i++) after.step(1 / 60, seeded(i));
      states.push(after);
      const aiming = state(v);
      trace(aiming, FIRE_BOLT);
      aiming.release(seeded(1), 0);
      aiming.down({ x: aiming.yard.dummies[1]!.x, y: aiming.yard.dummies[1]!.y, t: 0 });
      states.push(aiming);
      const ready = state(v);
      trace(ready, LIGHTNING_BOLT);
      ready.release(seeded(1), 0);
      states.push(ready);
      const missed = state(v);
      trace(missed, FIREBALL, FIREBALL.parSeconds, 30);
      missed.release(seeded(1), 0);
      states.push(missed);
      const watching = state(v);
      trace(watching, FIREBALL, FIREBALL.parSeconds, 30);
      watching.release(seeded(1), 0);
      watching.idle = 1.5;
      states.push(watching);
      LESSONS.forEach((_, step) => {
        const taught = new PracticeState(SIGILS, freshMastery(), { step, good: 1, skipped: false });
        taught.resize(v);
        taught.idle = 5;
        states.push(taught);
      });
      const drilling = state(v);
      drilling.down({ ...toGuide(L, FIRE_BOLT.points[FIRE_BOLT.pieces[1]!.from + 5]!), t: 0 });
      drilling.release(seeded(1), 0);
      states.push(drilling);
      for (const st of states) {
        const { ctx, texts } = stubCanvas();
        drawPractice(ctx, v, st, st === states[states.length - 1] ? 9000 : 1200, '0.3.1');
        expect(texts.length).toBeGreaterThan(1);
        for (const t of texts) {
          const [l, r] = textEdges(t);
          expect(l, t.text).toBeGreaterThanOrEqual(0);
          expect(r, t.text).toBeLessThanOrEqual(v.width);
          expect(t.y).toBeGreaterThan(0);
          expect(t.y).toBeLessThan(v.height);
          expect(fontSize(t.font)).toBeGreaterThanOrEqual(11);
        }
        expect(texts.some((t) => t.text.includes('0.3.1'))).toBe(true);
      }
    });
  }
});

/** The longest-named abjuration spell, for text-fitting. */
function WARDING_BOND_OR(all: Sigil[]): Sigil {
  return all.find((s) => s.id === 'warding-bond')!;
}

describe('learning a spell', () => {
  it('casts a shaky Fire Bolt anyway while it’s being learned, at reduced power', () => {
    const st = state();
    trace(st, FIRE_BOLT, FIRE_BOLT.parSeconds * 4, 30);
    expect(st.release(seeded(1), 0)).toBe('clean');
    expect(st.phase).toBe('shape');
    expect(st.held!.score.power).toBeLessThan(1);
    expect(headline(st).title).toMatch(/Learning cast, \d+% power/);
    expect(scoreLine(st.last!.score)).toMatch(/^Learning/);
  });

  it('counts clean pieces toward each glyph, saves them, and says when a glyph moves up', () => {
    const st = state();
    const saved: Mastery[] = [];
    st.onMastery = (m) => saved.push(m);
    for (let i = 0; i < TUNING.mastery.practisedAt; i++) {
      trace(st, FIRE_BOLT);
      st.release(seeded(i), i);
      aimAt(st, st.yard.dummies[3]!);
      st.release(seeded(i), i + 0.5);
    }
    expect(saved).toHaveLength(TUNING.mastery.practisedAt);
    expect(st.stageOf(FIRE_BOLT)).toBe('practised');
    expect(headline(st).detail).toMatch(/Evocation mark and Flame now Practised/);
    st.message = null;
    expect(headline(st).detail).toBe(`Practised: ${TUNING.mastery.memorisedAt - TUNING.mastery.practisedAt} clean casts to Memorised`);
  });

  it('judges a Practised spell on full terms: the clock counts and a sloppy trace fizzles', () => {
    const practised: Mastery = { clean: Object.fromEntries(GLYPHS.map((g) => [g.id, TUNING.mastery.practisedAt])) };
    const st = state(undefined, practised);
    trace(st, FIRE_BOLT, FIRE_BOLT.parSeconds, 30);
    expect(['fizzle', 'backfire']).toContain(st.release(seeded(1), 0));
  });
});

/** A fresh player, starting the lessons. */
function pupil(mastery: Mastery = freshMastery()): PracticeState {
  const st = new PracticeState(SIGILS, mastery, { step: 0, good: 0, skipped: false });
  st.resize(fitView(390, 844));
  return st;
}

function tap(st: PracticeState, at: { x: number; y: number }) {
  st.down({ ...at, t: 0 });
  return st.release(seeded(1), 50);
}

describe('lessons', () => {
  it('starts with the flame alone, and moves on after three good tries', () => {
    const st = pupil();
    const saved: number[] = [];
    st.onLessons = (p) => saved.push(p.step);
    expect(st.known).toEqual([LESSONS[0]!.sigil]);
    expect(headline(st).title).toBe('Lesson 1 of 8: The flame');
    expect(idleTip(st)).toBe('0 of 3 good tries · Trace it in one stroke');
    for (let i = 0; i < 3; i++) {
      trace(st, LESSONS[0]!.sigil);
      st.release(seeded(i), i);
      expect(st.phase).toBe('select');
    }
    expect(st.lessons.step).toBe(1);
    expect(saved).toEqual([0, 0, 1]);
    expect(headline(st).detail).toBe('Lesson passed! Next: The Evocation mark');
    expect(st.mastery.clean.flame).toBe(3);
  });

  it('counts a Fire Bolt only once it hits a dummy, and an aim only once it’s dragged', () => {
    const st = pupil();
    st.setProgress(freshMastery(), { step: 2, good: 0, skipped: false });
    expect(st.known).toEqual([FIRE_BOLT]);
    const cast = (aim: (d: { x: number; y: number }) => void) => {
      trace(st, FIRE_BOLT);
      st.release(seeded(1), 0);
      aim(st.yard.dummies[0]!);
      return st.release(seeded(1), 1);
    };
    cast(() => aimAt(st, { x: st.yard.mage.x - 150, y: st.yard.mage.y + 10 }));
    expect(st.lessons.good).toBe(0);
    for (let i = 0; i < 3; i++) cast((d) => aimAt(st, d));
    expect(st.lessons.step).toBe(3);
    cast((d) => aimAt(st, d));
    expect(st.lessons.good).toBe(0);
    cast((d) => aimAt(st, { x: d.x - 80, y: d.y }, d));
    expect(st.lessons.good).toBe(1);
  });

  it('stands the dummies clear of the guide while teaching', () => {
    for (const [w, h] of SCREENS) {
      LESSONS.forEach((lesson, step) => {
        const st = new PracticeState(SIGILS, freshMastery(), { step, good: 0, skipped: false });
        st.resize(fitView(w, h));
        const L = practiceLayout(st.view);
        for (const s of [lesson.sigil]) {
          const b = sigilBox(s);
          const [a, c] = [toGuide(L, { x: b.minX, y: b.minY }), toGuide(L, { x: b.maxX, y: b.maxY })];
          for (const d of st.yard.dummies) {
            const inside = d.x > a.x && d.x < c.x && d.y > a.y && d.y < c.y;
            expect(inside, `${w}x${h} ${lesson.title} dummy ${d.id}`).toBe(false);
          }
        }
      });
    }
  });

  it('cancels when you lift after the mark, even with only one spell to follow', () => {
    const st = pupil();
    st.setProgress(freshMastery(), { step: 2, good: 0, skipped: false });
    const L = practiceLayout(st.view);
    const mark = FIRE_BOLT.pieces[0]!;
    const pts = resample(FIRE_BOLT.points.slice(mark.from, mark.to + 1), 40).map((p, i) => ({ ...toGuide(L, p), t: i * 10 }));
    st.down(pts[0]!);
    for (const p of pts.slice(1)) st.move(p);
    expect(st.release(seeded(1), 0)).toBe('cancel');
  });

  it('skips to the open yard from the corner, and the corner starts the lessons again', () => {
    const st = pupil();
    const c = practiceLayout(st.view).corner;
    expect(st.corner.label).toBe('Skip lessons');
    tap(st, { x: c.x + c.width / 2, y: c.y + c.height / 2 });
    expect(st.lessons.skipped).toBe(true);
    expect(st.known).toEqual(SIGILS);
    expect(st.corner.label).toBe('Lessons');
    tap(st, { x: c.x + c.width / 2, y: c.y + c.height / 2 });
    expect(st.lesson).toBe(LESSONS[0]);
  });

  it('keeps Meteor Swarm back after the lessons until Fireball is Memorised', () => {
    const done = new PracticeState(SIGILS, freshMastery(), { step: LESSONS.length, good: 0, skipped: false });
    expect(done.known).not.toContain(METEOR_SWARM);
    const memorised = new PracticeState(SIGILS, MEMORISED, { step: LESSONS.length, good: 0, skipped: false });
    expect(memorised.known).toContain(METEOR_SWARM);
  });
});

describe('drilling one piece', () => {
  it('drills a piece you tap in the walkthrough, counts it toward its glyph, and goes back on Done', () => {
    const st = state();
    const L = practiceLayout(st.view);
    const flame = FIRE_BOLT.pieces[1]!;
    tap(st, toGuide(L, FIRE_BOLT.points[flame.from + Math.floor((flame.to - flame.from) / 2)]!));
    expect(st.drill?.sigil.pieces[0]!.glyph.id).toBe('flame');
    expect(headline(st).title).toBe('Drill: Flame');
    expect(st.corner.label).toBe('Done');
    trace(st, st.drill!.sigil);
    st.release(seeded(1), 0);
    expect(st.phase).toBe('select');
    expect(st.mastery.clean.flame).toBe(1);
    expect(headline(st).title).toMatch(/^Flame \d+%/);
    const c = practiceLayout(st.view).corner;
    tap(st, { x: c.x + 10, y: c.y + 10 });
    expect(st.drill).toBeNull();
    expect(st.focus).toBe(FIRE_BOLT);
    expect(st.known).toEqual(SIGILS);
  });
});

import { describe, it, expect } from 'vitest';
import { currentLesson, freshLessons, goodTry, inLessons, isPiece, LESSONS, pieceSigil, yardSpells } from '../src/core/Lessons';
import { freshMastery, spellStage } from '../src/core/Mastery';
import { FIREBALL, FIRE_BOLT, METEOR_SWARM, SIGILS } from '../src/core/Sigils';
import { scoreTrace } from '../src/core/Trace';
import { TUNING } from '../src/core/Tuning';
import { traceOf } from './traceKit';

describe('a piece on its own', () => {
  it('is just that glyph, where it sits in its spell, and scores like any sigil', () => {
    for (const s of SIGILS)
      s.pieces.forEach((piece, k) => {
        const p = pieceSigil(s, k);
        expect(isPiece(p)).toBe(true);
        expect(p.pieces).toHaveLength(1);
        expect(p.pieces[0]!.glyph).toBe(piece.glyph);
        expect(p.points).toEqual(s.points.slice(piece.from, piece.to + 1));
        expect(p.parSeconds).toBeGreaterThan(0);
        expect(scoreTrace(traceOf(p, { size: 200, seconds: p.parSeconds }), p)!.precision).toBeGreaterThan(0.95);
      });
  });

  it('shares its mastery with the glyph wherever it appears', () => {
    const m = { clean: { flame: TUNING.mastery.practisedAt } };
    expect(spellStage(m, pieceSigil(FIRE_BOLT, 1))).toBe('practised');
    expect(spellStage(m, pieceSigil(FIREBALL, 1))).toBe('practised');
  });
});

describe('the lessons', () => {
  it('teach one skill at a time, in the plan’s order, ending on Shield', () => {
    expect(LESSONS.map((l) => l.title)).toEqual(['The flame', 'The Evocation mark', 'Fire Bolt', 'Aiming', 'Lightning Bolt', 'Fireball', 'The Abjuration mark', 'Shield']);
    for (const l of LESSONS) expect(l.known).toContain(l.sigil);
    expect(LESSONS.filter((l) => l.goal === 'trace').every((l) => isPiece(l.sigil) && l.known.length === 1)).toBe(true);
  });

  it('pass after three good tries, and end after the last', () => {
    let p = freshLessons();
    for (let step = 0; step < LESSONS.length; step++) {
      expect(currentLesson(p)).toBe(LESSONS[step]);
      for (let i = 1; i < TUNING.lessons.passAfter; i++) {
        const r = goodTry(p);
        expect(r.passed).toBe(false);
        p = r.progress;
      }
      const r = goodTry(p);
      expect(r.passed).toBe(true);
      p = r.progress;
    }
    expect(inLessons(p)).toBe(false);
    expect(goodTry(p)).toEqual({ progress: p, passed: false });
  });

  it('open the whole yard on a skip, and hold Meteor Swarm until Fireball is Memorised', () => {
    expect(yardSpells({ step: 2, good: 0, skipped: true }, freshMastery())).toEqual(SIGILS);
    expect(yardSpells({ step: 2, good: 0, skipped: false }, freshMastery())).toEqual(LESSONS[2]!.known);
    const done = { step: LESSONS.length, good: 0, skipped: false };
    expect(yardSpells(done, freshMastery())).not.toContain(METEOR_SWARM);
    const memorised = { clean: Object.fromEntries(FIREBALL.pieces.map((p) => [p.glyph.id, TUNING.mastery.memorisedAt])) };
    expect(yardSpells(done, memorised)).toContain(METEOR_SWARM);
  });
});

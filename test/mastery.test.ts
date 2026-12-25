import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { freshMastery, glyphStage, record, rulesFor, spellStage, spellToNext, stageOf, STAGES } from '../src/core/Mastery';
import { FIRE_BOLT, FIREBALL, METEOR_SWARM } from '../src/core/Sigils';
import { TUNING } from '../src/core/Tuning';
import { RUNS } from './props';

const piece = (glyph: string, precision: number) => ({ name: glyph, glyph, from: 0, to: 1, precision });
const { practisedAt, memorisedAt, cleanPiece } = TUNING.mastery;

describe('mastery stages', () => {
  it('moves from Learning to Practised to Memorised with clean casts, and never back', () => {
    expect(stageOf(0)).toBe('learning');
    expect(stageOf(practisedAt - 1)).toBe('learning');
    expect(stageOf(practisedAt)).toBe('practised');
    expect(stageOf(memorisedAt)).toBe('memorised');
    fc.assert(fc.property(fc.nat(100), fc.nat(100), (a, b) => STAGES.indexOf(stageOf(a)) <= STAGES.indexOf(stageOf(a + b))), { numRuns: RUNS });
  });

  it('puts a spell at the stage of its least practised piece', () => {
    const m = { clean: { 'evocation-opening': memorisedAt, flame: practisedAt } };
    expect(spellStage(m, FIRE_BOLT)).toBe('practised');
    expect(spellStage(m, FIREBALL)).toBe('learning');
    expect(spellToNext(m, FIREBALL)).toBe(practisedAt);
    expect(spellToNext(m, FIRE_BOLT)).toBe(memorisedAt - practisedAt);
    expect(spellToNext({ clean: { 'evocation-opening': memorisedAt, flame: memorisedAt } }, FIRE_BOLT)).toBeNull();
  });

  it('narrows the lane at each stage, and judges only Learning without the clock or fizzles', () => {
    const [l, p, m] = STAGES.map((s) => rulesFor(s));
    expect(l!.lane).toBeGreaterThan(p!.lane);
    expect(p!.lane).toBeGreaterThan(m!.lane);
    expect([l!.learning, p!.learning, m!.learning]).toEqual([true, false, false]);
  });

  it('counts a clean piece toward its glyph wherever it appears', () => {
    let m = freshMastery();
    m = record(m, [piece('evocation-opening', 0.9), piece('flame', 0.9)]).mastery;
    m = record(m, [piece('evocation-opening', 0.9), piece('flame', 0.9), piece('burst', 0.9)]).mastery;
    expect(m.clean).toEqual({ 'evocation-opening': 2, flame: 2, burst: 1 });
  });

  it('skips a piece below the clean bar, and counts a repeated glyph once, only if every one was clean', () => {
    const meteors = [piece('meteor', 0.9), piece('meteor', 0.9), piece('meteor', cleanPiece - 0.01)];
    const r = record(freshMastery(), [piece('flame', cleanPiece - 0.01), ...meteors]);
    expect(r.mastery.clean).toEqual({});
    expect(record(freshMastery(), meteors.slice(0, 2)).mastery.clean).toEqual({ meteor: 1 });
  });

  it('says which glyphs moved up a stage', () => {
    const m = { clean: { flame: practisedAt - 1 } };
    const r = record(m, [piece('flame', 0.9)]);
    expect(r.promoted).toEqual([{ glyph: 'flame', name: 'flame', stage: 'practised' }]);
    expect(glyphStage(r.mastery, 'flame')).toBe('practised');
    expect(record(r.mastery, [piece('flame', 0.9)]).promoted).toEqual([]);
  });

  it('reaches Meteor Swarm’s meteors only through their own practice', () => {
    expect(METEOR_SWARM.pieces.filter((p) => p.glyph.id === 'meteor')).toHaveLength(4);
  });
});

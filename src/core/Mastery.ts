import type { PieceScore } from './Coach';
import type { Sigil } from './Sigils';
import { CastRules } from './Trace';
import { TUNING, Tuning } from './Tuning';

/**
 * Mastery belongs to a glyph wherever it's drawn: the flame in Fireball counts toward the flame,
 * the same as in Fire Bolt. Each glyph moves from Learning to Practised to Memorised as you cast it
 * cleanly. A spell is at the stage of its least practised piece, and that sets how it's judged:
 * the lane narrows, and the clock, fizzles and backfires switch on at Practised. Seals and the
 * Mastered stage come with compression in milestone 6.
 */
export const STAGES = ['learning', 'practised', 'memorised'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_NAMES: Record<Stage, string> = { learning: 'Learning', practised: 'Practised', memorised: 'Memorised' };

/** Clean casts of each glyph, by glyph id. */
export interface Mastery {
  clean: Record<string, number>;
}

export const freshMastery = (): Mastery => ({ clean: {} });

export function stageOf(clean: number, tuning: Tuning = TUNING): Stage {
  if (clean >= tuning.mastery.memorisedAt) return 'memorised';
  if (clean >= tuning.mastery.practisedAt) return 'practised';
  return 'learning';
}

export const glyphStage = (m: Mastery, glyph: string, tuning: Tuning = TUNING): Stage => stageOf(m.clean[glyph] ?? 0, tuning);

/** A spell's stage: its least practised piece's. */
export function spellStage(m: Mastery, s: Sigil, tuning: Tuning = TUNING): Stage {
  const at = Math.min(...s.pieces.map((p) => STAGES.indexOf(glyphStage(m, p.glyph.id, tuning))));
  return STAGES[at]!;
}

export function rulesFor(stage: Stage, tuning: Tuning = TUNING): CastRules {
  return { lane: tuning.mastery.lane[stage], learning: stage === 'learning' };
}

/** Clean casts still needed for the glyph's next stage, or null once Memorised. */
export function toNextStage(m: Mastery, glyph: string, tuning: Tuning = TUNING): number | null {
  const n = m.clean[glyph] ?? 0;
  if (n < tuning.mastery.practisedAt) return tuning.mastery.practisedAt - n;
  if (n < tuning.mastery.memorisedAt) return tuning.mastery.memorisedAt - n;
  return null;
}

/**
 * Counts a scored cast toward each glyph in it. A glyph that appears more than once (the four
 * meteors) counts once per cast, and only if every one of its pieces was clean. Returns the new
 * mastery and the glyphs that moved up a stage.
 */
export function record(m: Mastery, pieces: PieceScore[], tuning: Tuning = TUNING): { mastery: Mastery; promoted: { glyph: string; name: string; stage: Stage }[] } {
  const clean = { ...m.clean };
  const promoted: { glyph: string; name: string; stage: Stage }[] = [];
  for (const glyph of new Set(pieces.map((p) => p.glyph))) {
    const own = pieces.filter((p) => p.glyph === glyph);
    if (!own.every((p) => p.precision >= tuning.mastery.cleanPiece)) continue;
    const before = stageOf(clean[glyph] ?? 0, tuning);
    clean[glyph] = (clean[glyph] ?? 0) + 1;
    const after = stageOf(clean[glyph]!, tuning);
    if (after !== before) promoted.push({ glyph, name: own[0]!.name, stage: after });
  }
  return { mastery: { clean }, promoted };
}

/** Clean casts still needed for a spell's next stage: the most any of its least practised pieces needs. Null once Memorised. */
export function spellToNext(m: Mastery, s: Sigil, tuning: Tuning = TUNING): number | null {
  const stage = spellStage(m, s, tuning);
  if (stage === 'memorised') return null;
  return Math.max(...s.pieces.filter((p) => glyphStage(m, p.glyph.id, tuning) === stage).map((p) => toNextStage(m, p.glyph.id, tuning) ?? 0));
}

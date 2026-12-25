import { FIRE_BOLT, FIREBALL, LIGHTNING_BOLT, METEOR_SWARM, SHIELD, Sigil, SIGILS } from './Sigils';
import { glyphStage, Mastery } from './Mastery';
import { TUNING, Tuning } from './Tuning';
import { pathLength } from './Trace';

/**
 * One piece of a spell on its own, for a lesson or a drill: just that glyph, where it sits in its
 * spell, scored like any sigil. It counts toward the glyph's mastery like the glyph in any spell.
 */
export function pieceSigil(s: Sigil, k: number): Sigil {
  const piece = s.pieces[k]!;
  const points = s.points.slice(piece.from, piece.to + 1);
  const share = pathLength(points) / pathLength(s.points);
  return {
    id: `piece:${s.id}:${k}`,
    name: '',
    school: s.school,
    parSeconds: Math.max(0.3, Math.round(s.parSeconds * share * 10) / 10),
    opening: piece.glyph,
    parts: [],
    points,
    pieces: [{ glyph: piece.glyph, from: 0, to: points.length - 1 }],
  };
}

export const isPiece = (s: Sigil): boolean => s.id.startsWith('piece:');

/**
 * What a lesson asks for three times: a clean trace of one piece, a Fire Bolt that hits a dummy,
 * one aimed by dragging, or a spell cast and placed.
 */
export type Goal = 'trace' | 'fire' | 'aim' | 'cast';

export interface Lesson {
  title: string;
  /** One line on what to do. */
  how: string;
  /** What the walkthrough shows and the lesson is about. */
  sigil: Sigil;
  /** The spells the yard knows during the lesson. */
  known: Sigil[];
  goal: Goal;
}

const flame = pieceSigil(FIRE_BOLT, 1);
const evocationMark = pieceSigil(FIRE_BOLT, 0);
const abjurationMark = pieceSigil(SHIELD, 0);

/** A short path through the yard, one skill at a time. */
export const LESSONS: Lesson[] = [
  { title: 'The flame', how: 'Trace the flame. No mark, no clock', sigil: flame, known: [flame], goal: 'trace' },
  { title: 'The Evocation mark', how: 'Draw the mark anywhere', sigil: evocationMark, known: [evocationMark], goal: 'trace' },
  { title: 'Fire Bolt', how: 'Mark, then flame. Then tap a dummy to fire', sigil: FIRE_BOLT, known: [FIRE_BOLT], goal: 'fire' },
  { title: 'Aiming', how: 'Cast Fire Bolt, then drag to aim and lift', sigil: FIRE_BOLT, known: [FIRE_BOLT], goal: 'aim' },
  { title: 'Lightning Bolt', how: 'After the mark, take the bolt, then fire it', sigil: LIGHTNING_BOLT, known: [FIRE_BOLT, LIGHTNING_BOLT], goal: 'cast' },
  { title: 'Fireball', how: 'Go on past the flame into the loop, then circle', sigil: FIREBALL, known: [FIRE_BOLT, LIGHTNING_BOLT, FIREBALL], goal: 'cast' },
  { title: 'The Abjuration mark', how: 'Draw the mark anywhere', sigil: abjurationMark, known: [abjurationMark], goal: 'trace' },
  { title: 'Shield', how: 'Mark, then shield. Then circle a dummy', sigil: SHIELD, known: [FIRE_BOLT, LIGHTNING_BOLT, FIREBALL, SHIELD], goal: 'cast' },
];

/** Where you are in the lessons: the lesson (LESSONS.length once they're done), good tries in it, and whether you skipped them. */
export interface LessonProgress {
  step: number;
  good: number;
  skipped: boolean;
}

export const freshLessons = (): LessonProgress => ({ step: 0, good: 0, skipped: false });

export const inLessons = (p: LessonProgress): boolean => !p.skipped && p.step < LESSONS.length;

export const currentLesson = (p: LessonProgress): Lesson | null => (inLessons(p) ? LESSONS[p.step]! : null);

/** A good try in the current lesson; the lesson passes after `lessons.passAfter` of them. */
export function goodTry(p: LessonProgress, tuning: Tuning = TUNING): { progress: LessonProgress; passed: boolean } {
  if (!inLessons(p)) return { progress: p, passed: false };
  const good = p.good + 1;
  if (good < tuning.lessons.passAfter) return { progress: { ...p, good }, passed: false };
  return { progress: { ...p, step: p.step + 1, good: 0 }, passed: true };
}

/**
 * The spells the yard knows: the lesson's while in lessons, every spell once you skip them, and
 * after the lessons every spell but Meteor Swarm, which waits until Fireball is Memorised.
 */
export function yardSpells(p: LessonProgress, m: Mastery, tuning: Tuning = TUNING): Sigil[] {
  const lesson = currentLesson(p);
  if (lesson) return lesson.known;
  if (p.skipped) return SIGILS;
  const fireballMemorised = FIREBALL.pieces.every((x) => glyphStage(m, x.glyph.id, tuning) === 'memorised');
  return fireballMemorised ? SIGILS : SIGILS.filter((s) => s !== METEOR_SWARM);
}

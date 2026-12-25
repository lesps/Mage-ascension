import type { Sigil } from './Sigils';
import { TUNING, Tuning } from './Tuning';

export interface Pt {
  x: number;
  y: number;
}

/** A point of a finger's stroke, with the time in milliseconds it was reported. */
export interface TimedPt extends Pt {
  t: number;
}

/** From worst to best. */
export const OUTCOMES = ['backfire', 'fizzle', 'clean', 'overchannel'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface TraceScore {
  /** 0 to 1: how close the stroke's shape is to the sigil's. */
  precision: number;
  /** 0 to 1: how quickly it was drawn, against the sigil's par time. */
  speed: number;
  /** 0 to 1: precision and speed combined. */
  quality: number;
  outcome: Outcome;
  /** Multiple of the spell's written power; negative hurts the caster. */
  power: number;
  seconds: number;
  /** The stroke resampled to `samples` points, where it was drawn, and each point's distance from the template. */
  points: Pt[];
  errors: number[];
  /** Scored as a spell still being learned: speed didn't count. */
  learning: boolean;
  /** It cast only because it's still being learned: it would have fizzled or backfired. */
  assisted: boolean;
}

/**
 * How strictly a cast is judged, from its spell's mastery stage: how far from the line still counts
 * as perfect (logical units), and whether it's still being learned (no clock, no fizzle or backfire).
 */
export interface CastRules {
  lane: number;
  learning: boolean;
}

export const STRICT: CastRules = { lane: 0, learning: false };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function pathLength(pts: Pt[]): number {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  return d;
}

/** `n` points spaced evenly along the path, from its first point to its last. */
export function resample(pts: Pt[], n: number): Pt[] {
  const first = pts[0]!;
  const total = pathLength(pts);
  if (n < 2 || total === 0) return Array.from({ length: n }, () => ({ x: first.x, y: first.y }));
  const step = total / (n - 1);
  const out: Pt[] = [{ x: first.x, y: first.y }];
  let i = 1;
  let prev = { x: first.x, y: first.y };
  let carried = 0;
  while (out.length < n - 1 && i < pts.length) {
    const cur = pts[i]!;
    const seg = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (carried + seg >= step && seg > 0) {
      const t = (step - carried) / seg;
      const q = { x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t };
      out.push(q);
      prev = q;
      carried = 0;
    } else {
      carried += seg;
      prev = cur;
      i++;
    }
  }
  const last = pts[pts.length - 1]!;
  while (out.length < n) out.push({ x: last.x, y: last.y });
  return out;
}

/** Root-mean-square distance of the points from their centroid. */
export function rmsRadius(pts: Pt[]): number {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return Math.sqrt(pts.reduce((s, p) => s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / pts.length) || 1;
}

/** Centred on its centroid and scaled so its root-mean-square radius is 1. Shape stays, place and size go. */
export function normalize(pts: Pt[]): Pt[] {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const rms = Math.sqrt(pts.reduce((s, p) => s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / pts.length) || 1;
  return pts.map((p) => ({ x: (p.x - cx) / rms, y: (p.y - cy) / rms }));
}

export function speedScore(seconds: number, sigil: Sigil, tuning: Tuning = TUNING): number {
  const fast = sigil.parSeconds;
  const slow = fast * tuning.speed.slowFactor;
  return clamp01((slow - seconds) / (slow - fast));
}

export function classify(precision: number, quality: number, tuning: Tuning = TUNING): Outcome {
  if (precision < tuning.backfireBelow) return 'backfire';
  if (precision < tuning.fizzleBelow || quality < tuning.cleanAt) return 'fizzle';
  if (quality >= tuning.overchannelAt && precision >= tuning.overchannelPrecision) return 'overchannel';
  return 'clean';
}

export function powerOf(outcome: Outcome, quality: number, tuning: Tuning = TUNING): number {
  const p = tuning.power;
  switch (outcome) {
    case 'backfire':
      return p.backfire;
    case 'fizzle':
      return 0;
    case 'clean':
      return lerp(p.cleanMin, p.cleanMax, clamp01((quality - tuning.cleanAt) / (tuning.overchannelAt - tuning.cleanAt)));
    case 'overchannel':
      return lerp(p.overMin, p.overMax, clamp01((quality - tuning.overchannelAt) / (1 - tuning.overchannelAt)));
  }
}

export interface ShapeMatch {
  /** 0 to 1: how close the stroke's shape is to the template's. */
  precision: number;
  /** The stroke resampled to `samples` points, where it was drawn, and each point's distance from the template. */
  points: Pt[];
  errors: number[];
}

/**
 * The shape half of scoring: both strokes are resampled to the same number of points along their
 * length and normalized, then compared point by point, so stroke order and direction count but
 * place and size don't. Returns null for a tap or scratch too short to be a cast.
 */
export function matchShape(stroke: Pt[], template: Pt[], tuning: Tuning = TUNING, lane = 0): ShapeMatch | null {
  if (stroke.length < 4 || pathLength(stroke) < tuning.minStrokeLength) return null;
  const n = tuning.samples;
  const points = resample(stroke, n);
  const mine = normalize(points);
  const goal = normalize(resample(template, n));
  // Anything inside the lane counts as on the line; the lane is in logical units, so it's the same width on any size of mark.
  const slack = lane / rmsRadius(points);
  const errors = mine.map((p, i) => Math.max(0, Math.hypot(p.x - goal[i]!.x, p.y - goal[i]!.y) - slack));
  const mean = errors.reduce((s, e) => s + e, 0) / n;
  const { perfectBelow, zeroAt } = tuning.precision;
  return { precision: clamp01(1 - (mean - perfectBelow) / (zeroAt - perfectBelow)), points, errors };
}

/**
 * The spell half of scoring: speed against the sigil's par, then quality, outcome and power. While
 * a spell is still being learned speed doesn't count, and it always casts: precision sets its power,
 * from `mastery.learningPower` up to the spell's full power, with no fizzle, backfire or overchannel.
 */
export function scoreSpell(match: ShapeMatch, seconds: number, sigil: Sigil, tuning: Tuning = TUNING, rules: CastRules = STRICT): TraceScore {
  const { precision } = match;
  const speed = speedScore(seconds, sigil, tuning);
  if (rules.learning) {
    const outcome = classify(precision, precision, tuning);
    const power = lerp(tuning.mastery.learningPower, 1, clamp01(precision / tuning.overchannelPrecision));
    const assisted = outcome === 'backfire' || outcome === 'fizzle';
    return { ...match, speed, quality: precision, outcome: 'clean', power, seconds, learning: true, assisted };
  }
  const quality = clamp01(tuning.precisionWeight * precision + (1 - tuning.precisionWeight) * speed);
  const outcome = classify(precision, quality, tuning);
  return { ...match, speed, quality, outcome, power: powerOf(outcome, quality, tuning), seconds, learning: false, assisted: false };
}

/** Scores a finger's stroke against a known sigil: shape first, then speed and power. Null for a tap or scratch. */
export function scoreTrace(stroke: TimedPt[], sigil: Sigil, tuning: Tuning = TUNING, rules: CastRules = STRICT): TraceScore | null {
  const match = matchShape(stroke, sigil.points, tuning, rules.lane);
  if (!match) return null;
  return scoreSpell(match, (stroke[stroke.length - 1]!.t - stroke[0]!.t) / 1000, sigil, tuning, rules);
}

/** A score that casts the spell as it should: clean or overchannelled on its own merits, not only because it's being learned. */
export const landed = (s: TraceScore): boolean => (s.outcome === 'clean' || s.outcome === 'overchannel') && !s.assisted;

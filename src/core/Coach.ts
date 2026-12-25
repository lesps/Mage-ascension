import { denseOf, fitPrefix, prefix } from './Select';
import { Piece, Sigil } from './Sigils';
import { normalize, pathLength, Pt, resample, TraceScore } from './Trace';
import { TUNING, Tuning } from './Tuning';

/**
 * Coaching while a sigil is still being learned: what each piece is called, how each piece of a
 * scored trace held up, one hint for the next try, where a stroke is while it is drawn and how far
 * it has drifted, and the timing of the piece-by-piece walkthrough the yard shows when idle.
 */

const GLYPH_NAMES: Record<string, string> = {
  flame: 'Flame',
  zigzag: 'Bolt',
  burst: 'Loop',
  'shield-outline': 'Shield',
  links: 'Rings',
  crook: 'Crook',
};

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** A piece's name for the player: the school's mark for an opening, otherwise its glyph's name. */
export function pieceName(p: Piece): string {
  const id = p.glyph.id;
  if (id.endsWith('-opening')) return `${cap(id.slice(0, -'-opening'.length))} mark`;
  return GLYPH_NAMES[id] ?? cap(id.replace(/-/g, ' '));
}

/** A piece's name inside a sentence: "the flame", but "the Evocation mark". */
const inSentence = (name: string) => (name.endsWith(' mark') ? name : name.toLowerCase());

/** How far along the whole stroke (0 to 1) each join between pieces comes. */
export function joinFractions(s: Sigil): number[] {
  const total = pathLength(s.points);
  return s.pieces.slice(0, -1).map((p) => pathLength(s.points.slice(0, p.to + 1)) / total);
}

export interface PieceScore {
  name: string;
  /** The glyph's id, which mastery is counted by. */
  glyph: string;
  /** The samples of the coached trace (`Coaching.points`) this piece covers, inclusive. */
  from: number;
  to: number;
  /** 0 to 1, on the same scale as the whole trace's precision. */
  precision: number;
}

export interface Coaching {
  /** The stroke resampled piece by piece, where it was drawn, and each sample's distance from its piece. */
  points: Pt[];
  errors: number[];
  pieces: PieceScore[];
  weakest: PieceScore;
  /** One short line on what to change next time. */
  hint: string;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const meanDistance = (a: Pt[], b: Pt[]) => a.reduce((s, p, i) => s + Math.hypot(p.x - b[i]!.x, p.y - b[i]!.y), 0) / a.length;

/** Where the drawn stroke reaches each join: indices into `pts`, found by matching its start against the sigil's up to that join. */
function cutsOf(pts: Pt[], s: Sigil, tuning: Tuning): number[] {
  const n = tuning.select.samples;
  const d = denseOf(s);
  const cuts: number[] = [];
  let lo = 0;
  for (const j of joinFractions(s)) {
    const goal = normalize(prefix(d, j, n));
    let [best, at] = [Infinity, lo + 2];
    // Look near where the join falls along the stroke's length: a chain of alike pieces (meteors)
    // can match at the wrong join further on.
    const near = Math.round(j * (pts.length - 1));
    const reach = Math.round(CUT_REACH * (pts.length - 1));
    for (let c = Math.max(lo + 2, near - reach); c < Math.min(pts.length - 2, near + reach + 1); c++) {
      const e = meanDistance(normalize(resample(pts.slice(0, c + 1), n)), goal);
      if (e < best) [best, at] = [e, c];
    }
    cuts.push(at);
    lo = at;
  }
  return cuts;
}

/** Root-mean-square distance of the points from their centroid. */
function rmsOf(pts: Pt[]): number {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return Math.sqrt(pts.reduce((s, p) => s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / pts.length) || 1;
}

/** Centred and scaled as `normalize` does, but with the centre and scale of `whole`. */
function normalizeBy(pts: Pt[], whole: Pt[]): Pt[] {
  const cx = whole.reduce((s, p) => s + p.x, 0) / whole.length;
  const cy = whole.reduce((s, p) => s + p.y, 0) / whole.length;
  const rms = Math.sqrt(whole.reduce((s, p) => s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / whole.length) || 1;
  return pts.map((p) => ({ x: (p.x - cx) / rms, y: (p.y - cy) / rms }));
}

/**
 * Splits a scored trace into its pieces and finds the weakest. The stroke is cut where it reaches
 * each join, so a piece drawn too long or too short doesn't push its error onto the pieces after
 * it, then every piece is compared with its own stretch of the sigil, at the whole sigil's place
 * and size, so a piece drawn too big still shows. Then picks the one thing to try next.
 */
export function coach(sigil: Sigil, stroke: Pt[], score: TraceScore, tuning: Tuning = TUNING, lane = 0): Coaching {
  const { perfectBelow, zeroAt } = tuning.precision;
  const n = tuning.samples;
  const dense = resample(stroke, DENSE_STROKE);
  const bounds = [0, ...cutsOf(dense, sigil, tuning), dense.length - 1];
  const fractions = [0, ...joinFractions(sigil), 1];
  const mine: Pt[] = [];
  const goal: Pt[] = [];
  const ranges = sigil.pieces.map((p, k) => {
    const m = Math.max(12, Math.round(n * (fractions[k + 1]! - fractions[k]!)));
    const from = mine.length;
    mine.push(...resample(dense.slice(bounds[k]!, bounds[k + 1]! + 1), m));
    goal.push(...resample(sigil.points.slice(p.from, p.to + 1), m));
    return { name: pieceName(p), glyph: p.glyph.id, from, to: mine.length - 1 };
  });
  const a = normalizeBy(mine, mine);
  const b = normalizeBy(goal, goal);
  // Inside the lane counts as on the line, as in the whole trace's score.
  const slack = lane / rmsOf(mine);
  const errors = a.map((p, i) => Math.max(0, Math.hypot(p.x - b[i]!.x, p.y - b[i]!.y) - slack));
  const pieces = ranges.map((r) => {
    const own = errors.slice(r.from, r.to + 1);
    const mean = own.reduce((s, e) => s + e, 0) / own.length;
    return { ...r, precision: clamp01(1 - (mean - perfectBelow) / (zeroAt - perfectBelow)) };
  });
  const weakest = pieces.reduce((x, y) => (y.precision < x.precision ? y : x));
  const w = inSentence(weakest.name);
  const par = sigil.parSeconds.toFixed(1);
  const shapeHeld = score.precision >= tuning.overchannelPrecision;
  let hint: string;
  if (score.learning) hint = weakest.precision >= tuning.mastery.cleanPiece ? 'Every piece held. Take your time' : `Follow the lane through the ${w}`;
  else if (score.outcome === 'overchannel') hint = 'Every piece held. Overchannelled!';
  else if (score.outcome === 'clean') hint = shapeHeld ? 'Every piece held. A bit quicker overchannels' : `Tighten the ${w} to overchannel`;
  else if (score.precision >= tuning.fizzleBelow) hint = `Close. Draw it quicker: about ${par} s`;
  else if (score.seconds < sigil.parSeconds * tuning.coach.rushedBelow) hint = `Slow down through the ${w}`;
  else hint = `Follow the arrows through the ${w}`;
  return { points: mine, errors, pieces, weakest, hint };
}

/** How far from where a join falls along the stroke's length (as a share of it) to look for the cut. */
const CUT_REACH = 0.15;

/** Points the stroke is resampled to before it is cut at its joins. */
const DENSE_STROKE = 256;

/** Where a stroke being drawn is along a sigil (0 to 1) and how far its newest stretch has drifted from it. */
export interface Following {
  at: number;
  drift: number;
}

/**
 * Null until the stroke is long enough to judge. `unit` is the guide's logical units per frame unit.
 * Drift is how far the newest stretch of the stroke sits from the nearest part of the sigil, so a
 * stroke a little ahead of or behind the guide along its length doesn't count as drifting.
 */
export function follow(stroke: Pt[], sigil: Sigil, unit: number, tuning: Tuning = TUNING): Following | null {
  if (stroke.length < 2 || pathLength(stroke) < tuning.select.minLength) return null;
  const d = denseOf(sigil);
  const fit = fitPrefix(stroke, d, unit, tuning);
  if (!fit.errors.length) return { at: 1, drift: fit.error };
  const n = tuning.select.samples;
  const sampled = resample(stroke, n);
  const mine = normalize(sampled);
  // The sigil a little past where the stroke has reached, finely sampled, in the stroke-so-far's frame.
  const ext = Math.min(1, fit.at * (1 + DRIFT_WINDOW));
  const m = n * 8;
  const line = normalizeBy(prefix(d, ext, m), prefix(d, fit.at, n));
  const k = tuning.coach.driftSamples;
  let drift = 0;
  for (let j = n - k; j < n; j++) {
    // Each sample is compared with the stretch of the sigil near where it should be, not the whole sigil.
    const mid = ((j / (n - 1)) * fit.at) / ext;
    const lo = Math.max(0, Math.floor((mid - DRIFT_WINDOW) * (m - 1)));
    const hi = Math.min(m - 1, Math.ceil((mid + DRIFT_WINDOW) * (m - 1)));
    let best = Infinity;
    for (let i = lo; i <= hi; i++) best = Math.min(best, Math.hypot(mine[j]!.x - line[i]!.x, mine[j]!.y - line[i]!.y));
    drift += best / k;
  }
  // In the stroke-so-far's frame a short stroke magnifies every wobble, so give drift on the scale of the whole sigil drawn at this size.
  const scale = pathLength(stroke) / (fit.at * d.length);
  return { at: fit.at, drift: (drift * rmsOf(sampled)) / (rmsOf(d.points) * scale) };
}

/** How far along the sigil (as a share of the stroke so far) a sample may be from its own place and still count as on the line. */
const DRIFT_WINDOW = 0.1;

/** How long one run of the walkthrough lasts, in seconds. */
export function demoSeconds(s: Sigil, tuning: Tuning = TUNING): number {
  const { demoLead, demoPause, demoTail } = tuning.coach;
  return demoLead + s.parSeconds + demoPause * (s.pieces.length - 1) + demoTail;
}

/**
 * The walkthrough at `t` seconds into a run: the pace dot moves along each piece at par speed and
 * waits at every join, so each piece can be watched on its own. `u` is how far along the stroke.
 */
export function demoAt(s: Sigil, t: number, tuning: Tuning = TUNING): { u: number; piece: number; paused: boolean } {
  const { demoLead, demoPause } = tuning.coach;
  if (t < demoLead) return { u: 0, piece: 0, paused: true };
  t -= demoLead;
  const bounds = [0, ...joinFractions(s), 1];
  const n = s.pieces.length;
  for (let k = 0; k < n; k++) {
    const [a, b] = [bounds[k]!, bounds[k + 1]!];
    const d = s.parSeconds * (b - a);
    if (t < d) return { u: a + ((b - a) * t) / d, piece: k, paused: false };
    t -= d;
    if (k < n - 1) {
      if (t < demoPause) return { u: b, piece: k, paused: true };
      t -= demoPause;
    }
  }
  return { u: 1, piece: n - 1, paused: true };
}

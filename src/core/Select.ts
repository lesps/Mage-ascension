import { endDirection, Glyph, Sigil } from './Sigils';
import { normalize, pathLength, Pt, resample, scoreTrace, TimedPt, TraceScore } from './Trace';
import { TUNING, Tuning } from './Tuning';

/** A glyph leaving a node of the selection tree, placed where it is drawn (frame units). */
export interface Branch {
  glyph: Glyph;
  points: Pt[];
  /** The directions its placed stroke starts and ends in. */
  entry: number;
  exit: number;
  node: TreeNode;
}

/**
 * The selection tree is the sigil grammar seen from the finger: the root branches by school
 * opening, and every node after that is a point where a glyph ends. A node `ends` a sigil when
 * lifting there casts it (Fire Bolt's node, which Fireball carries on from).
 */
export interface TreeNode {
  ends: Sigil | null;
  branches: Branch[];
  /** Every sigil reachable from here. */
  sigils: Sigil[];
}

export function selectionTree(sigils: Sigil[]): TreeNode {
  const root: TreeNode = { ends: null, branches: [], sigils: [...sigils] };
  for (const s of sigils) {
    let node = root;
    for (const piece of s.pieces) {
      const points = s.points.slice(piece.from, piece.to + 1);
      let b = node.branches.find(
        (x) => x.glyph === piece.glyph && x.points.length === points.length && x.points.every((q, j) => q.x === points[j]!.x && q.y === points[j]!.y),
      );
      if (!b) {
        b = { glyph: piece.glyph, points, entry: endDirection(points, false), exit: endDirection(points, true), node: { ends: null, branches: [], sigils: [] } };
        node.branches.push(b);
      }
      node = b.node;
      node.sigils.push(s);
    }
    node.ends = s;
  }
  return root;
}

/** Evenly spaced points along a template, so a prefix of any length can be cut quickly. */
export interface Dense {
  sigil: Sigil;
  points: Pt[];
  length: number;
}

const DENSE = 400;
const denseCache = new WeakMap<Sigil, Dense>();

export function denseOf(sigil: Sigil): Dense {
  let d = denseCache.get(sigil);
  if (!d) denseCache.set(sigil, (d = { sigil, points: resample(sigil.points, DENSE), length: pathLength(sigil.points) }));
  return d;
}

/** The first `f` of a dense template (0 < f ≤ 1), resampled to `n` points. */
export function prefix(d: Dense, f: number, n: number): Pt[] {
  const k = Math.max(2, Math.round(f * (DENSE - 1)) + 1);
  return resample(d.points.slice(0, k), n);
}

/** Error that marks a stroke as already longer than the whole sigil could be at a plausible size. */
const OVERRUN = 9;

/** How a stroke so far fits the start of a sigil: the error, how far along the sigil it reaches, and each sample's distance. */
export interface PrefixFit {
  error: number;
  at: number;
  errors: number[];
}

/**
 * Compares the stroke so far with the opening stretch of a sigil, over the range of how far along
 * it could be at the sizes `band` allows (`unit` is logical units per frame unit, the guide's size).
 */
export function fitPrefix(stroke: Pt[], d: Dense, unit: number, tuning: Tuning = TUNING): PrefixFit {
  const { samples, band } = tuning.select;
  const drawn = pathLength(stroke);
  const f0 = drawn / (d.length * unit);
  const lo = f0 / band;
  if (lo > 1) return { error: OVERRUN, at: 1, errors: [] };
  const hi = Math.min(1, f0 * band);
  const mine = normalize(resample(stroke, samples));
  const errorsAt = (f: number) => {
    const goal = normalize(prefix(d, f, samples));
    return mine.map((p, j) => Math.hypot(p.x - goal[j]!.x, p.y - goal[j]!.y));
  };
  const errorAt = (f: number) => errorsAt(f).reduce((s, e) => s + e, 0) / samples;
  // A coarse sweep over how far along the sigil the stroke could be, then two finer sweeps around the best.
  let [a, b] = [lo, hi];
  let best = Infinity;
  let at = lo;
  for (const steps of [7, 5, 5]) {
    for (let i = 0; i < steps; i++) {
      const f = steps === 1 || a === b ? a : a * (b / a) ** (i / (steps - 1));
      const e = errorAt(f);
      if (e < best) [best, at] = [e, f];
    }
    const ratio = (b / a) ** (1 / (steps - 1));
    [a, b] = [Math.max(lo, at / ratio), Math.min(hi, at * ratio)];
  }
  return { error: best, at, errors: errorsAt(at) };
}

/**
 * Narrows the known sigils as the finger moves, like a prefix tree: the stroke so far is compared
 * with the opening stretch of every sigil still in the running, over a range of how far along it
 * could be, and sigils that fall clearly behind the best are dropped for the rest of the stroke.
 * The best never drops, so one always remains; when only one remains, that's the spell being drawn.
 * `unit` is logical units per frame unit, the size the guide shows sigils at: strokes may be drawn
 * bigger or smaller than that within `tuning.select.band`.
 */
export class Selector {
  alive: Sigil[];
  /** Each live sigil's latest prefix error (normalized distance, as in shape matching). */
  errors = new Map<string, number>();
  private readonly dense: Dense[];
  private measuredAt = 0;

  constructor(
    readonly known: Sigil[],
    readonly unit: number,
    readonly tuning: Tuning = TUNING,
  ) {
    this.alive = [...known];
    this.dense = known.map(denseOf);
  }

  /** The one sigil left, once the others have dropped. */
  get locked(): Sigil | null {
    return this.alive.length === 1 ? this.alive[0]! : null;
  }

  reset(): void {
    this.alive = [...this.known];
    this.errors.clear();
    this.measuredAt = 0;
  }

  /** How well the stroke so far matches the start of `sigil` (lower is better). */
  prefixError(stroke: Pt[], sigil: Sigil): number {
    return fitPrefix(stroke, this.dense.find((x) => x.sigil === sigil)!, this.unit, this.tuning).error;
  }

  /** Call as the stroke grows. Re-measures once the stroke is long enough and has grown by a step. */
  feed(stroke: TimedPt[]): void {
    const { minLength, step, dropAbove, margin } = this.tuning.select;
    const drawn = pathLength(stroke);
    if (drawn < minLength || drawn - this.measuredAt < step || this.alive.length < 2) return;
    this.measuredAt = drawn;
    for (const s of this.alive) this.errors.set(s.id, this.prefixError(stroke, s));
    const best = Math.min(...this.alive.map((s) => this.errors.get(s.id)!));
    this.alive = this.alive.filter((s) => {
      const e = this.errors.get(s.id)!;
      return !(e > dropAbove && e - best > margin);
    });
  }

  /**
   * When the finger lifts: of the sigils still in the running, the one the whole stroke matches
   * best, scored against its own template. Lifting partway through Fireball's chain at the end of
   * the flame casts Fire Bolt this way. Null for a tap or scratch.
   */
  resolve(stroke: TimedPt[]): { sigil: Sigil; score: TraceScore } | null {
    let pick: { sigil: Sigil; score: TraceScore } | null = null;
    for (const sigil of this.alive) {
      const score = scoreTrace(stroke, sigil, this.tuning);
      if (!score) return null;
      if (!pick || score.precision > pick.score.precision) pick = { sigil, score };
    }
    return pick;
  }
}

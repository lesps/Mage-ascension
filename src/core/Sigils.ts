import type { Pt } from './Trace';

export type School = 'evocation' | 'abjuration' | 'transmutation';

/**
 * A sigil is one stroke, drawn in a set direction. `points` is a dense polyline in template units:
 * y runs down, the shape is 2 units tall and sits inside the box from -1 to 1.
 */
export interface Sigil {
  id: string;
  name: string;
  school: School;
  /** A practised hand traces it in this many seconds; full speed marks at or under it. */
  parSeconds: number;
  points: Pt[];
}

/** A Catmull-Rom curve through `ctrl`, as `per` points for each span (ends included once). */
function curve(ctrl: Pt[], per = 12): Pt[] {
  const out: Pt[] = [];
  const at = (i: number) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))]!;
  for (let i = 0; i < ctrl.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(ctrl[ctrl.length - 1]!);
  return out;
}

/** Smooth spans joined at sharp corners, as one stroke. */
function stroke(...spans: Pt[][]): Pt[] {
  const out: Pt[] = [];
  for (const s of spans) out.push(...(out.length ? curve(s).slice(1) : curve(s)));
  return out;
}

const p = (x: number, y: number): Pt => ({ x, y });

/**
 * Fire Bolt, an Evocation cantrip: a flame. Start at the bottom, sweep up the left side to a sharp
 * tip, come down the right side back to the base, then flick a tongue of flame up the middle.
 */
export const FIRE_BOLT: Sigil = {
  id: 'fire-bolt',
  name: 'Fire Bolt',
  school: 'evocation',
  parSeconds: 1.2,
  points: stroke(
    [p(0.05, 1), p(-0.42, 0.78), p(-0.6, 0.32), p(-0.44, -0.18), p(-0.18, -0.58), p(0, -1)],
    [p(0, -1), p(0.24, -0.52), p(0.52, -0.08), p(0.6, 0.38), p(0.4, 0.8), p(0.05, 1)],
    [p(0.05, 1), p(-0.2, 0.72), p(-0.24, 0.36), p(-0.06, 0.02), p(0.12, -0.28)],
  ),
};

/** The one sigil milestone 2's sandbox trains. */
export const SANDBOX_SIGIL = FIRE_BOLT;

import { pathLength, Pt, resample } from './Trace';
import { TUNING, Tuning } from './Tuning';

/** The second step of a cast: the stroke that says where the spell goes. */
export type Shape =
  | { kind: 'line'; from: Pt; to: Pt }
  | { kind: 'circle'; center: Pt; radius: number }
  | { kind: 'scribble' };

export type Form = 'line' | 'circle';

/**
 * The circle that best fits the points, by least squares on x² + y² + Dx + Ey + F = 0. It finds the
 * true centre of a partly drawn circle, where the points' average would sit off to the drawn side.
 */
export function fitCircle(pts: Pt[]): { center: Pt; radius: number } | null {
  // Normal equations for D, E, F.
  let [sx, sy, sxx, syy, sxy, sz, sxz, syz] = [0, 0, 0, 0, 0, 0, 0, 0];
  const n = pts.length;
  const ox = pts.reduce((s, p) => s + p.x, 0) / n;
  const oy = pts.reduce((s, p) => s + p.y, 0) / n;
  for (const p of pts) {
    const [x, y] = [p.x - ox, p.y - oy];
    const z = x * x + y * y;
    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
    sz += z;
    sxz += x * z;
    syz += y * z;
  }
  const m = [
    [sxx, sxy, sx],
    [sxy, syy, sy],
    [sx, sy, n],
  ];
  const r = [-sxz, -syz, -sz];
  const det = (a: number[][]) =>
    a[0]![0]! * (a[1]![1]! * a[2]![2]! - a[1]![2]! * a[2]![1]!) -
    a[0]![1]! * (a[1]![0]! * a[2]![2]! - a[1]![2]! * a[2]![0]!) +
    a[0]![2]! * (a[1]![0]! * a[2]![1]! - a[1]![1]! * a[2]![0]!);
  const d0 = det(m);
  if (Math.abs(d0) < 1e-9) return null;
  const col = (i: number) => m.map((row, j) => row.map((v, k) => (k === i ? r[j]! : v)));
  const [D, E, F] = [det(col(0)) / d0, det(col(1)) / d0, det(col(2)) / d0];
  const radius2 = (D * D + E * E) / 4 - F;
  if (!(radius2 > 0)) return null;
  return { center: { x: ox - D / 2, y: oy - E / 2 }, radius: Math.sqrt(radius2) };
}

/**
 * Reads the shape step's stroke as a line or a circle. A line is any stroke whose ends are nearly
 * as far apart as its length; a circle goes most of the way round, once, keeping close to one
 * radius (direction and where it starts don't matter). Anything else is a scribble. Null for a tap.
 */
export function readShape(stroke: Pt[], tuning: Tuning = TUNING): Shape | null {
  const t = tuning.shape;
  const length = pathLength(stroke);
  if (stroke.length < 2 || length < t.minLength) return null;
  const from = stroke[0]!;
  const to = stroke[stroke.length - 1]!;
  if (Math.hypot(to.x - from.x, to.y - from.y) >= t.lineStraightness * length) return { kind: 'line', from, to };
  const pts = resample(stroke, 64);
  const fit = fitCircle(pts);
  if (!fit) return { kind: 'scribble' };
  const { center } = fit;
  let swept = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = Math.atan2(pts[i - 1]!.y - center.y, pts[i - 1]!.x - center.x);
    const b = Math.atan2(pts[i]!.y - center.y, pts[i]!.x - center.x);
    let d = b - a;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    swept += d;
  }
  const turns = Math.abs(swept) / (2 * Math.PI);
  const radii = pts.map((p) => Math.hypot(p.x - center.x, p.y - center.y));
  const mean = radii.reduce((s, v) => s + v, 0) / radii.length;
  const sd = Math.sqrt(radii.reduce((s, v) => s + (v - mean) ** 2, 0) / radii.length);
  if (turns >= t.circleMinTurns && turns <= t.circleMaxTurns && sd <= t.circleWobble * mean) return { kind: 'circle', center, radius: mean };
  return { kind: 'scribble' };
}

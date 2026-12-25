import { Sigil } from '../src/core/Sigils';
import { pathLength, resample, TimedPt } from '../src/core/Trace';
import { practiceLayout, toGuide } from '../src/render/Practice';
import { fitView } from '../src/render/Viewport';

/** Millimetres per logical unit on a 390-point-wide phone. */
export const MM = 0.17;

/**
 * A simulated hand tracing `sigil` over its guide on a 390 by 844 phone: a slow sideways wander
 * whose average distance off the line is `offMm`, at `parTimes` the sigil's par, seeded by `rng`.
 */
export function handTrace(sigil: Sigil, offMm: number, parTimes: number, rng: () => number): TimedPt[] {
  const L = practiceLayout(fitView(390, 844));
  const n = Math.max(120, Math.round(pathLength(sigil.points) * 30));
  const pts = resample(sigil.points, n).map((p) => toGuide(L, p));
  const waves = [0, 1, 2].map((k) => ({ f: (1 + rng() * 3) * (k + 1), ph: rng() * Math.PI * 2, a: 1 / (k + 1) }));
  const raw = pts.map((_, i) => waves.reduce((s, w) => s + w.a * Math.sin(w.f * 2 * Math.PI * (i / (n - 1)) + w.ph), 0));
  const meanAbs = raw.reduce((s, v) => s + Math.abs(v), 0) / n || 1;
  const k = offMm / MM / meanAbs;
  const seconds = sigil.parSeconds * parTimes * (0.9 + rng() * 0.2);
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(n - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const [nx, ny] = [-(b.y - a.y) / len, (b.x - a.x) / len];
    return { x: p.x + nx * raw[i]! * k, y: p.y + ny * raw[i]! * k, t: 1000 + (i / (n - 1)) * seconds * 1000 };
  });
}

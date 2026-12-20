import { Pt, TimedPt, resample } from '../src/core/Trace';
import { Sigil } from '../src/core/Sigils';

export interface TraceOpts {
  /** Where the sigil's centre lands, in logical units. */
  x?: number;
  y?: number;
  /** Height of the drawn sigil in logical units (the template is 2 units tall). */
  size?: number;
  seconds?: number;
  /** A smooth sideways drift along the stroke, as a fraction of the sigil's height. */
  wobble?: number;
  /** Which way the drift leans; different phases make different hands. */
  phase?: number;
  reverse?: boolean;
  /** How many points the finger reports. */
  count?: number;
}

/** A finger tracing a sigil: the template placed on screen, with a smooth human drift and timing. */
export function traceOf(sigil: Sigil, o: TraceOpts = {}): TimedPt[] {
  const { x = 180, y = 300, size = 240, seconds = 1, wobble = 0, phase = 0, reverse = false, count = 90 } = o;
  let pts: Pt[] = resample(sigil.points, count);
  if (reverse) pts = [...pts].reverse();
  const k = size / 2;
  return pts.map((p, i) => {
    const s = i / (count - 1);
    const dx = wobble * 2 * (Math.sin(2 * Math.PI * (1.3 * s) + phase) + 0.5 * Math.sin(2 * Math.PI * 3.1 * s + 2 * phase));
    const dy = wobble * 2 * (Math.cos(2 * Math.PI * (0.9 * s) + phase) + 0.5 * Math.cos(2 * Math.PI * 2.7 * s + phase));
    return { x: x + (p.x + dx) * k, y: y + (p.y + dy) * k, t: 1000 + s * seconds * 1000 };
  });
}

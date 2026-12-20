import { Sigil } from '../core/Sigils';
import { scoreTrace, TimedPt, TraceScore } from '../core/Trace';
import { emptyFx, Fx, Rng, spawnCast, stepFx } from '../render/Effects';
import { sandboxLayout, toGuide } from '../render/Sandbox';
import { fitView, View } from '../render/Viewport';

/**
 * The tracing sandbox: one sigil, a finger's stroke, its score and the cast effect. Plain state with
 * no DOM, so tests can drive it; App feeds it pointer positions in logical units.
 */
export class SandboxState {
  stroke: TimedPt[] = [];
  drawing = false;
  last: TraceScore | null = null;
  /** When the last scored stroke was released, in the same clock as `now` in drawing. */
  lastAt = -Infinity;
  fx: Fx = emptyFx();
  tries = 0;
  /** Casts in a row that landed (clean or overchannel). */
  streak = 0;
  view: View = fitView(360, 640);

  constructor(readonly sigil: Sigil) {}

  down(p: TimedPt): void {
    this.stroke = [p];
    this.drawing = true;
  }

  move(p: TimedPt): void {
    if (!this.drawing) return;
    const q = this.stroke[this.stroke.length - 1];
    if (q && Math.hypot(p.x - q.x, p.y - q.y) < 0.5) return;
    this.stroke.push(p);
  }

  cancel(): void {
    this.stroke = [];
    this.drawing = false;
  }

  /** Scores the stroke and starts its effect. A tap or scratch returns null and changes nothing else. */
  release(stroke: TimedPt[], rng: Rng, now: number): TraceScore | null {
    this.drawing = false;
    const s = scoreTrace(stroke, this.sigil);
    if (!s) {
      this.stroke = [];
      return null;
    }
    this.last = s;
    this.lastAt = now;
    this.tries++;
    this.streak = s.outcome === 'clean' || s.outcome === 'overchannel' ? this.streak + 1 : 0;
    const L = sandboxLayout(this.view);
    // Effects burst from the middle of the guide, where the sigil glows, not wherever the stroke wandered.
    spawnCast(this.fx, s.outcome, toGuide(L, { x: 0, y: 0 }), L.size / 240, rng);
    return s;
  }

  step(dt: number, rng: Rng): void {
    stepFx(this.fx, dt, rng);
  }
}

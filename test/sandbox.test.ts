import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { drawSandbox, resultLines, sandboxLayout, toGuide } from '../src/render/Sandbox';
import { fitView } from '../src/render/Viewport';
import { FIRE_BOLT } from '../src/core/Sigils';
import { scoreTrace } from '../src/core/Trace';
import { SandboxState } from '../src/ui/Sandbox';
import { emptyFx } from '../src/render/Effects';
import { stubCanvas, textEdges, fontSize } from './canvasStub';
import { traceOf } from './traceKit';
import { RUNS } from './props';

const size = fc.integer({ min: 300, max: 3000 });
const SCREENS = [
  [375, 667],
  [390, 844],
  [430, 932],
  [844, 390],
  [1440, 900],
] as const;

describe('sandbox layout', () => {
  it('keeps the whole guide on screen and clear of the text above it', () => {
    fc.assert(
      fc.property(size, size, (w, h) => {
        const v = fitView(w, h);
        const L = sandboxLayout(v);
        const xs = FIRE_BOLT.points.map((p) => toGuide(L, p).x);
        const ys = FIRE_BOLT.points.map((p) => toGuide(L, p).y);
        expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...xs)).toBeLessThanOrEqual(v.width);
        expect(Math.min(...ys)).toBeGreaterThan(L.detailY + 8);
        expect(Math.max(...ys)).toBeLessThanOrEqual(v.height - 20);
        expect(L.size).toBeGreaterThanOrEqual(160);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('result text', () => {
  it('names the outcome and gives precision, speed, power and time', () => {
    const s = scoreTrace(traceOf(FIRE_BOLT, { wobble: 0.05, phase: 1, seconds: 1.5 }), FIRE_BOLT)!;
    const [title, detail] = resultLines(s);
    expect(title).toBe('Clean cast');
    expect(detail).toMatch(/Precision \d+%/);
    expect(detail).toMatch(/Speed \d+%/);
    expect(detail).toMatch(/Power \d\.\d×/);
    expect(detail).toMatch(/1\.5 s/);
  });

  it('shows a backfire as a negative power', () => {
    const zigzag = Array.from({ length: 60 }, (_, i) => ({ x: 100 + (i % 2) * 120, y: 200 + i * 3, t: i * 16 }));
    const [title, detail] = resultLines(scoreTrace(zigzag, FIRE_BOLT)!);
    expect(title).toBe('Backfire');
    expect(detail).toMatch(/Power −0\.5×/);
  });
});

describe('drawing the sandbox', () => {
  for (const [w, h] of SCREENS) {
    it(`fits every line of text on a ${w}x${h} screen, before and after a cast`, () => {
      const v = fitView(w, h);
      const before = new SandboxState(FIRE_BOLT);
      const after = new SandboxState(FIRE_BOLT);
      after.down({ x: 0, y: 0, t: 0 });
      after.release(traceOf(FIRE_BOLT, { seconds: 1.3, wobble: 0.04 }), () => 0.5, 1000);
      for (const st of [before, after]) {
        const { ctx, texts } = stubCanvas();
        drawSandbox(ctx, v, st, 1200, '0.2.0');
        expect(texts.length).toBeGreaterThan(1);
        for (const t of texts) {
          const [l, r] = textEdges(t);
          expect(l).toBeGreaterThanOrEqual(0);
          expect(r).toBeLessThanOrEqual(v.width);
          expect(t.y).toBeGreaterThan(0);
          expect(t.y).toBeLessThan(v.height);
          expect(fontSize(t.font)).toBeGreaterThanOrEqual(11);
        }
        expect(texts.some((t) => t.text.includes('0.2.0'))).toBe(true);
      }
    });
  }
});

describe('sandbox state', () => {
  it('scores a released stroke, keeps it to show, and starts the cast effect', () => {
    const st = new SandboxState(FIRE_BOLT);
    st.down({ x: 0, y: 0, t: 0 });
    const s = st.release(traceOf(FIRE_BOLT, { seconds: 1 }), () => 0.5, 5000);
    expect(s?.outcome).toBe('overchannel');
    expect(st.last).toBe(s);
    expect(st.fx.particles.length).toBeGreaterThan(0);
    expect(st.tries).toBe(1);
  });

  it('ignores a tap and keeps the last result', () => {
    const st = new SandboxState(FIRE_BOLT);
    st.release(traceOf(FIRE_BOLT, { seconds: 1 }), () => 0.5, 5000);
    const before = st.last;
    expect(st.release([{ x: 5, y: 5, t: 0 }], () => 0.5, 6000)).toBeNull();
    expect(st.last).toBe(before);
    expect(st.tries).toBe(1);
  });

  it('counts a streak of casts that landed', () => {
    const st = new SandboxState(FIRE_BOLT);
    for (let i = 0; i < 3; i++) st.release(traceOf(FIRE_BOLT, { seconds: 1 }), () => 0.5, i * 1000);
    expect(st.streak).toBe(3);
    st.release(traceOf(FIRE_BOLT, { reverse: true, seconds: 1 }), () => 0.5, 4000);
    expect(st.streak).toBe(0);
  });

  it('starts empty, with no effects', () => {
    const st = new SandboxState(FIRE_BOLT);
    expect(st.last).toBeNull();
    expect(st.fx).toEqual(emptyFx());
  });
});

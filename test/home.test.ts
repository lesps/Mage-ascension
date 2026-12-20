import { describe, it, expect } from 'vitest';
import { drawHome, GAME_NAME } from '../src/render/Home';
import { fitView } from '../src/render/Viewport';

interface Call {
  text: string;
  x: number;
  y: number;
  font: string;
}

/** A canvas context that draws nothing and records where text lands. */
function recorder() {
  const texts: Call[] = [];
  let font = '';
  const ctx = {
    fillStyle: '' as unknown,
    textAlign: 'start',
    textBaseline: 'alphabetic',
    get font() {
      return font;
    },
    set font(f: string) {
      font = f;
    },
    fillRect() {},
    beginPath() {},
    arc() {},
    stroke() {},
    lineWidth: 1,
    strokeStyle: '' as unknown,
    measureText: (t: string) => ({ width: t.length * (Number(/(\d+)px/.exec(font)?.[1]) || 10) * 0.6 }),
    fillText(text: string, x: number, y: number) {
      texts.push({ text, x, y, font });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts };
}

describe('home screen', () => {
  for (const [w, h] of [
    [375, 667],
    [390, 844],
    [1440, 900],
  ] as const) {
    it(`shows the game's name centred and on screen at ${w}x${h}`, () => {
      const v = fitView(w, h);
      const { ctx, texts } = recorder();
      drawHome(ctx, v, '0.1.0');
      const title = texts.find((t) => t.text === GAME_NAME)!;
      expect(title).toBeDefined();
      expect(title.x).toBeCloseTo(v.width / 2);
      expect(title.y).toBeGreaterThan(0);
      expect(title.y).toBeLessThan(v.height);
      for (const t of texts) {
        const size = Number(/(\d+)px/.exec(t.font)?.[1]);
        const half = (t.text.length * size * 0.6) / 2;
        expect(t.x - half).toBeGreaterThanOrEqual(0);
        expect(t.x + half).toBeLessThanOrEqual(v.width);
      }
    });
  }

  it('shows the version so a phone can tell which build it runs', () => {
    const { ctx, texts } = recorder();
    drawHome(ctx, fitView(390, 844), '0.1.0');
    expect(texts.some((t) => t.text.includes('0.1.0'))).toBe(true);
  });
});

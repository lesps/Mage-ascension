export interface TextCall {
  text: string;
  x: number;
  y: number;
  font: string;
  align: string;
}

/** A canvas context that draws nothing, accepts any call, and records where text lands. */
export function stubCanvas() {
  const texts: TextCall[] = [];
  const state: Record<string, unknown> = { font: '10px sans-serif', textAlign: 'start', globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key === 'fillText')
        return (text: string, x: number, y: number) => {
          for (const v of [x, y]) if (!Number.isFinite(v)) throw new Error(`text "${text}" at ${x},${y}`);
          texts.push({ text, x, y, font: String(target.font), align: String(target.textAlign) });
        };
      if (key === 'measureText') return (t: string) => ({ width: t.length * fontSize(String(target.font)) * 0.6 });
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts };
}

export const fontSize = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1]) || 10;

/** Left and right edges of drawn text, with the stub's 0.6em-per-character estimate. */
export function textEdges(t: TextCall): [number, number] {
  const w = t.text.length * fontSize(t.font) * 0.6;
  if (t.align === 'center') return [t.x - w / 2, t.x + w / 2];
  if (t.align === 'right' || t.align === 'end') return [t.x - w, t.x];
  return [t.x, t.x + w];
}

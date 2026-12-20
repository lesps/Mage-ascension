import { Sigil } from '../core/Sigils';
import { Outcome, Pt, resample, TraceScore } from '../core/Trace';
import type { SandboxState } from '../ui/Sandbox';
import { drawFx } from './Effects';
import { View } from './Viewport';

export const COLORS = {
  sky: '#14102a',
  ink: '#f2e6c9',
  faint: 'rgba(242, 230, 201, 0.45)',
  guide: 'rgba(201, 168, 255, 0.16)',
  guideLine: 'rgba(201, 168, 255, 0.45)',
  stroke: '#fff1c9',
  good: '#ffd27a',
  near: '#ff9a4a',
  off: '#ff4a5a',
};

const OUTCOME_TEXT: Record<Outcome, [string, string]> = {
  backfire: ['Backfire', '#ff5a5a'],
  fizzle: ['Fizzle', '#a49eb0'],
  clean: ['Clean cast', '#ffd27a'],
  overchannel: ['Overchannel!', '#ffffff'],
};

/** Normalized distance at which a point of the stroke turns from gold to orange, and from orange to red. */
const NEAR = 0.12;
const OFF = 0.3;

export interface SandboxLayout {
  /** Centre of the guide, and its height in logical units (the template is 2 units tall). */
  cx: number;
  cy: number;
  size: number;
  titleY: number;
  resultY: number;
  detailY: number;
}

export function sandboxLayout(v: View): SandboxLayout {
  const titleY = 28;
  const resultY = 60;
  const detailY = 88;
  const top = detailY + 24;
  const bottom = v.height - 28;
  const size = Math.min(380, bottom - top, (v.width - 24) / 0.6);
  return { cx: v.width / 2, cy: (top + bottom) / 2, size, titleY, resultY, detailY };
}

/** A template point placed on screen at the guide. */
export function toGuide(L: SandboxLayout, p: Pt): Pt {
  return { x: L.cx + (p.x * L.size) / 2, y: L.cy + (p.y * L.size) / 2 };
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** The outcome, then the numbers behind it. */
export function resultLines(s: TraceScore): [string, string, string] {
  const [title, color] = OUTCOME_TEXT[s.outcome];
  const power = `${s.power < 0 ? '−' : ''}${Math.abs(s.power).toFixed(1)}×`;
  return [title, `Precision ${pct(s.precision)} · Speed ${pct(s.speed)} · Power ${power} · ${s.seconds.toFixed(1)} s`, color];
}

function polyline(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
}

/** Small chevrons along the guide that point the way to draw. */
function arrows(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  ctx.strokeStyle = COLORS.guideLine;
  ctx.lineWidth = 2;
  for (let i = 5; i < pts.length - 3; i += 8) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const r = 6;
    ctx.beginPath();
    ctx.moveTo(a.x + Math.cos(ang + 2.5) * r, a.y + Math.sin(ang + 2.5) * r);
    ctx.lineTo(a.x, a.y);
    ctx.lineTo(a.x + Math.cos(ang - 2.5) * r, a.y + Math.sin(ang - 2.5) * r);
    ctx.stroke();
  }
}

/** A dot that runs along the guide at the sigil's par speed, to show the way and the pace. */
function comet(ctx: CanvasRenderingContext2D, pts: Pt[], sigil: Sigil, now: number): void {
  const period = (sigil.parSeconds + 1.2) * 1000;
  const u = (now % period) / (sigil.parSeconds * 1000);
  if (u > 1) return;
  ctx.fillStyle = COLORS.ink;
  for (let k = 0; k < 6; k++) {
    const i = Math.round((u - k * 0.012) * (pts.length - 1));
    if (i < 0) break;
    const p = pts[i]!;
    ctx.globalAlpha = 0.8 * (1 - k / 6);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5 - k * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string): void {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** Draws the sandbox in logical units. `now` is in milliseconds, on the same clock as the state's `lastAt`. */
export function drawSandbox(ctx: CanvasRenderingContext2D, v: View, st: SandboxState, now: number, version: string): void {
  const L = sandboxLayout(v);
  const since = (now - st.lastAt) / 1000;
  ctx.fillStyle = COLORS.sky;
  ctx.fillRect(0, 0, v.width, v.height);

  ctx.save();
  if (st.fx.shake > 0) ctx.translate(Math.sin(now * 0.09) * st.fx.shake, Math.cos(now * 0.11) * st.fx.shake);

  // The guide: a soft finger-wide band with a thin line down its middle.
  const guide = resample(st.sigil.points, 96).map((p) => toGuide(L, p));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLORS.guide;
  ctx.lineWidth = 22;
  polyline(ctx, guide);
  ctx.strokeStyle = COLORS.guideLine;
  ctx.lineWidth = 1.5;
  polyline(ctx, guide);
  arrows(ctx, guide);

  // The sigil lights up for a moment when the spell takes.
  const landed = st.last && (st.last.outcome === 'clean' || st.last.outcome === 'overchannel');
  if (landed && since < 1) {
    ctx.globalAlpha = 1 - since;
    ctx.strokeStyle = st.last!.outcome === 'overchannel' ? '#ffffff' : COLORS.good;
    ctx.lineWidth = 5;
    polyline(ctx, guide);
    ctx.globalAlpha = 1;
  }

  const start = guide[0]!;
  ctx.fillStyle = COLORS.good;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.arc(start.x, start.y, 8 + 2 * Math.sin(now / 250), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (st.drawing) {
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.25)';
    ctx.lineWidth = 16;
    polyline(ctx, st.stroke);
    ctx.strokeStyle = COLORS.stroke;
    ctx.lineWidth = 4.5;
    polyline(ctx, st.stroke);
  } else {
    if (st.last) {
      // The last stroke stays, coloured by how far each part strayed: gold on the line, red off it.
      const { points, errors } = st.last;
      ctx.globalAlpha = Math.max(0.45, 1 - since / 2.5);
      ctx.lineWidth = 4.5;
      for (let i = 1; i < points.length; i++) {
        const e = Math.max(errors[i - 1]!, errors[i]!);
        ctx.strokeStyle = e < NEAR ? COLORS.good : e < OFF ? COLORS.near : COLORS.off;
        polyline(ctx, [points[i - 1]!, points[i]!]);
      }
      ctx.globalAlpha = 1;
    }
    if (!st.last || since > 2.5) comet(ctx, guide, st.sigil, now);
  }

  drawFx(ctx, st.fx, v.width, v.height);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mid = v.width / 2;
  text(ctx, st.sigil.name, mid, L.titleY, '600 20px Georgia, "Times New Roman", serif', COLORS.faint);
  if (st.last) {
    const [title, detail, color] = resultLines(st.last);
    text(ctx, title, mid, L.resultY, '600 28px Georgia, "Times New Roman", serif', color);
    text(ctx, detail, mid, L.detailY, '12px system-ui, sans-serif', COLORS.ink);
  } else {
    text(ctx, 'Trace the flame', mid, L.resultY, '600 26px Georgia, "Times New Roman", serif', COLORS.ink);
    text(ctx, 'Start at the dot and follow the arrows', mid, L.detailY, '13px system-ui, sans-serif', COLORS.faint);
  }

  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = COLORS.faint;
  ctx.textAlign = 'right';
  ctx.fillText(`v${version}`, v.width - 10, v.height - 12);
  if (st.streak > 1) {
    ctx.textAlign = 'left';
    ctx.fillText(`Streak ${st.streak}`, 10, v.height - 12);
  }
}

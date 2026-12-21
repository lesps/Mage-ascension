import { demoAt, demoSeconds, joinFractions, pieceName } from '../core/Coach';
import { OPENINGS, School, Sigil, SIGILS } from '../core/Sigils';
import { Pt, resample } from '../core/Trace';
import { TUNING } from '../core/Tuning';
import { Dummy } from '../core/Yard';
import { scoreLine, type PracticeState } from '../ui/Practice';
import { drawFx } from './Effects';
import { View } from './Viewport';

export const COLORS = {
  sky: '#14102a',
  ink: '#f2e6c9',
  faint: 'rgba(242, 230, 201, 0.45)',
  stroke: '#fff1c9',
  good: '#ffd27a',
  near: '#ff9a4a',
  off: '#ff4a5a',
  wood: '#8a6a4a',
  straw: '#d8b46a',
  ward: '#7ad7ff',
  bond: '#c9a8ff',
};

/** Each school's colour, for its guides, shapes and labels. */
export const SCHOOL_COLORS: Record<School, string> = {
  evocation: '#ffb347',
  abjuration: '#7ad7ff',
  transmutation: '#8fe39a',
  conjuration: '#ffd27a',
  necromancy: '#b0a4c8',
  divination: '#e6f2ff',
  enchantment: '#ff9ad5',
  illusion: '#c9a8ff',
};
export const SCHOOL_NAMES: Record<School, string> = {
  evocation: 'Evocation',
  abjuration: 'Abjuration',
  transmutation: 'Transmutation',
  conjuration: 'Conjuration',
  necromancy: 'Necromancy',
  divination: 'Divination',
  enchantment: 'Enchantment',
  illusion: 'Illusion',
};

/** Normalized distance at which a point of the stroke turns from gold to orange, and from orange to red. */
const NEAR = 0.12;
const OFF = 0.3;

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function boxOf(pts: Pt[]): Box {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

export const sigilBox = (s: Sigil): Box => boxOf(s.points);

/** The frame every sigil is laid out in, so the guide can show all of them at one size. */
export const FRAME = boxOf(SIGILS.flatMap((s) => s.points));

/** At most this many logical units per frame unit: Fire Bolt's flame shows at milestone 2's size (380 tall) and no bigger. */
const MAX_UNIT = 380 / 6;

export interface PracticeLayout {
  titleY: number;
  resultY: number;
  detailY: number;
  /** Logical units per frame unit, and where the frame's origin (every sigil's start) sits on screen. */
  unit: number;
  gx: number;
  gy: number;
  /** Where the dummies stand and spells land. */
  field: { x: number; y: number; width: number; height: number };
}

export function practiceLayout(v: View): PracticeLayout {
  const titleY = 28;
  const resultY = 58;
  const detailY = 84;
  const top = detailY + 24;
  const bottom = v.height - 28;
  const fw = FRAME.maxX - FRAME.minX;
  const fh = FRAME.maxY - FRAME.minY;
  const unit = Math.min(MAX_UNIT, (bottom - top) / fh, (v.width - 24) / fw);
  const gx = v.width / 2 - ((FRAME.minX + FRAME.maxX) / 2) * unit;
  const gy = (top + bottom) / 2 - ((FRAME.minY + FRAME.maxY) / 2) * unit;
  const field = { x: 20, y: detailY + 40, width: v.width - 40, height: v.height - detailY - 40 - 50 };
  return { titleY, resultY, detailY, unit, gx, gy, field };
}

/** A frame point placed on screen at the guide. */
export function toGuide(L: PracticeLayout, p: Pt): Pt {
  return { x: L.gx + p.x * L.unit, y: L.gy + p.y * L.unit };
}

function polyline(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
}

/** Small chevrons along a path that point the way to draw. */
function arrows(ctx: CanvasRenderingContext2D, pts: Pt[], color: string, every = 8): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  for (let i = 5; i < pts.length - 3; i += every) {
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

const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

/** A guide band with a thin line down its middle. */
function guideLine(ctx: CanvasRenderingContext2D, pts: Pt[], color: string, strength: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(color, 0.14 * strength);
  ctx.lineWidth = 22;
  polyline(ctx, pts);
  ctx.strokeStyle = alpha(color, 0.5 * strength);
  ctx.lineWidth = 1.5;
  polyline(ctx, pts);
}

/** A dot that runs along a path at the sigil's par speed, to show the way and the pace. */
function comet(ctx: CanvasRenderingContext2D, pts: Pt[], u: number): void {
  if (u < 0 || u > 1) return;
  ctx.fillStyle = COLORS.ink;
  for (let k = 0; k < 6; k++) {
    const i = Math.round((u - k * 0.012) * (pts.length - 1));
    if (i < 0) break;
    ctx.globalAlpha = 0.8 * (1 - k / 6);
    ctx.beginPath();
    ctx.arc(pts[i]!.x, pts[i]!.y, 5 - k * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center'): void {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}

/** A label next to a point, kept on screen and clear of the labels already in `taken`. */
function label(ctx: CanvasRenderingContext2D, v: View, s: string, at: Pt, color: string, taken: Box[] = []): void {
  ctx.font = '600 13px system-ui, sans-serif';
  const w = s.length * 13 * 0.6;
  const x = Math.max(6 + w / 2, Math.min(v.width - 6 - w / 2, at.x));
  let y = Math.max(110, Math.min(v.height - 40, at.y));
  const hits = (yy: number) => taken.some((b) => x - w / 2 < b.maxX && x + w / 2 > b.minX && yy - 8 < b.maxY && yy + 8 > b.minY);
  for (let i = 0; i < 6 && hits(y); i++) y += 17;
  taken.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - 8, maxY: y + 8 });
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(20, 16, 42, 0.8)';
  ctx.textAlign = 'center';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** A training dummy: a post, a straw body with arms, a sack head; it flinches when hit. */
function drawDummy(ctx: CanvasRenderingContext2D, d: Dummy, now: number, dim: number): void {
  ctx.save();
  ctx.globalAlpha = dim;
  ctx.translate(d.x, d.y + 22);
  const flinch = Number.isFinite(d.sinceHit) ? Math.sin(d.sinceHit * 30) * Math.exp(-d.sinceHit * 6) * 0.35 : 0;
  ctx.rotate(flinch);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const hurt = d.sinceHit < 0.12;
  ctx.strokeStyle = COLORS.wood;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, -40);
  ctx.moveTo(-16, -30);
  ctx.lineTo(16, -30);
  ctx.stroke();
  ctx.fillStyle = hurt ? '#ffffff' : d.burning > 0 ? '#c9884a' : COLORS.straw;
  ctx.beginPath();
  ctx.ellipse(0, -22, 9, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -44, 7, 0, Math.PI * 2);
  ctx.fill();
  if (d.shocked > 0) {
    ctx.strokeStyle = '#e6f2ff';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const a = (now / 40 + i * 2.1) % (Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, -24 + Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * 18, -24 + Math.sin(a) * 22);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (d.ward > 0) {
    ctx.save();
    ctx.globalAlpha = dim * (0.35 + 0.5 * (d.ward / Math.max(1, d.wardMax)));
    ctx.strokeStyle = COLORS.ward;
    ctx.fillStyle = alpha(COLORS.ward, 0.12);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 30 + Math.sin(now / 300 + d.id) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawYard(ctx: CanvasRenderingContext2D, st: PracticeState, now: number, dim: number): void {
  const ds = st.yard.dummies;
  ctx.save();
  ctx.globalAlpha = dim;
  ctx.strokeStyle = COLORS.bond;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -now / 40;
  for (const d of ds)
    if (d.bond !== null && d.bond > d.id) {
      const o = ds[d.bond]!;
      polyline(ctx, [d, o]);
    }
  ctx.restore();
  for (const d of ds) drawDummy(ctx, d, now, dim);
}

/** Where each live sigil's guide is drawn: placed so its start sits under the finger's first touch. */
function liveGuides(st: PracticeState, L: PracticeLayout): { sigil: Sigil; pts: Pt[] }[] {
  const s0 = st.stroke[0];
  const origin = toGuide(L, { x: 0, y: 0 });
  const off = s0 ? { x: s0.x - origin.x, y: s0.y - origin.y } : { x: 0, y: 0 };
  return st.selector.alive.map((sigil) => ({
    sigil,
    pts: resample(sigil.points, 160).map((p) => {
      const q = toGuide(L, p);
      return { x: q.x + off.x, y: q.y + off.y };
    }),
  }));
}

/** Each floating mark's size (logical units per box unit) and the cell it sits in. */
const REMIND_SIZE = 28;
const CELL_W = 84;
const CELL_H = 100;

/**
 * Where a long press floats each open school's mark: in rows of up to four just above the finger
 * (below it when there's no room above), so the hand never covers them. Only open schools show,
 * since the others can't be cast yet.
 */
export function reminderSpots(v: View, at: Pt, schools: School[]): { school: School; center: Pt }[] {
  const cols = Math.min(4, schools.length);
  const rows = Math.ceil(schools.length / cols);
  const [bw, bh] = [cols * CELL_W, rows * CELL_H];
  const left = Math.max(8, Math.min(v.width - 8 - bw, at.x - bw / 2));
  let top = at.y - 56 - bh;
  if (top < 106) top = at.y + 56;
  top = Math.max(106, Math.min(v.height - 8 - bh, top));
  return schools.map((school, i) => {
    const [r, c] = [Math.floor(i / cols), i % cols];
    const inRow = Math.min(cols, schools.length - r * cols);
    const shift = ((cols - inRow) * CELL_W) / 2;
    return { school, center: { x: left + shift + (c + 0.5) * CELL_W, y: top + r * CELL_H + REMIND_SIZE + 6 } };
  });
}

function drawReminder(ctx: CanvasRenderingContext2D, v: View, st: PracticeState, at: Pt, fade: number): void {
  for (const { school, center } of reminderSpots(v, at, st.schools)) {
    const color = SCHOOL_COLORS[school];
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(20, 16, 42, 0.75)';
    ctx.beginPath();
    ctx.arc(center.x, center.y, REMIND_SIZE + 8, 0, Math.PI * 2);
    ctx.fill();
    const pts = resample(OPENINGS[school].points, 40).map((p) => ({ x: center.x + p.x * REMIND_SIZE, y: center.y + p.y * REMIND_SIZE }));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    polyline(ctx, pts);
    // One arrowhead at the end shows the way round.
    const [a, b] = [pts[pts.length - 3]!, pts[pts.length - 1]!];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.beginPath();
    ctx.moveTo(b.x + Math.cos(ang + 2.6) * 9, b.y + Math.sin(ang + 2.6) * 9);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(b.x + Math.cos(ang - 2.6) * 9, b.y + Math.sin(ang - 2.6) * 9);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pts[0]!.x, pts[0]!.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    label(ctx, v, SCHOOL_NAMES[school], { x: center.x, y: center.y + REMIND_SIZE + 22 }, alpha(color, fade));
  }
  ctx.globalAlpha = 1;
}

function drawSelect(ctx: CanvasRenderingContext2D, v: View, st: PracticeState, L: PracticeLayout, now: number, since: number): void {
  if (st.drawing) {
    const s0 = st.stroke[0]!;
    const schools = new Set(st.selector.alive.map((s) => s.school));
    if (schools.size === 1) {
      // The school is known: show only its spells that still fit, branching from where you started.
      const guides = liveGuides(st, L);
      const locked = st.selector.locked;
      for (const g of guides) guideLine(ctx, g.pts, SCHOOL_COLORS[g.sigil.school], locked ? 1.4 : 0.8);
      if (locked) arrows(ctx, guides[0]!.pts, alpha(SCHOOL_COLORS[locked.school], 0.6), 10);
      const followed = guides.find((g) => g.sigil === st.following?.sigil);
      if (followed) {
        // Where the pieces join, filled once passed, and the pace dot running at par from when you set off.
        const joins = joinFractions(followed.sigil);
        const at = st.following!.at;
        for (const j of joins) {
          const q = followed.pts[Math.round(j * (followed.pts.length - 1))]!;
          ctx.strokeStyle = SCHOOL_COLORS[followed.sigil.school];
          ctx.fillStyle = at >= j ? SCHOOL_COLORS[followed.sigil.school] : 'rgba(20, 16, 42, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(q.x, q.y, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        comet(ctx, followed.pts, (now - s0.t) / 1000 / followed.sigil.parSeconds);
      }
      const taken: Box[] = [];
      for (const g of guides) label(ctx, v, g.sigil.name, g.pts[g.pts.length - 1]!, SCHOOL_COLORS[g.sigil.school], taken);
    } else if (st.reminding) drawReminder(ctx, v, st, s0, st.stroke.length > 1 ? 0.55 : 1);
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.25)';
    ctx.lineWidth = 16;
    polyline(ctx, st.stroke);
    // The stroke itself, gold while it follows the guide, turning orange and red where it drifts.
    ctx.lineWidth = 4.5;
    for (let i = 1; i < st.stroke.length; i++) {
      const d = st.drifts[i] ?? 0;
      ctx.strokeStyle = d < TUNING.coach.driftNear ? COLORS.stroke : d < TUNING.coach.driftOff ? COLORS.near : COLORS.off;
      polyline(ctx, [st.stroke[i - 1]!, st.stroke[i]!]);
    }
    if (st.stroke.length === 1) {
      ctx.fillStyle = COLORS.good;
      ctx.beginPath();
      ctx.arc(s0.x, s0.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  // A trace that fizzled or backfired stays for a moment, coloured by where it strayed.
  if (st.last && since < 2.5 && st.traceShown) {
    drawLastTrace(ctx, v, st, Math.max(0.3, 1 - since / 2.5));
    return;
  }
  drawWalkthrough(ctx, v, st, L, now);
}

/**
 * Idle: the spell being learned, piece by piece. Every piece is numbered at its start; the pace dot
 * runs each one at par and waits at each join, and the piece it's on is bright with its arrows and
 * its name. After a miss on this spell, its weakest piece glows orange with its score.
 */
function drawWalkthrough(ctx: CanvasRenderingContext2D, v: View, st: PracticeState, L: PracticeLayout, now: number): void {
  const s = st.focus;
  const color = SCHOOL_COLORS[s.school];
  const pts = resample(s.points, 200).map((p) => toGuide(L, p));
  const bounds = [0, ...joinFractions(s), 1];
  const slice = (k: number) => pts.slice(Math.round(bounds[k]! * 199), Math.round(bounds[k + 1]! * 199) + 1);
  const d = demoAt(s, st.idle % demoSeconds(s));
  const taken: Box[] = [];
  const weak = st.last?.sigil === s && st.last.coach.weakest.precision < TUNING.overchannelPrecision ? st.last.coach.weakest : null;
  guideLine(ctx, pts, color, 0.45);
  s.pieces.forEach((p, k) => {
    const own = slice(k);
    if (weak && weak.name === pieceName(p)) {
      ctx.strokeStyle = alpha(COLORS.near, 0.35 + 0.15 * Math.sin(now / 200));
      ctx.lineWidth = 26;
      polyline(ctx, own);
      label(ctx, v, `${weak.name} ${Math.round(weak.precision * 100)}%`, own[Math.floor(own.length / 2)]!, COLORS.near, taken);
    }
    if (k <= d.piece) guideLine(ctx, own, color, k === d.piece ? 1.4 : 0.9);
    if (k === d.piece) arrows(ctx, own, alpha(color, 0.75), 10);
  });
  // Number each piece where it starts.
  s.pieces.forEach((_, k) => {
    const q = pts[Math.round(bounds[k]! * 199)]!;
    ctx.fillStyle = k === d.piece ? color : 'rgba(20, 16, 42, 0.85)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(q.x, q.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.textBaseline = 'middle';
    text(ctx, String(k + 1), q.x, q.y + 0.5, '700 12px system-ui, sans-serif', k === d.piece ? COLORS.sky : color);
  });
  comet(ctx, pts, d.u);
  const own = slice(d.piece);
  label(ctx, v, `${d.piece + 1} · ${pieceName(s.pieces[d.piece]!)}`, own[Math.floor(own.length / 2)]!, color, taken);
}

/** The last trace, coloured by how far each part strayed from its own piece of the sigil, with each piece's score. */
function drawLastTrace(ctx: CanvasRenderingContext2D, v: View, st: PracticeState, a: number, labels = true): void {
  if (!st.last) return;
  const { points, errors, pieces, weakest } = st.last.coach;
  ctx.globalAlpha = a;
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.5;
  for (let i = 1; i < points.length; i++) {
    if (pieces.some((p) => p.from === i)) continue;
    const e = Math.max(errors[i - 1]!, errors[i]!);
    ctx.strokeStyle = e < NEAR ? COLORS.good : e < OFF ? COLORS.near : COLORS.off;
    polyline(ctx, [points[i - 1]!, points[i]!]);
  }
  ctx.globalAlpha = 1;
  if (!labels || pieces.length < 2) return;
  const taken: Box[] = [];
  for (const p of pieces) {
    const color = p.precision >= TUNING.overchannelPrecision ? COLORS.good : p === weakest ? COLORS.off : COLORS.near;
    label(ctx, v, `${p.name} ${Math.round(p.precision * 100)}%`, points[Math.floor((p.from + p.to) / 2)]!, alpha(color, a), taken);
  }
}

function drawShape(ctx: CanvasRenderingContext2D, v: View, st: PracticeState, since: number): void {
  // While you aim, your trace lingers faintly so you can see how it went.
  if (since < 3) drawLastTrace(ctx, v, st, 0.5 * (1 - since / 3), false);
  if (!st.drawing || !st.held) return;
  const color = SCHOOL_COLORS[st.held.spell.school];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(color, 0.3);
  ctx.lineWidth = 16;
  polyline(ctx, st.stroke);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.5;
  polyline(ctx, st.stroke);
}

/** The words at the top: what to do, or what just happened. */
export function headline(st: PracticeState): { title: string; detail: string; color: string } {
  if (st.phase === 'select' && st.drawing) {
    const alive = st.selector.alive;
    const locked = st.selector.locked;
    const schools = new Set(alive.map((s) => s.school));
    if (schools.size > 1) return { title: st.reminding ? 'Draw a school’s mark' : 'Drawing…', detail: st.reminding ? 'Start from where you’re holding' : 'Hold still to see the school marks', color: COLORS.ink };
    const title = locked ? locked.name : SCHOOL_NAMES[alive[0]!.school];
    const color = locked ? SCHOOL_COLORS[locked.school] : COLORS.ink;
    const f = st.following;
    if (f && f.drift >= TUNING.coach.driftOff) return { title, detail: 'Drifting off the guide: ease back on', color };
    if (f) {
      const k = joinFractions(f.sigil).filter((j) => f.at >= j).length;
      return { title, detail: `${k + 1} of ${f.sigil.pieces.length}: ${pieceName(f.sigil.pieces[k]!)}`, color };
    }
    return { title, detail: locked ? 'Keep going and lift at the end' : alive.map((s) => s.name).join(' · '), color };
  }
  if (st.message) return st.message;
  return { title: st.focus.name, detail: 'Follow the dot. Tap for another spell', color: SCHOOL_COLORS[st.focus.school] };
}

/** Draws the practice yard in logical units. `now` is in milliseconds, on the same clock as the state's `lastAt`. */
export function drawPractice(ctx: CanvasRenderingContext2D, v: View, st: PracticeState, now: number, version: string): void {
  const L = practiceLayout(v);
  const since = (now - st.lastAt) / 1000;
  ctx.fillStyle = COLORS.sky;
  ctx.fillRect(0, 0, v.width, v.height);

  ctx.save();
  if (st.fx.shake > 0) ctx.translate(Math.sin(now * 0.09) * st.fx.shake, Math.cos(now * 0.11) * st.fx.shake);
  drawYard(ctx, st, now, st.phase === 'shape' ? 1 : st.drawing ? 0.25 : 0.45);
  if (st.phase === 'select') drawSelect(ctx, v, st, L, now, since);
  else drawShape(ctx, v, st, since);
  drawFx(ctx, st.fx, v.width, v.height);
  ctx.restore();

  ctx.textBaseline = 'middle';
  const mid = v.width / 2;
  const h = headline(st);
  text(ctx, st.phase === 'shape' ? 'Now place it' : 'Practice yard', mid, L.titleY, '600 18px Georgia, "Times New Roman", serif', COLORS.faint);
  const titleSize = Math.max(14, Math.min(24, Math.floor((v.width - 20) / (h.title.length * 0.6))));
  text(ctx, h.title, mid, L.resultY, `600 ${titleSize}px Georgia, "Times New Roman", serif`, h.color);
  text(ctx, h.detail, mid, L.detailY, '12px system-ui, sans-serif', COLORS.ink);

  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = COLORS.faint;
  text(ctx, `v${version}`, v.width - 10, v.height - 12, '11px system-ui, sans-serif', COLORS.faint, 'right');
  if (st.streak > 1) text(ctx, `Streak ${st.streak}`, 10, v.height - 12, '11px system-ui, sans-serif', COLORS.faint, 'left');
  if (st.phase === 'shape' && !st.drawing) text(ctx, 'Tap to let it go', mid, v.height - 12, '11px system-ui, sans-serif', COLORS.faint);
  else if (st.phase === 'select' && !st.drawing && st.message && st.last) text(ctx, scoreLine(st.last.score), mid, v.height - 30, '11px system-ui, sans-serif', COLORS.faint);
}

import type { Outcome, Pt } from '../core/Trace';

export type Rng = () => number;

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  /** Glowing fire adds light; smoke doesn't. */
  glow: boolean;
  /** Upward pull for smoke and flame (negative is up), in units per second squared. */
  lift: number;
}

export interface Ring {
  x: number;
  y: number;
  r: number;
  vr: number;
  life: number;
  max: number;
  color: string;
  width: number;
}

export interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  hot: boolean;
  /** Bursts where it stops when it hit something. */
  hit: boolean;
}

/** A crackling line, for lightning: a jagged polyline that flickers as it fades. */
export interface Arc {
  from: Pt;
  to: Pt;
  life: number;
  max: number;
  color: string;
  width: number;
}

/** A number or word that floats up from where something happened. */
export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  max: number;
}

/** Everything a cast leaves on screen. Plain data, stepped by `stepFx` and drawn by `drawFx`. */
export interface Fx {
  particles: Particle[];
  rings: Ring[];
  bolts: Bolt[];
  arcs: Arc[];
  floaters: Floater[];
  flash: { color: string; life: number; max: number } | null;
  /** Screen shake in logical units; decays on its own. */
  shake: number;
}

export const emptyFx = (): Fx => ({ particles: [], rings: [], bolts: [], arcs: [], floaters: [], flash: null, shake: 0 });

const FIRE = ['#fff3c4', '#ffd27a', '#ffb347', '#ff7a2b'];
const HOT = ['#ffffff', '#fff3c4', '#e6d4ff', '#c9a8ff', '#ffd27a'];
const SMOKE = ['#8a8496', '#6f6a7c', '#a49eb0'];
const BLOOD = ['#ff3b3b', '#ff6a4a', '#ff9a5c', '#ffd27a'];
const WARD = ['#e8f8ff', '#b8ecff', '#7ad7ff', '#c9a8ff'];
const SPARK = ['#ffffff', '#e6f2ff', '#b8d8ff', '#fff3c4'];

const pick = <T>(xs: T[], rng: Rng) => xs[Math.floor(rng() * xs.length) % xs.length]!;

function burst(fx: Fx, at: Pt, n: number, speed: number, colors: string[], rng: Rng, o: Partial<Particle> = {}): void {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const s = speed * (0.3 + rng() * 0.7);
    const max = 0.5 + rng() * 0.7;
    fx.particles.push({
      x: at.x,
      y: at.y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: max,
      max,
      size: 2 + rng() * 3,
      color: pick(colors, rng),
      glow: true,
      lift: -60,
      ...o,
    });
  }
}

/**
 * The effect for one trace at `at`, scaled by `scale` (the guide's size over 240).
 * Fizzle: a puff of smoke. Backfire: a red burst, a shake and a red flash.
 * Clean: a burst of power gathering. Overchannel: a bigger, white-hot burst, shockwaves and a flash.
 * The spell itself goes off later, where its shape puts it (see the spawn functions below).
 */
export function spawnCast(fx: Fx, outcome: Outcome, at: Pt, scale: number, rng: Rng): void {
  const k = Math.max(0.5, scale);
  switch (outcome) {
    case 'fizzle':
      burst(fx, at, 14, 40 * k, SMOKE, rng, { glow: false, lift: -40, size: 4 + rng() * 4 });
      break;
    case 'backfire':
      burst(fx, at, 46, 260 * k, BLOOD, rng, { lift: 120 });
      fx.rings.push({ x: at.x, y: at.y, r: 10, vr: 260 * k, life: 0.45, max: 0.45, color: '#ff4a4a', width: 4 });
      fx.flash = { color: '#ff3b3b', life: 0.35, max: 0.35 };
      fx.shake = 9 * k;
      break;
    case 'clean':
      burst(fx, at, 40, 170 * k, FIRE, rng);
      fx.rings.push({ x: at.x, y: at.y, r: 12, vr: 200 * k, life: 0.5, max: 0.5, color: '#ffb347', width: 3 });
      break;
    case 'overchannel':
      burst(fx, at, 90, 300 * k, HOT, rng);
      for (let i = 0; i < 3; i++)
        fx.rings.push({ x: at.x, y: at.y, r: 8 + i * 14, vr: (260 + i * 120) * k, life: 0.7 + i * 0.1, max: 0.7 + i * 0.1, color: i ? '#c9a8ff' : '#ffffff', width: 5 - i });
      fx.flash = { color: '#fff3c4', life: 0.25, max: 0.25 };
      fx.shake = 4 * k;
      break;
  }
}

/** A bolt that flies from `from` to `to` in `seconds`, bursting there if it hit; `power` sizes it. */
export function spawnBolt(fx: Fx, from: Pt, to: Pt, seconds: number, hit: boolean, power: number): void {
  const t = Math.max(0.05, seconds);
  const hot = power >= 1.5;
  fx.bolts.push({ x: from.x, y: from.y, vx: (to.x - from.x) / t, vy: (to.y - from.y) / t, size: (hot ? 11 : 8) * Math.max(0.8, power), life: t, hot, hit });
}

/** The kick of a spell leaving your mage's staff: a cone of sparks along `angle` and a quick ring. */
export function spawnMuzzle(fx: Fx, at: Pt, angle: number, colors: 'fire' | 'spark', rng: Rng): void {
  const palette = colors === 'fire' ? FIRE : SPARK;
  for (let i = 0; i < 16; i++) {
    const a = angle + (rng() - 0.5) * 0.9;
    const s = 120 + rng() * 160;
    const max = 0.2 + rng() * 0.25;
    fx.particles.push({ x: at.x, y: at.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max, size: 2 + rng() * 2.5, color: pick(palette, rng), glow: true, lift: 0 });
  }
  fx.rings.push({ x: at.x, y: at.y, r: 4, vr: 90, life: 0.18, max: 0.18, color: colors === 'fire' ? '#ffb347' : '#e6f2ff', width: 3 });
  fx.shake = Math.max(fx.shake, 2.5);
}

/** A lightning stroke from `from` to `to`, a few jagged lines that flicker out. */
export function spawnBeam(fx: Fx, from: Pt, to: Pt, power: number, rng: Rng): void {
  for (let i = 0; i < 3; i++) fx.arcs.push({ from, to, life: 0.45 + i * 0.1, max: 0.45 + i * 0.1, color: i ? '#b8d8ff' : '#ffffff', width: (i ? 2 : 3.5) * Math.max(0.8, power) });
  fx.flash = { color: '#e6f2ff', life: 0.15, max: 0.15 };
  burst(fx, from, 12, 120, SPARK, rng, { lift: 0 });
}

/** Fireball going off: a burst filling the circle and a ring to its edge. */
export function spawnBlast(fx: Fx, center: Pt, radius: number, power: number, rng: Rng): void {
  burst(fx, center, Math.round(50 + 30 * power), radius * 2.6, power >= 1.5 ? HOT : FIRE, rng);
  fx.rings.push({ x: center.x, y: center.y, r: 6, vr: radius / 0.3, life: 0.3, max: 0.3, color: '#ffb347', width: 6 });
  fx.rings.push({ x: center.x, y: center.y, r: radius * 0.9, vr: radius * 0.4, life: 0.5, max: 0.5, color: '#ff7a2b', width: 3 });
  fx.flash = { color: '#ffb347', life: 0.2, max: 0.2 };
  fx.shake = 6;
}

/** Shield or Dispel Magic landing: a ring that settles onto the circle, or shrinks away from it. */
export function spawnCircle(fx: Fx, center: Pt, radius: number, kind: 'ward' | 'dispel', rng: Rng): void {
  if (kind === 'ward') {
    fx.rings.push({ x: center.x, y: center.y, r: radius * 1.3, vr: -radius * 0.9, life: 0.35, max: 0.35, color: '#7ad7ff', width: 4 });
    burst(fx, center, 24, radius * 1.5, WARD, rng, { lift: -20 });
  } else {
    fx.rings.push({ x: center.x, y: center.y, r: radius, vr: -radius * 2, life: 0.45, max: 0.45, color: '#c9a8ff', width: 4 });
    burst(fx, center, 30, radius * 2, ['#c9a8ff', '#e6d4ff', '#8a8496'], rng, { lift: -30 });
  }
}

/** Sparks along a line, for Warding Bond. */
export function spawnLink(fx: Fx, from: Pt, to: Pt, rng: Rng): void {
  for (let i = 0; i <= 10; i++) {
    const at = { x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 };
    burst(fx, at, 2, 30, WARD, rng, { lift: -20 });
  }
}

/** Sparks where something was hit. */
export function spawnHit(fx: Fx, at: Pt, element: 'fire' | 'lightning' | 'ward', rng: Rng): void {
  burst(fx, at, 14, 140, element === 'fire' ? FIRE : element === 'ward' ? WARD : SPARK, rng);
}

/** Embers rising off something burning. */
export function spawnEmber(fx: Fx, at: Pt, rng: Rng): void {
  burst(fx, { x: at.x + (rng() - 0.5) * 16, y: at.y + (rng() - 0.5) * 16 }, 1, 20, FIRE, rng, { lift: -90, size: 1.5 + rng() * 2 });
}

export function spawnFloater(fx: Fx, at: Pt, text: string, color: string, size = 18): void {
  fx.floaters.push({ x: at.x, y: at.y, text, color, size, life: 1.1, max: 1.1 });
}

export function stepFx(fx: Fx, dt: number, rng: Rng): void {
  for (const b of fx.bolts) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 && b.hit) burst(fx, b, b.hot ? 40 : 24, b.hot ? 220 : 160, b.hot ? HOT : FIRE, rng);
    const n = b.hot ? 3 : 2;
    for (let i = 0; i < n; i++)
      fx.particles.push({
        x: b.x + (rng() - 0.5) * b.size,
        y: b.y + (rng() - 0.5) * b.size,
        vx: -b.vx * 0.08 + (rng() - 0.5) * 40,
        vy: -b.vy * 0.08 + (rng() - 0.5) * 40,
        life: 0.35,
        max: 0.35,
        size: b.size * (0.3 + rng() * 0.4),
        color: pick(b.hot ? HOT : FIRE, rng),
        glow: true,
        lift: 0,
      });
  }
  fx.bolts = fx.bolts.filter((b) => b.life > 0);
  for (const p of fx.particles) {
    const drag = Math.exp(-3 * dt);
    p.vx *= drag;
    p.vy = p.vy * drag + p.lift * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
  for (const r of fx.rings) {
    r.r += r.vr * dt;
    r.life -= dt;
  }
  fx.rings = fx.rings.filter((r) => r.life > 0 && r.r > 0);
  for (const a of fx.arcs) a.life -= dt;
  fx.arcs = fx.arcs.filter((a) => a.life > 0);
  for (const f of fx.floaters) {
    f.y -= 40 * dt;
    f.life -= dt;
  }
  fx.floaters = fx.floaters.filter((f) => f.life > 0);
  if (fx.flash) {
    fx.flash.life -= dt;
    if (fx.flash.life <= 0) fx.flash = null;
  }
  fx.shake = fx.shake < 0.01 ? 0 : fx.shake * Math.exp(-8 * dt);
}

export function fxAlive(fx: Fx): boolean {
  return fx.particles.length + fx.rings.length + fx.bolts.length + fx.arcs.length + fx.floaters.length > 0 || fx.flash !== null || fx.shake > 0;
}

/** Draws in logical units; `w` and `h` are the view's logical size (for the flash). */
export function drawFx(ctx: CanvasRenderingContext2D, fx: Fx, w: number, h: number): void {
  ctx.save();
  for (const p of fx.particles) {
    if (p.glow) continue;
    ctx.globalAlpha = 0.5 * (p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - 0.6 * (p.life / p.max)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const p of fx.particles) {
    if (!p.glow) continue;
    ctx.globalAlpha = p.life / p.max;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const r of fx.rings) {
    ctx.globalAlpha = r.life / r.max;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.width;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const b of fx.bolts) {
    ctx.globalAlpha = 1;
    for (const [s, c] of [
      [2.2, b.hot ? 'rgba(201,168,255,0.35)' : 'rgba(255,122,43,0.35)'],
      [1.3, b.hot ? '#e6d4ff' : '#ffb347'],
      [0.7, '#fff3c4'],
    ] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const a of fx.arcs) {
    ctx.globalAlpha = a.life / a.max;
    ctx.strokeStyle = a.color;
    ctx.lineWidth = a.width;
    ctx.beginPath();
    ctx.moveTo(a.from.x, a.from.y);
    // A fresh jag every frame as it fades, so it crackles (worked out from its age, not drawn at random).
    const n = 12;
    const [dx, dy] = [a.to.x - a.from.x, a.to.y - a.from.y];
    const len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < n; i++) {
      const h = Math.sin(i * 12.9898 + Math.round(a.life * 30) * 78.233) * 43758.5453;
      const jag = (h - Math.floor(h) - 0.5) * 22;
      ctx.lineTo(a.from.x + (dx * i) / n + (-dy / len) * jag, a.from.y + (dy * i) / n + (dx / len) * jag);
    }
    ctx.lineTo(a.to.x, a.to.y);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of fx.floaters) {
    ctx.globalAlpha = Math.min(1, (f.life / f.max) * 2);
    ctx.font = `700 ${f.size}px system-ui, sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20, 16, 42, 0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  if (fx.flash) {
    ctx.globalAlpha = 0.35 * (fx.flash.life / fx.flash.max);
    ctx.fillStyle = fx.flash.color;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

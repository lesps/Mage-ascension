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
  vy: number;
  size: number;
  life: number;
  hot: boolean;
}

/** Everything a cast leaves on screen. Plain data, stepped by `stepFx` and drawn by `drawFx`. */
export interface Fx {
  particles: Particle[];
  rings: Ring[];
  bolts: Bolt[];
  flash: { color: string; life: number; max: number } | null;
  /** Screen shake in logical units; decays on its own. */
  shake: number;
}

export const emptyFx = (): Fx => ({ particles: [], rings: [], bolts: [], flash: null, shake: 0 });

const FIRE = ['#fff3c4', '#ffd27a', '#ffb347', '#ff7a2b'];
const HOT = ['#ffffff', '#fff3c4', '#e6d4ff', '#c9a8ff', '#ffd27a'];
const SMOKE = ['#8a8496', '#6f6a7c', '#a49eb0'];
const BLOOD = ['#ff3b3b', '#ff6a4a', '#ff9a5c', '#ffd27a'];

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
 * The effect for one cast at `at`, scaled by `scale` (the guide's size over 240).
 * Fizzle: a puff of smoke. Backfire: a red burst, a shake and a red flash.
 * Clean: a flame burst and a bolt. Overchannel: a bigger, white-hot burst, shockwaves, a flash and a bigger bolt.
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
      fx.bolts.push({ x: at.x, y: at.y, vy: -520 * k, size: 9 * k, life: 1.4, hot: false });
      break;
    case 'overchannel':
      burst(fx, at, 90, 300 * k, HOT, rng);
      for (let i = 0; i < 3; i++)
        fx.rings.push({ x: at.x, y: at.y, r: 8 + i * 14, vr: (260 + i * 120) * k, life: 0.7 + i * 0.1, max: 0.7 + i * 0.1, color: i ? '#c9a8ff' : '#ffffff', width: 5 - i });
      fx.bolts.push({ x: at.x, y: at.y, vy: -720 * k, size: 15 * k, life: 1.4, hot: true });
      fx.flash = { color: '#fff3c4', life: 0.25, max: 0.25 };
      fx.shake = 4 * k;
      break;
  }
}

export function stepFx(fx: Fx, dt: number, rng: Rng): void {
  for (const b of fx.bolts) {
    b.y += b.vy * dt;
    b.life -= dt;
    const n = b.hot ? 3 : 2;
    for (let i = 0; i < n; i++)
      fx.particles.push({
        x: b.x + (rng() - 0.5) * b.size,
        y: b.y + b.size * 0.6,
        vx: (rng() - 0.5) * 40,
        vy: 60 + rng() * 60,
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
  fx.rings = fx.rings.filter((r) => r.life > 0);
  if (fx.flash) {
    fx.flash.life -= dt;
    if (fx.flash.life <= 0) fx.flash = null;
  }
  fx.shake = fx.shake < 0.01 ? 0 : fx.shake * Math.exp(-8 * dt);
}

export function fxAlive(fx: Fx): boolean {
  return fx.particles.length + fx.rings.length + fx.bolts.length > 0 || fx.flash !== null || fx.shake > 0;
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
  ctx.globalCompositeOperation = 'source-over';
  if (fx.flash) {
    ctx.globalAlpha = 0.35 * (fx.flash.life / fx.flash.max);
    ctx.fillStyle = fx.flash.color;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

import type { Shape } from './Shape';
import type { Dice, Spell } from './Spells';
import type { Pt } from './Trace';

export type Rng = () => number;

/** How far from a dummy's centre a spell still touches it, in logical units. */
export const DUMMY_RADIUS = 16;
/** Half the width of a bolt or beam. */
const BEAM_HALF = 7;
/** How fast a bolt flies, in logical units per second. */
const BOLT_SPEED = 900;
/** How fast Fireball streaks from your mage to where it bursts, in logical units per second. */
const STREAK_SPEED = 700;
/** Where your mage stands, as fractions of the field: bottom centre, below the dummies. */
const MAGE_SPOT: [number, number] = [0.5, 0.88];
/** How long wards and bonds last, in seconds. */
const LASTS = 30;

/** A training dummy: no health to lose, it just shows what each spell did. */
export interface Dummy {
  id: number;
  x: number;
  y: number;
  /** Points of damage the current ward can still absorb (0: no ward), and what it started with. */
  ward: number;
  wardMax: number;
  wardLeft: number;
  /** The dummy this one is bonded to, and for how much longer. */
  bond: number | null;
  bondLeft: number;
  /** Seconds left of burning or crackling, after fire or lightning. */
  burning: number;
  shocked: number;
  /** Seconds since it was last hit (for the flinch), and all the damage it has taken. */
  sinceHit: number;
  total: number;
}

export type YardEvent =
  | { kind: 'damage'; dummy: number; amount: number; element: 'fire' | 'lightning' }
  | { kind: 'absorbed'; dummy: number; amount: number }
  | { kind: 'ward-broken'; dummy: number }
  | { kind: 'warded'; dummy: number; amount: number }
  | { kind: 'bonded'; a: number; b: number }
  | { kind: 'dispelled'; dummy: number };

/** What the cast looked like, for the effects: where a bolt flew, where a blast went off. */
export type CastVisual =
  | { kind: 'bolt'; from: Pt; to: Pt; hit: boolean; seconds: number }
  | { kind: 'beam'; from: Pt; to: Pt }
  | { kind: 'blast'; center: Pt; radius: number; from?: Pt; seconds?: number }
  | { kind: 'ward'; center: Pt; radius: number }
  | { kind: 'bond'; from: Pt; to: Pt }
  | { kind: 'dispel'; center: Pt; radius: number };

export interface CastResult {
  /** False when the shape didn't fit the spell (a bond drawn between nothing): the spell is still held. */
  landed: boolean;
  text: string;
  visual: CastVisual | null;
}

/** Where the dummies stand, as fractions of the field: a spread-out row and a close pair you can catch together. */
const SPOTS: [number, number][] = [
  [0.2, 0.2],
  [0.5, 0.08],
  [0.8, 0.2],
  [0.38, 0.52],
  [0.62, 0.52],
];

export function roll([n, sides]: Dice, rng: Rng): number {
  let total = 0;
  for (let i = 0; i < n; i++) total += 1 + Math.min(sides - 1, Math.floor(rng() * sides));
  return total;
}

const dummies = (n: number) => (n === 1 ? '1 dummy' : `${n} dummies`);

/**
 * The practice yard: training dummies that spells land on. Plain rules with no drawing, so tests
 * can cast at it with a seeded random source. Damage, wards and bonds happen here; the render code
 * turns `events` into numbers and sparks and clears them.
 */
export class Yard {
  dummies: Dummy[] = [];
  events: YardEvent[] = [];
  /** Bolts in flight: damage that lands after `in` seconds. */
  private pending: { in: number; dummy: number; amount: number; element: 'fire' | 'lightning' }[] = [];
  /** The field, in logical units. */
  bounds = { x: 0, y: 0, width: 360, height: 640 };
  /** Where your mage stands: projectiles fly from here. */
  mage: Pt = { x: 180, y: 560 };

  /** Lays the dummies out on a field; keeps what is on them if they already stand. */
  place(x: number, y: number, width: number, height: number): void {
    this.bounds = { x, y, width, height };
    this.mage = { x: x + MAGE_SPOT[0] * width, y: y + MAGE_SPOT[1] * height };
    SPOTS.forEach(([fx, fy], id) => {
      const at = { x: x + fx * width, y: y + fy * height };
      const d = this.dummies[id];
      if (d) Object.assign(d, at);
      else
        this.dummies.push({ id, ...at, ward: 0, wardMax: 0, wardLeft: 0, bond: null, bondLeft: 0, burning: 0, shocked: 0, sinceHit: Infinity, total: 0 });
    });
  }

  /** Moves the dummies to these spots (one each, in order), keeping everything else about them. */
  arrange(spots: Pt[]): void {
    spots.forEach((at, id) => {
      const d = this.dummies[id];
      if (d) Object.assign(d, { x: at.x, y: at.y });
    });
  }

  /** Dummies a ray from `from` through `to` passes, nearest first, with how far along it each is. */
  private along(from: Pt, to: Pt): { d: Dummy; t: number }[] {
    const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const [ux, uy] = [(to.x - from.x) / len, (to.y - from.y) / len];
    return this.dummies
      .map((d) => {
        const [dx, dy] = [d.x - from.x, d.y - from.y];
        return { d, t: dx * ux + dy * uy, off: Math.abs(dx * uy - dy * ux) };
      })
      .filter((h) => h.t >= -DUMMY_RADIUS && h.off <= DUMMY_RADIUS + BEAM_HALF)
      .sort((a, b) => a.t - b.t);
  }

  /** Where a ray from `from` through `to` leaves the field. */
  edge(from: Pt, to: Pt): Pt {
    const { x, y, width, height } = this.bounds;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    let t = Infinity;
    if (dx > 0) t = Math.min(t, (x + width - from.x) / dx);
    if (dx < 0) t = Math.min(t, (x - from.x) / dx);
    if (dy > 0) t = Math.min(t, (y + height - from.y) / dy);
    if (dy < 0) t = Math.min(t, (y - from.y) / dy);
    if (!Number.isFinite(t) || t < 1) t = 1;
    return { x: from.x + dx * t, y: from.y + dy * t };
  }

  private inside(center: Pt, radius: number): Dummy[] {
    return this.dummies.filter((d) => Math.hypot(d.x - center.x, d.y - center.y) <= radius + DUMMY_RADIUS * 0.5);
  }

  private near(p: Pt): Dummy | null {
    let best: Dummy | null = null;
    let bestD = DUMMY_RADIUS * 2.5;
    for (const d of this.dummies) {
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dist < bestD) [best, bestD] = [d, dist];
    }
    return best;
  }

  /** Damage to one dummy: a bond shares it with the bonded dummy, then each one's ward soaks what it can. */
  hurt(id: number, amount: number, element: 'fire' | 'lightning'): void {
    const d = this.dummies[id];
    if (!d) return;
    const partner = d.bond !== null ? this.dummies[d.bond] : undefined;
    const shares: [Dummy, number][] = partner ? [[d, Math.ceil(amount / 2)], [partner, Math.floor(amount / 2)]] : [[d, amount]];
    for (const [who, share] of shares) {
      let left = share;
      if (who.ward > 0 && left > 0) {
        const soaked = Math.min(who.ward, left);
        who.ward -= soaked;
        left -= soaked;
        this.events.push({ kind: 'absorbed', dummy: who.id, amount: soaked });
        if (who.ward === 0) this.events.push({ kind: 'ward-broken', dummy: who.id });
      }
      if (left > 0) {
        who.total += left;
        who.sinceHit = 0;
        if (element === 'fire') who.burning = 2;
        else who.shocked = 0.6;
        this.events.push({ kind: 'damage', dummy: who.id, amount: left, element });
      }
    }
  }

  private unbond(d: Dummy): boolean {
    if (d.bond === null) return false;
    const other = this.dummies[d.bond];
    if (other && other.bond === d.id) {
      other.bond = null;
      other.bondLeft = 0;
    }
    d.bond = null;
    d.bondLeft = 0;
    return true;
  }

  /** What a line-shaped bolt or beam would hit if cast now: the dummies in order, and where it stops. */
  preview(spell: Spell, line: Shape): { to: Pt; hits: number[] } {
    if (line.kind !== 'line') return { to: { x: 0, y: 0 }, hits: [] };
    const { from, to } = line;
    const along = this.along(from, to);
    if (spell.effect.kind === 'bolt') {
      const hit = along[0];
      return hit ? { to: { x: hit.d.x, y: hit.d.y }, hits: [hit.d.id] } : { to: this.edge(from, to), hits: [] };
    }
    return { to: this.edge(from, to), hits: spell.effect.kind === 'beam' ? along.map((h) => h.d.id) : [] };
  }

  /**
   * Casts `spell` with the shape drawn for it, at `power` times its written strength (from the
   * trace). The shape must already be the spell's form.
   */
  cast(spell: Spell, shape: Shape, power: number, rng: Rng, opts: { from?: Pt } = {}): CastResult {
    const e = spell.effect;
    const name = spell.name;
    if (shape.kind === 'line') {
      const { from, to } = shape;
      if (e.kind === 'bolt') {
        const hit = this.along(from, to)[0];
        const end = hit ? { x: hit.d.x, y: hit.d.y } : this.edge(from, to);
        const seconds = Math.hypot(end.x - from.x, end.y - from.y) / BOLT_SPEED;
        if (!hit) return { landed: true, text: `${name} missed`, visual: { kind: 'bolt', from, to: end, hit: false, seconds } };
        const amount = Math.max(1, Math.round(roll(e.dice, rng) * power));
        this.pending.push({ in: seconds, dummy: hit.d.id, amount, element: e.element });
        return { landed: true, text: `${name} hits for ${amount}`, visual: { kind: 'bolt', from, to: end, hit: true, seconds } };
      }
      if (e.kind === 'beam') {
        const end = this.edge(from, to);
        const hits = this.along(from, to);
        if (!hits.length) return { landed: true, text: `${name} missed`, visual: { kind: 'beam', from, to: end } };
        const amount = Math.max(1, Math.round(roll(e.dice, rng) * power));
        for (const h of hits) this.hurt(h.d.id, amount, e.element);
        return { landed: true, text: `${name} hits ${dummies(hits.length)} for ${amount}`, visual: { kind: 'beam', from, to: end } };
      }
      if (e.kind === 'bond') {
        const [a, b] = [this.near(from), this.near(to)];
        if (!a || !b || a === b) return { landed: false, text: `${name} needs a line from one dummy to another`, visual: null };
        this.unbond(a);
        this.unbond(b);
        a.bond = b.id;
        b.bond = a.id;
        a.bondLeft = b.bondLeft = LASTS;
        this.events.push({ kind: 'bonded', a: a.id, b: b.id });
        return { landed: true, text: `${name} links two dummies`, visual: { kind: 'bond', from: { x: a.x, y: a.y }, to: { x: b.x, y: b.y } } };
      }
    }
    if (shape.kind === 'circle') {
      const { center } = shape;
      if (e.kind === 'blast') {
        const radius = Math.min(shape.radius, e.maxRadius);
        const caught = this.inside(center, radius);
        // Cast from your mage, it streaks there first and bursts when it arrives.
        const from = opts.from;
        const seconds = from ? Math.hypot(center.x - from.x, center.y - from.y) / STREAK_SPEED : 0;
        const visual = { kind: 'blast' as const, center, radius, ...(from ? { from, seconds } : {}) };
        if (!caught.length) return { landed: true, text: `${name} hits nothing`, visual };
        const amount = Math.max(1, Math.round(roll(e.dice, rng) * power));
        for (const d of caught) {
          if (seconds > 0) this.pending.push({ in: seconds, dummy: d.id, amount, element: e.element });
          else this.hurt(d.id, amount, e.element);
        }
        return { landed: true, text: `${name} hits ${dummies(caught.length)} for ${amount}`, visual };
      }
      if (e.kind === 'ward') {
        const radius = Math.min(shape.radius, e.maxRadius);
        const caught = this.inside(center, radius);
        const visual = { kind: 'ward' as const, center, radius };
        if (!caught.length) return { landed: true, text: `${name} wards nothing`, visual };
        const amount = Math.max(1, Math.round(e.strength * power));
        for (const d of caught) {
          d.ward = d.wardMax = amount;
          d.wardLeft = LASTS;
          this.events.push({ kind: 'warded', dummy: d.id, amount });
        }
        return { landed: true, text: `${name} wards ${dummies(caught.length)} against ${amount}`, visual };
      }
      if (e.kind === 'dispel') {
        const radius = Math.min(shape.radius, e.maxRadius);
        let ended = 0;
        for (const d of this.inside(center, radius)) {
          let any = false;
          if (d.ward > 0) {
            d.ward = d.wardMax = d.wardLeft = 0;
            ended++;
            any = true;
          }
          if (this.unbond(d)) {
            ended++;
            any = true;
          }
          if (any) this.events.push({ kind: 'dispelled', dummy: d.id });
        }
        const visual = { kind: 'dispel' as const, center, radius };
        return { landed: true, text: ended ? `${name} ends ${ended === 1 ? '1 effect' : `${ended} effects`}` : `${name}: nothing to end`, visual };
      }
    }
    return { landed: false, text: `${name} needs a ${spell.form}`, visual: null };
  }

  step(dt: number): void {
    for (const p of this.pending) p.in -= dt;
    const due = this.pending.filter((p) => p.in <= 0);
    this.pending = this.pending.filter((p) => p.in > 0);
    for (const p of due) this.hurt(p.dummy, p.amount, p.element);
    for (const d of this.dummies) {
      d.sinceHit += dt;
      d.burning = Math.max(0, d.burning - dt);
      d.shocked = Math.max(0, d.shocked - dt);
      if (d.ward > 0 && (d.wardLeft -= dt) <= 0) d.ward = d.wardMax = d.wardLeft = 0;
      if (d.bond !== null && (d.bondLeft -= dt) <= 0) this.unbond(d);
    }
  }

  /** True while a bolt is still in the air. */
  get busy(): boolean {
    return this.pending.length > 0;
  }
}

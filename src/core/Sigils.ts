import { pathLength, type Pt } from './Trace';

/** The eight schools of magic, as in the SRD. Evocation and Abjuration are open in this build. */
export const SCHOOLS = ['evocation', 'abjuration', 'transmutation', 'conjuration', 'necromancy', 'divination', 'enchantment', 'illusion'] as const;
export type School = (typeof SCHOOLS)[number];

/**
 * A glyph is one stroke, drawn in a set direction, inside its own box from -1 to 1 (y down). It is
 * the reusable unit of the sigil grammar: a spell is its school's opening stroke followed by a chain
 * of glyphs, and a big spell contains a small one by repeating its glyphs (Fireball is Fire Bolt's
 * flame plus a burst). Entry and exit are the directions the stroke starts and ends in, in radians
 * (screen angles, y down), so joins can be checked and, later, compressed seals can match them.
 */
export interface Glyph {
  id: string;
  points: Pt[];
  entry: number;
  exit: number;
}

/** One glyph in a chain: its size relative to the opening, and how far the stroke turns, in degrees, where it joins. */
export interface Part {
  glyph: Glyph;
  scale: number;
  turn: number;
}

/** Where each piece of a sigil sits in its flat points, from `from` to `to` inclusive. */
export interface Piece {
  glyph: Glyph;
  from: number;
  to: number;
}

/**
 * A spell's sigil: the school's opening plus a chain of glyphs, laid out as one stroke. `points` is
 * the flat stroke the scorer compares with (all sigils share one frame, starting at START, so a
 * school's sigils share their opening and branches line up for selection); `pieces` remembers where
 * each glyph sits in it.
 */
export interface Sigil {
  id: string;
  name: string;
  school: School;
  /** A practised hand traces it in this many seconds; full speed marks at or under it. */
  parSeconds: number;
  opening: Glyph;
  parts: Part[];
  points: Pt[];
  pieces: Piece[];
}

const p = (x: number, y: number): Pt => ({ x, y });
const TAU = Math.PI * 2;
const DEG = 180 / Math.PI;

/**
 * A Catmull-Rom curve through `ctrl`, as `per` points for each span (ends included once). `before`
 * and `after` are optional phantom points past each end that set the curve's direction there.
 */
function curve(ctrl: Pt[], per = 12, before?: Pt, after?: Pt): Pt[] {
  const out: Pt[] = [];
  const at = (i: number) => (i < 0 && before ? before : i >= ctrl.length && after ? after : ctrl[Math.max(0, Math.min(ctrl.length - 1, i))]!);
  for (let i = 0; i < ctrl.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(ctrl[ctrl.length - 1]!);
  return out;
}

/** Straight segments through the points, with sharp corners. */
function lines(...pts: Pt[]): Pt[] {
  const out: Pt[] = [pts[0]!];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!, pts[i]!];
    const n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) * 16));
    for (let j = 1; j <= n; j++) out.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n });
  }
  return out;
}

/** The direction of a stroke over its first (or last) stretch: about a tenth of its length, at most 0.3 units. */
export function endDirection(pts: Pt[], atEnd: boolean): number {
  const seq = atEnd ? [...pts].reverse() : pts;
  const reach = Math.min(0.3, pathLength(pts) / 10);
  const a = seq[0]!;
  let d = 0;
  let b = seq[1]!;
  for (let i = 1; i < seq.length && d < reach; i++) {
    d += Math.hypot(seq[i]!.x - seq[i - 1]!.x, seq[i]!.y - seq[i - 1]!.y);
    b = seq[i]!;
  }
  return atEnd ? Math.atan2(a.y - b.y, a.x - b.x) : Math.atan2(b.y - a.y, b.x - a.x);
}

export function glyph(id: string, points: Pt[]): Glyph {
  return { id, points, entry: endDirection(points, false), exit: endDirection(points, true) };
}

/** The signed angle from `a` to `b`, in (-π, π]. */
export function angleBetween(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d <= -Math.PI) d += TAU;
  if (d > Math.PI) d -= TAU;
  return d;
}

/**
 * Lays a chain out as one stroke: the opening at START at scale 1, then each glyph from where the
 * last one ended, scaled, and turned so it enters at `turn` degrees from the direction the stroke
 * was heading.
 */
export function layout(opening: Glyph, parts: Part[]): { points: Pt[]; pieces: Piece[] } {
  const o0 = opening.points[0]!;
  const points = opening.points.map((q) => p(START.x + q.x - o0.x, START.y + q.y - o0.y));
  const pieces: Piece[] = [{ glyph: opening, from: 0, to: points.length - 1 }];
  let heading = opening.exit;
  for (const { glyph: g, scale, turn } of parts) {
    const rot = heading + turn / DEG - g.entry;
    const [c, s] = [Math.cos(rot), Math.sin(rot)];
    const at = points[points.length - 1]!;
    const g0 = g.points[0]!;
    const placed = g.points.map((q) => {
      const [dx, dy] = [(q.x - g0.x) * scale, (q.y - g0.y) * scale];
      return p(at.x + dx * c - dy * s, at.y + dx * s + dy * c);
    });
    pieces.push({ glyph: g, from: points.length - 1, to: points.length - 1 + placed.length - 1 });
    points.push(...placed.slice(1));
    heading = g.exit + rot;
  }
  return { points, pieces };
}

/** A part that keeps the glyph upright as authored: the turn is whatever the stroke's heading needs. */
function upright(prevExit: number, g: Glyph, scale: number): Part {
  return { glyph: g, scale, turn: angleBetween(prevExit, g.entry) * DEG };
}

/** Where every sigil starts, in frame units. */
export const START = p(0, 0);

// ---- Glyphs ----

/**
 * One smooth stroke with straight ends: straight from the first point to the second, a curve through
 * the middle points that leaves and meets those straight stretches without a kink, then straight
 * from the second-to-last point to the last. Glyphs are built this way so they never start or end
 * partway through a curve, and the only sharp corners in a sigil are its joins.
 */
function smooth(...ctrl: Pt[]): Pt[] {
  const n = ctrl.length;
  const [a, b] = [ctrl[0]!, ctrl[1]!];
  const [y, z] = [ctrl[n - 2]!, ctrl[n - 1]!];
  const mid = ctrl.slice(1, n - 1);
  const unit = (from: Pt, to: Pt) => {
    const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    return { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
  };
  // Phantoms chosen so the curve's tangent at each end runs along its straight stretch.
  const u = unit(a, b);
  const second = mid[1] ?? z;
  const k1 = 2 * Math.hypot(second.x - b.x, second.y - b.y);
  const before = { x: second.x - k1 * u.x, y: second.y - k1 * u.y };
  const v = unit(y, z);
  const penult = mid[mid.length - 2] ?? a;
  const k2 = 2 * Math.hypot(y.x - penult.x, y.y - penult.y);
  const after = { x: penult.x + k2 * v.x, y: penult.y + k2 * v.y };
  const middle = mid.length > 1 ? curve(mid, 14, before, after) : [b];
  return [...lines(a, b).slice(0, -1), ...middle.slice(0, -1), ...lines(y, z)];
}

/**
 * Each school's opening mark: a short, smooth stroke drawn anywhere that names the school. Every mark
 * starts off in its own direction (at least 40 degrees apart) and has its own shape, and starts and
 * ends on a straight stretch so the corner into the next glyph stays sharp. All eight are designed
 * now, though only two schools are open, so a later school can't make an early mark ambiguous; a
 * test checks they all differ within their first third.
 */
export const OPENINGS: Record<School, Glyph> = {
  /** A flick of flame: up, curling over to the right and down. */
  evocation: glyph('evocation-opening', smooth(p(-0.55, 0.95), p(-0.55, 0.15), p(-0.35, -0.6), p(0.15, -0.85), p(0.5, -0.45), p(0.55, 0.15), p(0.55, 0.7))),
  /** A ward's curve: down, rounding off to the right along the ground. */
  abjuration: glyph('abjuration-opening', smooth(p(-0.7, -0.85), p(-0.7, -0.15), p(-0.55, 0.45), p(-0.1, 0.65), p(0.3, 0.65), p(0.85, 0.65))),
  /** A turn: right, looping back up and round underneath, then away right again. */
  transmutation: glyph('transmutation-opening', smooth(p(-0.9, 0.2), p(-0.2, 0.2), p(0.35, 0.05), p(0.35, -0.55), p(-0.15, -0.7), p(-0.45, -0.25), p(-0.2, 0.45), p(0.3, 0.7), p(0.9, 0.7))),
  /** A summoning arc: left, round and down, and back along the bottom to the right. */
  conjuration: glyph('conjuration-opening', smooth(p(0.8, -0.7), p(0.2, -0.7), p(-0.4, -0.55), p(-0.65, 0), p(-0.4, 0.55), p(0.2, 0.7), p(0.8, 0.7))),
  /** A scythe's blade: down and left, sweeping round to fall straight. */
  necromancy: glyph('necromancy-opening', smooth(p(0.7, -0.95), p(0.25, -0.5), p(-0.15, -0.05), p(-0.3, 0.35), p(-0.3, 0.95))),
  /** An eye: up and right from its corner, round in a loop, and out the way it began. */
  divination: glyph('divination-opening', smooth(p(-0.8, 0.45), p(-0.45, 0.05), p(0.05, -0.45), p(0.6, -0.15), p(0.45, 0.5), p(-0.1, 0.6), p(-0.4, 0.2), p(-0.15, -0.2), p(0.3, -0.75))),
  /** A wave of charm: down and right, then rolling up and down across. */
  enchantment: glyph('enchantment-opening', smooth(p(-0.95, -0.55), p(-0.65, -0.25), p(-0.3, 0.2), p(0.1, 0.3), p(0.45, 0), p(0.7, -0.2), p(0.95, -0.25))),
  /** A trick of the light: up and left, curling over the top and back down across itself. */
  illusion: glyph('illusion-opening', smooth(p(0.7, 0.85), p(0.2, 0.3), p(-0.4, -0.3), p(-0.45, -0.8), p(0.15, -0.85), p(0.4, -0.35), p(-0.05, 0.4), p(-0.7, 0.85))),
};

export const EVOCATION_OPENING = OPENINGS.evocation;
export const ABJURATION_OPENING = OPENINGS.abjuration;

/**
 * The flame, milestone 2's Fire Bolt rounded off: start at the bottom, sweep up the left side, round
 * the tip, come down the right side, swing round at the base, then flick a tongue of flame up the
 * middle. The tip and the base are tight curves now, not corners, so the only corners in a sigil
 * are where its pieces join.
 */
export const FLAME = glyph(
  'flame',
  smooth(
    p(0.05, 1),
    p(-0.18, 0.9),
    p(-0.42, 0.76),
    p(-0.6, 0.32),
    p(-0.44, -0.18),
    p(-0.2, -0.6),
    p(-0.11, -0.83),
    p(-0.035, -0.955),
    p(0.04, -0.955),
    p(0.12, -0.83),
    p(0.24, -0.55),
    p(0.52, -0.08),
    p(0.6, 0.38),
    p(0.42, 0.78),
    p(0.16, 0.97),
    p(-0.07, 0.92),
    p(-0.19, 0.72),
    p(-0.24, 0.36),
    p(-0.08, 0.02),
    p(0.04, -0.17),
    p(0.12, -0.3),
  ),
);

/**
 * A bolt of lightning: out to the right under the flame's base, then up its own side of the sigil
 * with one kick back and on up to the right, so it never crosses the flame or Fireball's loop.
 */
export const ZIGZAG = glyph('zigzag', smooth(p(-0.670, 0.860), p(-0.446, 0.962), p(-0.119, 0.991), p(0.208, 0.901), p(0.412, 0.656), p(0.473, 0.268), p(0.330, -0.099), p(0.350, -0.487), p(0.534, -0.793), p(0.673, -0.997)));

/**
 * The ball of Fireball: one loop round the top of the flame, from the tongue's tip and back to it.
 * It starts off to the right, so the corner from the tongue stays sharp.
 */
export const BURST = glyph(
  'burst',
  (() => {
    // A circle round the origin, starting below and a little left and turning anticlockwise on screen,
    // between short straight stretches along its tangent.
    const r = 0.8;
    const a0 = (100 * Math.PI) / 180;
    const ring: Pt[] = [];
    for (let i = 0; i <= 72; i++) {
      const a = a0 - (i / 72) * Math.PI * 2;
      ring.push(p(r * Math.cos(a), r * Math.sin(a)));
    }
    const dir = p(Math.sin(a0), -Math.cos(a0)); // the tangent when the angle decreases
    const lead = 0.18;
    const start = p(ring[0]!.x - dir.x * lead, ring[0]!.y - dir.y * lead);
    const end = p(ring[0]!.x + dir.x * lead, ring[0]!.y + dir.y * lead);
    return [...lines(start, ring[0]!).slice(0, -1), ...ring, ...lines(ring[ring.length - 1]!, end).slice(1)];
  })(),
);

/** The meteor's shape: the angle it falls at (degrees, 90 is straight down), how long its streak is and how big its ring, before it is fitted to its box. */
const METEOR_FALL = 80;
const METEOR_STREAK = 1.5;
/** How far the streak bends as it falls, in degrees (negative bends it towards the right). */
const METEOR_BEND = -62;
const METEOR_RING = 0.38;

/**
 * A meteor: a streak falling steeply and bending to the right, then a tight ring where it strikes,
 * turning three quarters of the way round, clockwise, so it leaves heading up and to the right. Chained one after
 * another, every join turns a right angle and the meteors fall in a column.
 */
export const METEOR = glyph(
  'meteor',
  (() => {
    // The streak starts steep and bends towards the right as it falls, so it leaves the stroke before
    // it with a sharp join and still drifts right of where the previous meteor struck.
    const streak: Pt[] = [p(0, 0)];
    const lead = 0.2;
    const a1 = (METEOR_FALL * Math.PI) / 180;
    const bend = (METEOR_BEND * Math.PI) / 180;
    streak.push(p(Math.cos(a1) * lead, Math.sin(a1) * lead));
    const steps = 24;
    let [x, y, a] = [streak[1]!.x, streak[1]!.y, a1];
    for (let i = 0; i < steps; i++) {
      a += bend / steps;
      x += (Math.cos(a) * (METEOR_STREAK - lead)) / steps;
      y += (Math.sin(a) * (METEOR_STREAK - lead)) / steps;
      streak.push(p(x, y));
    }
    const hit = streak[streak.length - 1]!;
    const dir = p(Math.cos(a), Math.sin(a));
    // The ring turns clockwise on screen (the heading's angle grows), bulging back to the left.
    const side = p(-dir.y, dir.x);
    const c = p(hit.x + side.x * METEOR_RING, hit.y + side.y * METEOR_RING);
    const a0 = Math.atan2(hit.y - c.y, hit.x - c.x);
    const ring: Pt[] = [];
    for (let i = 0; i <= 54; i++) {
      const t = a0 + (i / 54) * Math.PI * 1.5;
      ring.push(p(c.x + METEOR_RING * Math.cos(t), c.y + METEOR_RING * Math.sin(t)));
    }
    const last = ring[ring.length - 1]!;
    const exitAngle = a + Math.PI * 1.5;
    const tail = p(last.x + Math.cos(exitAngle) * 0.25, last.y + Math.sin(exitAngle) * 0.25);
    const raw = [...streak.slice(0, -1), ...ring, ...lines(last, tail).slice(1)];
    // Fit the stroke into its box from -1 to 1.
    const xs = raw.map((q) => q.x);
    const ys = raw.map((q) => q.y);
    const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const k = 2 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return raw.map((q) => p((q.x - cx) * k, (q.y - cy) * k));
  })(),
);

/** A rounded shield, from its point: up the right side, round the top, down the left and back to the point. */
export const SHIELD_OUTLINE = glyph(
  'shield-outline',
  smooth(p(0, 1), p(0.22, 0.6), p(0.7, -0.05), p(0.8, -0.7), p(0.35, -0.95), p(-0.35, -0.95), p(-0.8, -0.7), p(-0.7, -0.05), p(-0.22, 0.6), p(0, 1)),
);

/** A figure of eight: two linked rings, from where they cross, down and left into the lower ring first. */
export const LINKS = glyph(
  'links',
  (() => {
    const out: Pt[] = [];
    const n = 96;
    for (let i = 0; i <= n; i++) {
      const t = Math.PI / 2 - (i / n) * TAU;
      const d = 1 + Math.sin(t) ** 2;
      out.push(p((-1.1 * Math.sin(t) * Math.cos(t)) / d, (0.85 * Math.cos(t)) / d));
    }
    // Short straight stretches in and out along the crossing's direction.
    const dir = { x: out[1]!.x - out[0]!.x, y: out[1]!.y - out[0]!.y };
    const len = Math.hypot(dir.x, dir.y);
    const [ux, uy] = [dir.x / len, dir.y / len];
    const lead = 0.15;
    return [...lines(p(-ux * lead, -uy * lead), out[0]!).slice(0, -1), ...out, ...lines(out[n]!, p(ux * lead, uy * lead)).slice(1)];
  })(),
);

/** A slash up and left that curves over into a crook and curls back in on itself. */
export const CROOK = glyph(
  'crook',
  smooth(p(0.7, 1), p(0.1, 0.4), p(-0.4, -0.2), p(-0.5, -0.7), p(-0.05, -0.97), p(0.45, -0.75), p(0.5, -0.25), p(0.1, -0.1), p(-0.1, -0.4), p(0.1, -0.6), p(0.3, -0.6)),
);

export const GLYPHS: Glyph[] = [...Object.values(OPENINGS), FLAME, ZIGZAG, BURST, METEOR, SHIELD_OUTLINE, LINKS, CROOK];

// ---- Spells ----

/** Frame units per box unit for the flame, the reference size; openings are placed at scale 1. */
const FLAME_SCALE = 3;

/** A spell's chain, glyph by glyph, each kept upright. */
function chain(opening: Glyph, ...glyphs: [Glyph, number][]): Part[] {
  const parts: Part[] = [];
  let heading = opening.exit;
  for (const [g, scale] of glyphs) {
    const part = upright(heading, g, scale);
    parts.push(part);
    heading = g.exit;
  }
  return parts;
}

/** Fire Bolt's par time sets the pace: a practised hand covers the flame in 1.2 s. */
const RATE = (pathLength(FLAME.points) * FLAME_SCALE) / 1.2;
/** Extra time for each sharp corner inside a sigil. */
const CORNER_SECONDS = 0.05;

/** Builds a sigil from its school's opening and its chain: its points, pieces and par time. */
export function makeSigil(id: string, name: string, school: School, opening: Glyph, parts: Part[]): Sigil {
  const { points, pieces } = layout(opening, parts);
  const parSeconds = Math.round((pathLength(points) / RATE + CORNER_SECONDS * parts.length) * 10) / 10;
  return { id, name, school, parSeconds, opening, parts, points, pieces };
}

const flame = chain(EVOCATION_OPENING, [FLAME, FLAME_SCALE]);
const fireball = [...flame, upright(FLAME.exit, BURST, 1.7)];

/** Fire Bolt: the flick, then the flame. */
export const FIRE_BOLT = makeSigil('fire-bolt', 'Fire Bolt', 'evocation', EVOCATION_OPENING, flame);

/** Fireball: Fire Bolt's whole stroke, then from the tongue's tip one loop round the top of the flame. Contains Fire Bolt. */
export const FIREBALL = makeSigil('fireball', 'Fireball', 'evocation', EVOCATION_OPENING, fireball);

/** The bolt's size: it fits beside the flame, inside the frame the other spells need. */
const LIGHTNING_SCALE = 2.45;

/** How big each meteor is drawn. */
const METEOR_SCALE = 0.9;

/**
 * Meteor Swarm, a 9th-level test of the grammar at high tier: Fireball's whole stroke, then four
 * meteors falling in a column down the right, each a streak and the ring where it strikes.
 * It contains Fireball, as Fireball contains Fire Bolt.
 */
export const METEOR_SWARM = makeSigil('meteor-swarm', 'Meteor Swarm', 'evocation', EVOCATION_OPENING, [
  ...fireball,
  ...chain(BURST, [METEOR, METEOR_SCALE], [METEOR, METEOR_SCALE], [METEOR, METEOR_SCALE], [METEOR, METEOR_SCALE]),
]);

/** Lightning Bolt: the flick, then a bolt out to the right and up beside where the flame would be. */
export const LIGHTNING_BOLT = makeSigil('lightning-bolt', 'Lightning Bolt', 'evocation', EVOCATION_OPENING, chain(EVOCATION_OPENING, [ZIGZAG, LIGHTNING_SCALE]));

/** Shield: the ward's curve, then a rounded shield drawn up from its end. */
export const SHIELD = makeSigil('shield', 'Shield', 'abjuration', ABJURATION_OPENING, chain(ABJURATION_OPENING, [SHIELD_OUTLINE, 2.4]));

/** Warding Bond: the ward's curve, then two linked rings, down into the lower one first. */
export const WARDING_BOND = makeSigil('warding-bond', 'Warding Bond', 'abjuration', ABJURATION_OPENING, chain(ABJURATION_OPENING, [LINKS, 2.2]));

/** Dispel Magic: the ward's curve, then a slash back up and left that curls into a crook. */
export const DISPEL_MAGIC = makeSigil('dispel-magic', 'Dispel Magic', 'abjuration', ABJURATION_OPENING, chain(ABJURATION_OPENING, [CROOK, 2.6]));

/** Every sigil in the game so far. */
export const SIGILS: Sigil[] = [FIRE_BOLT, LIGHTNING_BOLT, FIREBALL, METEOR_SWARM, SHIELD, WARDING_BOND, DISPEL_MAGIC];

/** True when `big` starts with `small`'s whole chain, so lifting partway through `big` would cast `small`. */
export function startsWith(big: Sigil, small: Sigil): boolean {
  return big.opening === small.opening && small.parts.length <= big.parts.length && small.parts.every((q, i) => big.parts[i]!.glyph === q.glyph && big.parts[i]!.scale === q.scale && big.parts[i]!.turn === q.turn);
}

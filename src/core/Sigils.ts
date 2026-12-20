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

/** A Catmull-Rom curve through `ctrl`, as `per` points for each span (ends included once). */
function curve(ctrl: Pt[], per = 12): Pt[] {
  const out: Pt[] = [];
  const at = (i: number) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))]!;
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

/** Smooth spans joined at sharp corners, as one polyline. */
function spans(...list: Pt[][]): Pt[] {
  const out: Pt[] = [];
  for (const s of list) out.push(...(out.length ? curve(s).slice(1) : curve(s)));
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

/** A curve through `ctrl`, then a short straight tail to `end`, so a mark never ends partway through a curve. */
function curveThenTail(ctrl: Pt[], end: Pt): Pt[] {
  return [...curve(ctrl), ...lines(ctrl[ctrl.length - 1]!, end).slice(1)];
}

/**
 * Each school's opening mark: a short stroke drawn anywhere that names the school. Every mark starts
 * off in its own direction (45 degrees apart round the compass) and has its own shape, and starts
 * and ends on a straight stretch so the corner into the next glyph stays sharp. All eight are
 * designed now, though only two schools are open, so a later school can't make an early mark
 * ambiguous; a test checks they all differ within their first third.
 */
export const OPENINGS: Record<School, Glyph> = {
  /** A spark: straight up, then a sharp leap down and right. */
  evocation: glyph('evocation-opening', lines(p(-0.4, 0.9), p(-0.4, -0.9), p(0.55, 0.3))),
  /** A wall's corner: straight down, then right along the ground. */
  abjuration: glyph('abjuration-opening', lines(p(-0.6, -0.8), p(-0.6, 0.6), p(0.8, 0.6))),
  /** A turn: right, loop back up and round underneath, then away right again. */
  transmutation: glyph(
    'transmutation-opening',
    [
      ...lines(p(-0.9, 0.2), p(0.2, 0.2)).slice(0, -1),
      ...curveThenTail([p(0.2, 0.2), p(0.5, -0.2), p(0.2, -0.7), p(-0.3, -0.5), p(-0.4, 0.1), p(-0.1, 0.55)], p(0.85, 0.75)),
    ],
  ),
  /** A summoning arc: left, round and down, back along the bottom to the right. */
  conjuration: glyph('conjuration-opening', [
    ...lines(p(0.7, -0.7), p(0.1, -0.7)).slice(0, -1),
    ...curveThenTail([p(0.1, -0.7), p(-0.5, -0.45), p(-0.65, 0.1), p(-0.35, 0.55), p(0.1, 0.7)], p(0.8, 0.7)),
  ]),
  /** A scythe: down and left on a slant, then straight down. */
  necromancy: glyph('necromancy-opening', lines(p(0.6, -0.9), p(-0.3, 0), p(-0.3, 0.9))),
  /** An eye: a diamond from its left point, up and right first. */
  divination: glyph('divination-opening', lines(p(-0.65, 0.2), p(0, -0.55), p(0.65, 0.2), p(0, 0.95), p(-0.65, 0.2))),
  /** A wave of charm: down and right, up, down, up again. */
  enchantment: glyph('enchantment-opening', lines(p(-0.9, -0.25), p(-0.45, 0.25), p(0, -0.25), p(0.45, 0.25), p(0.9, -0.25))),
  /** A trick of the light: up and left on a slant, across the top, back down across the first slant. */
  illusion: glyph('illusion-opening', lines(p(0.7, 0.8), p(-0.7, -0.8), p(0.7, -0.8), p(-0.7, 0.8))),
};

export const EVOCATION_OPENING = OPENINGS.evocation;
export const ABJURATION_OPENING = OPENINGS.abjuration;

/**
 * The flame, exactly as milestone 2's Fire Bolt: start at the bottom, sweep up the left side to a
 * sharp tip, come down the right side back to the base, then flick a tongue of flame up the middle.
 */
export const FLAME = glyph(
  'flame',
  spans(
    [p(0.05, 1), p(-0.42, 0.78), p(-0.6, 0.32), p(-0.44, -0.18), p(-0.18, -0.58), p(0, -1)],
    [p(0, -1), p(0.24, -0.52), p(0.52, -0.08), p(0.6, 0.38), p(0.4, 0.8), p(0.05, 1)],
    [p(0.05, 1), p(-0.2, 0.72), p(-0.24, 0.36), p(-0.06, 0.02), p(0.12, -0.28)],
  ),
);

/** A zigzag bolt, up and to the right. */
export const ZIGZAG = glyph('zigzag', lines(p(-0.45, 1), p(0.5, 0.55), p(-0.4, -0.05), p(0.5, -1)));

/**
 * A starburst of eight spikes around a centre, starting and ending at an inner corner, so it can
 * wrap the top of a flame from the tongue's tip.
 */
export const BURST = glyph(
  'burst',
  (() => {
    // Start at an inner corner below and right of the centre, spike out to the right and go round anticlockwise on screen.
    const ring: Pt[] = [];
    const n = 8;
    for (let i = 0; i <= 2 * n; i++) {
      const a = Math.PI / 3 - (i * Math.PI) / n;
      const r = i % 2 ? 1 : 0.42;
      ring.push(p(r * Math.cos(a), r * Math.sin(a)));
    }
    return lines(...ring);
  })(),
);

/** A heater shield's outline, from its point: up the right side, across the top, down the left and back to the point. */
export const SHIELD_OUTLINE = glyph(
  'shield-outline',
  spans(
    [p(0, 1), p(0.34, 0.36), p(0.74, -0.35), p(0.8, -1)],
    [p(0.8, -1), p(-0.8, -1)],
    [p(-0.8, -1), p(-0.74, -0.35), p(-0.34, 0.36), p(0, 1)],
  ),
);

/** A figure of eight: two linked rings, starting where they cross. */
export const LINKS = glyph(
  'links',
  (() => {
    // A lemniscate stood on end, from the crossing down and left into the lower ring first.
    const out: Pt[] = [];
    const n = 96;
    for (let i = 0; i <= n; i++) {
      const t = Math.PI / 2 - (i / n) * TAU;
      const d = 1 + Math.sin(t) ** 2;
      out.push(p((-1.1 * Math.sin(t) * Math.cos(t)) / d, Math.cos(t) / d));
    }
    return out;
  })(),
);

/** A straight slash up and left, then a crook that curls back in on itself. */
export const CROOK = glyph(
  'crook',
  spans([p(0.7, 1), p(-0.4, -0.1)], [p(-0.4, -0.1), p(-0.55, -0.55), p(-0.2, -0.95), p(0.3, -0.85), p(0.45, -0.4), p(0.15, -0.2), p(0.0, -0.45)]),
);

export const GLYPHS: Glyph[] = [...Object.values(OPENINGS), FLAME, ZIGZAG, BURST, SHIELD_OUTLINE, LINKS, CROOK];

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

function sigil(id: string, name: string, school: School, opening: Glyph, parts: Part[]): Sigil {
  const { points, pieces } = layout(opening, parts);
  const parSeconds = Math.round((pathLength(points) / RATE + CORNER_SECONDS * parts.length) * 10) / 10;
  return { id, name, school, parSeconds, opening, parts, points, pieces };
}

const flame = chain(EVOCATION_OPENING, [FLAME, FLAME_SCALE]);

/** Fire Bolt: the handle, then the flame. */
export const FIRE_BOLT = sigil('fire-bolt', 'Fire Bolt', 'evocation', EVOCATION_OPENING, flame);

/** Fireball: Fire Bolt's whole stroke, then from the tongue's tip a burst around the top of the flame. Contains Fire Bolt. */
export const FIREBALL = sigil('fireball', 'Fireball', 'evocation', EVOCATION_OPENING, [...flame, upright(FLAME.exit, BURST, 1.95)]);

/** Lightning Bolt: the handle, then a zigzag up and to the right. */
export const LIGHTNING_BOLT = sigil('lightning-bolt', 'Lightning Bolt', 'evocation', EVOCATION_OPENING, chain(EVOCATION_OPENING, [ZIGZAG, 3]));

/** Shield: the ground line, then a shield drawn up from its end. */
export const SHIELD = sigil('shield', 'Shield', 'abjuration', ABJURATION_OPENING, chain(ABJURATION_OPENING, [SHIELD_OUTLINE, 2.4]));

/** Warding Bond: the ground line, then two linked rings, down into the lower one first. */
export const WARDING_BOND = sigil('warding-bond', 'Warding Bond', 'abjuration', ABJURATION_OPENING, chain(ABJURATION_OPENING, [LINKS, 2.2]));

/** Dispel Magic: the ground line, then a slash back up and left that curls into a crook. */
export const DISPEL_MAGIC = sigil('dispel-magic', 'Dispel Magic', 'abjuration', ABJURATION_OPENING, chain(ABJURATION_OPENING, [CROOK, 2.6]));

/** Every sigil in the game so far. */
export const SIGILS: Sigil[] = [FIRE_BOLT, LIGHTNING_BOLT, FIREBALL, SHIELD, WARDING_BOND, DISPEL_MAGIC];

/** True when `big` starts with `small`'s whole chain, so lifting partway through `big` would cast `small`. */
export function startsWith(big: Sigil, small: Sigil): boolean {
  return big.opening === small.opening && small.parts.length <= big.parts.length && small.parts.every((q, i) => big.parts[i]!.glyph === q.glyph && big.parts[i]!.scale === q.scale && big.parts[i]!.turn === q.turn);
}

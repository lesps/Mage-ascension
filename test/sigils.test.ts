import { describe, it, expect } from 'vitest';
import {
  ABJURATION_OPENING,
  angleBetween,
  EVOCATION_OPENING,
  FIRE_BOLT,
  FIREBALL,
  FLAME,
  LIGHTNING_BOLT,
  METEOR_SWARM,
  GLYPHS,
  layout,
  OPENINGS,
  SCHOOLS,
  SIGILS,
  START,
  startsWith,
} from '../src/core/Sigils';
import { pathLength, resample } from '../src/core/Trace';
import { selectionTree, TreeNode } from '../src/core/Select';
import { SPELLS } from '../src/core/Spells';
import { FRAME } from '../src/render/Practice';

const DEG = 180 / Math.PI;

describe('glyphs', () => {
  it('are one stroke each, inside their own box from -1 to 1', () => {
    for (const g of GLYPHS) {
      for (const p of g.points) expect(Math.abs(p.x) <= 1.0001 && Math.abs(p.y) <= 1.0001, g.id).toBe(true);
      expect(pathLength(g.points), g.id).toBeGreaterThan(1);
    }
  });

  it('keeps milestone 2’s flame, with its tip and base rounded', () => {
    // Milestone 2's control points: the rounded flame still passes close to every one,
    // and within a little more of the tip and the base, which are now tight curves.
    const ctrl = [
      [0.05, 1], [-0.42, 0.78], [-0.6, 0.32], [-0.44, -0.18], [-0.18, -0.58], [0, -1],
      [0.24, -0.52], [0.52, -0.08], [0.6, 0.38], [0.4, 0.8], [-0.2, 0.72], [-0.24, 0.36], [-0.06, 0.02], [0.12, -0.28],
    ];
    for (const [x, y] of ctrl) {
      const d = Math.min(...FLAME.points.map((q) => Math.hypot(q.x - x!, q.y - y!)));
      expect(d, `${x},${y}`).toBeLessThan(0.06);
    }
    expect(FLAME.points[0]).toEqual({ x: 0.05, y: 1 });
  });

  it('are smooth curves inside, with no sharp corner but at their ends', () => {
    for (const g of GLYPHS) {
      const pts = resample(g.points, 400);
      const step = pathLength(g.points) / 399;
      // Turning over about 0.05 units either side: a corner turns all at once, so 60 degrees or more
      // over so short a way is a corner, while a tight curve (like the flame's tip) turns less.
      const w = Math.max(1, Math.round(0.05 / step));
      let worst = 0;
      for (let i = w; i < pts.length - w; i++) {
        const a = Math.atan2(pts[i]!.y - pts[i - w]!.y, pts[i]!.x - pts[i - w]!.x);
        const b = Math.atan2(pts[i + w]!.y - pts[i]!.y, pts[i + w]!.x - pts[i]!.x);
        worst = Math.max(worst, Math.abs(angleBetween(a, b)) * DEG);
      }
      expect(worst, g.id).toBeLessThan(60);
    }
  });

  it('records the direction each glyph starts and ends in', () => {
    expect(EVOCATION_OPENING.entry * DEG).toBeCloseTo(-90);
    expect(ABJURATION_OPENING.entry * DEG).toBeCloseTo(90);
    expect(ABJURATION_OPENING.exit * DEG).toBeCloseTo(0);
    for (const g of GLYPHS) expect(Number.isFinite(g.entry) && Number.isFinite(g.exit)).toBe(true);
  });
});

describe('sigils', () => {
  it('are their school’s opening plus a chain of glyphs, all starting at the same point', () => {
    for (const s of SIGILS) {
      expect(s.opening).toBe(s.school === 'evocation' ? EVOCATION_OPENING : ABJURATION_OPENING);
      expect(s.parts.length).toBeGreaterThan(0);
      expect(s.points[0]).toEqual(START);
      expect(s.pieces).toHaveLength(s.parts.length + 1);
    }
  });

  it('turn sharply, by 60 degrees or more, at every join', () => {
    for (const s of SIGILS) for (const part of s.parts) expect(Math.abs(part.turn), `${s.id} ${part.glyph.id}`).toBeGreaterThanOrEqual(60);
  });

  it('lay each glyph out upright, as authored, and keep where each piece sits', () => {
    for (const s of SIGILS) {
      const { points } = layout(s.opening, s.parts);
      expect(points).toEqual(s.points);
      for (const [i, piece] of s.pieces.entries()) {
        const scale = i === 0 ? 1 : s.parts[i - 1]!.scale;
        const g = piece.glyph.points;
        const placed = s.points.slice(piece.from, piece.to + 1);
        expect(placed).toHaveLength(g.length);
        // Upright: every step of the placed glyph is the authored step, scaled.
        for (let j = 1; j < g.length; j += 7) {
          expect(placed[j]!.x - placed[0]!.x).toBeCloseTo((g[j]!.x - g[0]!.x) * scale, 9);
          expect(placed[j]!.y - placed[0]!.y).toBeCloseTo((g[j]!.y - g[0]!.y) * scale, 9);
        }
      }
    }
  });

  it('nest Fire Bolt inside Fireball, and Fireball inside Meteor Swarm, as prefixes, and nothing else', () => {
    expect(startsWith(FIREBALL, FIRE_BOLT)).toBe(true);
    expect(FIREBALL.points.slice(0, FIRE_BOLT.points.length)).toEqual(FIRE_BOLT.points);
    expect(METEOR_SWARM.points.slice(0, FIREBALL.points.length)).toEqual(FIREBALL.points);
    const nests = (a: typeof FIRE_BOLT, b: typeof FIRE_BOLT) => (a === FIREBALL && b === FIRE_BOLT) || (a === METEOR_SWARM && (b === FIREBALL || b === FIRE_BOLT));
    for (const a of SIGILS) for (const b of SIGILS) if (a !== b && !nests(a, b)) expect(startsWith(a, b)).toBe(false);
  });

  it('keep a whole spell no wider than twice its height', () => {
    for (const s of SIGILS) {
      const xs = s.points.map((p) => p.x);
      const ys = s.points.map((p) => p.y);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(2 * (Math.max(...ys) - Math.min(...ys)));
    }
  });

  it('give longer sigils longer par times, starting from Fire Bolt’s flame pace', () => {
    expect(FIRE_BOLT.parSeconds).toBeGreaterThanOrEqual(1.2);
    expect(FIRE_BOLT.parSeconds).toBeLessThan(1.6);
    expect(FIREBALL.parSeconds).toBeGreaterThan(FIRE_BOLT.parSeconds);
    const rate = (s: (typeof SIGILS)[number]) => pathLength(s.points) / s.parSeconds;
    for (const s of SIGILS) expect(rate(s) / rate(FIRE_BOLT)).toBeGreaterThan(0.7);
  });

  it('have unique ids and names', () => {
    expect(new Set(SIGILS.map((s) => s.id)).size).toBe(SIGILS.length);
    expect(new Set(SIGILS.map((s) => s.name)).size).toBe(SIGILS.length);
  });
});

/** How far apart two strokes that start together get over their first `len` frame units, as a fraction of `len`. */
function spread(a: { x: number; y: number }[], b: { x: number; y: number }[], len: number): number {
  const cut = (pts: typeof a) => {
    const out = [pts[0]!];
    let d = 0;
    for (let i = 1; i < pts.length && d < len; i++) {
      d += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
      out.push(pts[i]!);
    }
    return resample(out, 24);
  };
  const [ra, rb] = [cut(a), cut(b)];
  return ra.reduce((s, p, i) => s + Math.hypot(p.x - rb[i]!.x, p.y - rb[i]!.y), 0) / ra.length / len;
}

describe('school openings', () => {
  const marks = SCHOOLS.map((s) => OPENINGS[s]);

  it('gives every one of the eight schools its own mark', () => {
    expect(new Set(marks).size).toBe(8);
    expect(new Set(marks.map((g) => g.id)).size).toBe(8);
  });

  it('makes all eight marks differ within their first third, so a later school can’t blur an early one', () => {
    const at0 = (g: (typeof marks)[number]) => g.points.map((q) => ({ x: q.x - g.points[0]!.x, y: q.y - g.points[0]!.y }));
    for (const [i, a] of marks.entries())
      for (const b of marks.slice(i + 1)) {
        const len = Math.min(pathLength(a.points), pathLength(b.points)) / 3;
        expect(spread(at0(a), at0(b), len), `${a.id} vs ${b.id}`).toBeGreaterThan(0.3);
      }
  });

  it('starts and ends every mark on a straight stretch, so the corner into the next glyph stays sharp', () => {
    const straight = (pts: { x: number; y: number }[]) => {
      // The stretch over the first 0.25 units: no point strays from the chord.
      const out = [pts[0]!];
      let d = 0;
      for (let i = 1; i < pts.length && d < 0.25; i++) {
        d += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
        out.push(pts[i]!);
      }
      const [a, b] = [out[0]!, out[out.length - 1]!];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      return Math.max(...out.map((p) => Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / len));
    };
    for (const g of marks) {
      expect(straight(g.points), `${g.id} start`).toBeLessThan(0.01);
      expect(straight([...g.points].reverse()), `${g.id} end`).toBeLessThan(0.01);
    }
  });

  it('start off in eight different directions, at least 40 degrees apart', () => {
    for (const [i, a] of marks.entries())
      for (const b of marks.slice(i + 1)) expect(Math.abs(angleBetween(a.entry, b.entry)) * DEG, `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(40);
  });
});

describe('the selection tree', () => {
  const tree = selectionTree(SIGILS);

  it('branches by school opening at the root, then by glyph at every glyph boundary', () => {
    expect(tree.branches.map((b) => b.glyph.id).sort()).toEqual(['abjuration-opening', 'evocation-opening']);
    const evo = tree.branches.find((b) => b.glyph === EVOCATION_OPENING)!.node;
    expect(evo.branches.map((b) => b.glyph.id).sort()).toEqual(['flame', 'zigzag']);
    const flame = evo.branches.find((b) => b.glyph === FLAME)!.node;
    expect(flame.ends?.id).toBe('fire-bolt');
    expect(flame.branches.map((b) => b.glyph.id)).toEqual(['burst']);
    const abj = tree.branches.find((b) => b.glyph === ABJURATION_OPENING)!.node;
    expect(abj.branches).toHaveLength(3);
  });

  it('reaches every sigil exactly once', () => {
    const ends: string[] = [];
    const walk = (n: TreeNode) => {
      if (n.ends) ends.push(n.ends.id);
      n.branches.forEach((b) => walk(b.node));
    };
    walk(tree);
    expect(ends.sort()).toEqual(SIGILS.map((s) => s.id).sort());
  });

  it('makes branches out of the same node differ within their first third', () => {
    const walk = (n: TreeNode) => {
      for (const [i, a] of n.branches.entries())
        for (const b of n.branches.slice(i + 1)) {
          const len = Math.min(pathLength(a.points), pathLength(b.points)) / 3;
          expect(spread(a.points, b.points, len), `${a.glyph.id} vs ${b.glyph.id}`).toBeGreaterThan(0.3);
        }
      n.branches.forEach((b) => walk(b.node));
    };
    walk(tree);
  });

  it('gives every branch its own space: branches out of one join don’t cross in their first half', () => {
    const half = (pts: { x: number; y: number }[]) => {
      const r = resample(pts, 101).slice(0, 51);
      // Leave out a little round the join itself, where every branch starts from the same point.
      return r.filter((q) => Math.hypot(q.x - r[0]!.x, q.y - r[0]!.y) > 0.25);
    };
    const walk = (n: TreeNode) => {
      for (const [i, a] of n.branches.entries())
        for (const b of n.branches.slice(i + 1)) expect(crosses(half(a.points), half(b.points)), `${a.glyph.id} vs ${b.glyph.id}`).toBe(false);
      n.branches.forEach((b) => walk(b.node));
    };
    // Joins only: the school marks all start from one point and are told apart by their shape.
    for (const b of tree.branches) walk(b.node);
  });

  it('keeps Lightning Bolt’s bolt clear of the flame and Fireball’s loop', () => {
    const bolt = LIGHTNING_BOLT.points.slice(LIGHTNING_BOLT.pieces[1]!.from);
    const fire = FIREBALL.points.slice(FIREBALL.pieces[1]!.from);
    const away = (pts: { x: number; y: number }[]) => pts.filter((q) => Math.hypot(q.x - pts[0]!.x, q.y - pts[0]!.y) > 0.25);
    expect(crosses(away(bolt), away(fire))).toBe(false);
  });

  it('keeps to four branches or fewer out of any join', () => {
    const walk = (n: TreeNode) => {
      expect(n.branches.length + (n.ends && n.branches.length ? 1 : 0)).toBeLessThanOrEqual(4);
      n.branches.forEach((b) => walk(b.node));
    };
    for (const b of tree.branches) walk(b.node);
  });

  it('makes the first glyph after a school’s mark name the element, so the first choice means something', () => {
    const byGlyph = new Map<string, Set<string>>();
    for (const sp of SPELLS) {
      if (!('element' in sp.effect)) continue;
      const g = sp.sigil.parts[0]!.glyph.id;
      byGlyph.set(g, (byGlyph.get(g) ?? new Set()).add(sp.effect.element));
    }
    for (const [g, els] of byGlyph) expect(els.size, g).toBe(1);
    const firstFor = new Map<string, string>();
    for (const [g, els] of byGlyph) for (const e of els) {
      expect(firstFor.get(e) ?? g, e).toBe(g);
      firstFor.set(e, g);
    }
  });

  it('builds Meteor Swarm as Fireball, then four meteors that stay inside the frame the other spells set', () => {
    expect(startsWith(METEOR_SWARM, FIREBALL)).toBe(true);
    expect(startsWith(METEOR_SWARM, FIRE_BOLT)).toBe(true);
    expect(METEOR_SWARM.pieces).toHaveLength(7);
    expect(METEOR_SWARM.parts.slice(2).every((q) => q.glyph.id === 'meteor')).toBe(true);
    const others = SIGILS.filter((s) => s !== METEOR_SWARM).flatMap((s) => s.points);
    const [minX, maxX] = [Math.min(...others.map((q) => q.x)), Math.max(...others.map((q) => q.x))];
    const [minY, maxY] = [Math.min(...others.map((q) => q.y)), Math.max(...others.map((q) => q.y))];
    for (const q of METEOR_SWARM.points) {
      expect(q.x).toBeGreaterThanOrEqual(minX - 1e-9);
      expect(q.x).toBeLessThanOrEqual(maxX + 1e-9);
      expect(q.y).toBeGreaterThanOrEqual(minY - 1e-9);
      expect(q.y).toBeLessThanOrEqual(maxY + 1e-9);
    }
    // A 9th-level full form takes several seconds, as the advice doc's tier table expects.
    expect(METEOR_SWARM.parSeconds).toBeGreaterThan(3);
    expect(METEOR_SWARM.parSeconds).toBeLessThan(6.5);
  });

  it('keeps Lightning Bolt inside the frame the other spells already need, so the guide doesn’t shrink', () => {
    const others = SIGILS.filter((s) => s.id !== 'lightning-bolt' && s.id !== 'meteor-swarm').flatMap((s) => s.points);
    const lb = SIGILS.find((s) => s.id === 'lightning-bolt')!.points;
    const maxX = Math.max(...others.map((q) => q.x), 4.4);
    for (const q of lb) expect(q.x).toBeLessThanOrEqual(maxX + 1e-9);
    expect(FRAME.maxX - FRAME.minX).toBeLessThanOrEqual(4.4 + 1.64 + 1e-6);
  });

  it('turns every branch away from the stroke it follows by 60 degrees or more', () => {
    const walk = (n: TreeNode, heading: number | null) => {
      for (const b of n.branches) {
        if (heading !== null) expect(Math.abs(angleBetween(heading, b.entry)) * DEG).toBeGreaterThanOrEqual(60);
        walk(b.node, b.exit);
      }
    };
    walk(tree, null);
  });
});

/** Whether two polylines cross anywhere. */
function crosses(a: { x: number; y: number }[], b: { x: number; y: number }[]): boolean {
  const side = (p: { x: number; y: number }, q: { x: number; y: number }, r: { x: number; y: number }) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  for (let i = 1; i < a.length; i++)
    for (let j = 1; j < b.length; j++) {
      const [p1, p2, q1, q2] = [a[i - 1]!, a[i]!, b[j - 1]!, b[j]!];
      if (Math.max(p1.x, p2.x) < Math.min(q1.x, q2.x) || Math.max(q1.x, q2.x) < Math.min(p1.x, p2.x)) continue;
      if (Math.max(p1.y, p2.y) < Math.min(q1.y, q2.y) || Math.max(q1.y, q2.y) < Math.min(p1.y, p2.y)) continue;
      const d1 = side(p1, p2, q1), d2 = side(p1, p2, q2), d3 = side(q1, q2, p1), d4 = side(q1, q2, p2);
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
  return false;
}

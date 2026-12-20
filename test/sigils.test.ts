import { describe, it, expect } from 'vitest';
import {
  ABJURATION_OPENING,
  angleBetween,
  EVOCATION_OPENING,
  FIRE_BOLT,
  FIREBALL,
  FLAME,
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

const DEG = 180 / Math.PI;

describe('glyphs', () => {
  it('are one stroke each, inside their own box from -1 to 1', () => {
    for (const g of GLYPHS) {
      for (const p of g.points) expect(Math.abs(p.x) <= 1.0001 && Math.abs(p.y) <= 1.0001, g.id).toBe(true);
      expect(pathLength(g.points), g.id).toBeGreaterThan(1);
    }
  });

  it('keeps milestone 2’s flame exactly as the flame glyph', () => {
    const pts = FLAME.points;
    expect(pts).toHaveLength(169);
    expect(pts.reduce((s, q) => s + q.x, 0)).toBeCloseTo(-3.0982986111111046, 9);
    expect(pts.reduce((s, q) => s + q.y, 0)).toBeCloseTo(29.168263888888887, 9);
    expect(pts[0]).toEqual({ x: 0.05, y: 1 });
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

  it('nest Fire Bolt inside Fireball as a prefix, and nothing else', () => {
    expect(startsWith(FIREBALL, FIRE_BOLT)).toBe(true);
    expect(FIREBALL.points.slice(0, FIRE_BOLT.points.length)).toEqual(FIRE_BOLT.points);
    for (const a of SIGILS) for (const b of SIGILS) if (a !== b && !(a === FIREBALL && b === FIRE_BOLT)) expect(startsWith(a, b)).toBe(false);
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

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { roll, Yard } from '../src/core/Yard';
import { SPELLS, Spell } from '../src/core/Spells';
import { Shape } from '../src/core/Shape';
import { seeded } from './seeded';
import { RUNS } from './props';

const spell = (id: string): Spell => SPELLS.find((s) => s.id === id)!;

function yard(): Yard {
  const y = new Yard();
  y.place(0, 100, 360, 500);
  return y;
}

/** A line from below a dummy straight up through it. */
const through = (y: Yard, id: number): Shape => {
  const d = y.dummies[id]!;
  return { kind: 'line', from: { x: d.x, y: d.y + 120 }, to: { x: d.x, y: d.y + 40 } };
};
const around = (y: Yard, ids: number[], radius: number): Shape => {
  const ds = ids.map((i) => y.dummies[i]!);
  return { kind: 'circle', center: { x: ds.reduce((s, d) => s + d.x, 0) / ds.length, y: ds.reduce((s, d) => s + d.y, 0) / ds.length }, radius };
};
const settle = (y: Yard) => {
  for (let i = 0; i < 60; i++) y.step(1 / 60);
};

describe('dice', () => {
  it('roll between n and n × sides', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), fc.integer({ min: 2, max: 12 }), fc.integer(), (n, sides, seed) => {
        const r = roll([n, sides], seeded(seed));
        expect(r).toBeGreaterThanOrEqual(n);
        expect(r).toBeLessThanOrEqual(n * sides);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('the practice yard', () => {
  it('stands five dummies on the field and keeps them there when the screen changes size', () => {
    const y = yard();
    expect(y.dummies).toHaveLength(5);
    for (const d of y.dummies) {
      expect(d.x).toBeGreaterThan(0);
      expect(d.x).toBeLessThan(360);
      expect(d.y).toBeGreaterThan(100);
      expect(d.y).toBeLessThan(600);
    }
    y.dummies[0]!.total = 9;
    y.place(0, 50, 800, 300);
    expect(y.dummies).toHaveLength(5);
    expect(y.dummies[0]!.total).toBe(9);
  });

  it('stands your mage at the bottom of the field, below every dummy and clear of them', () => {
    const y = yard();
    expect(y.mage.x).toBeCloseTo(180);
    expect(y.mage.y).toBeLessThan(600);
    for (const d of y.dummies) expect(y.mage.y - d.y).toBeGreaterThan(80);
    y.place(0, 50, 800, 300);
    expect(y.mage.x).toBeCloseTo(400);
  });

  it('previews what an aimed spell would hit: Fire Bolt the first dummy on the line, Lightning Bolt all of them', () => {
    const y = yard();
    const d = y.dummies[1]!;
    const line: Shape = { kind: 'line', from: y.mage, to: { x: d.x, y: d.y + 30 } };
    expect(y.preview(spell('fire-bolt'), line).hits).toEqual([1]);
    expect(y.preview(spell('fire-bolt'), line).to).toEqual({ x: d.x, y: d.y });
    // Through the close pair from below the left one: a beam catches both.
    const [a, b] = [y.dummies[3]!, y.dummies[4]!];
    const across: Shape = { kind: 'line', from: { x: a.x - 100, y: a.y }, to: { x: b.x, y: b.y } };
    expect(y.preview(spell('lightning-bolt'), across).hits).toEqual([3, 4]);
    expect(y.preview(spell('fire-bolt'), across).hits).toEqual([3]);
    const empty: Shape = { kind: 'line', from: y.mage, to: { x: 5, y: y.mage.y - 10 } };
    const miss = y.preview(spell('fire-bolt'), empty);
    expect(miss.hits).toEqual([]);
    expect(miss.to.x).toBeCloseTo(0);
  });

  it('streaks Fireball from your mage when it’s cast from there, and bursts when it arrives', () => {
    const y = yard();
    const r = y.cast(spell('fireball'), around(y, [3, 4], 70), 1, seeded(1), { from: y.mage });
    expect(r.visual).toMatchObject({ kind: 'blast', from: y.mage });
    expect(y.dummies[3]!.total).toBe(0);
    settle(y);
    expect(y.dummies[3]!.total).toBeGreaterThan(0);
    expect(y.dummies[4]!.total).toBe(y.dummies[3]!.total);
  });

  it('flies Fire Bolt along the line into the first dummy only, after a moment in the air', () => {
    const y = yard();
    const r = y.cast(spell('fire-bolt'), through(y, 3), 1, seeded(1));
    expect(r.landed).toBe(true);
    expect(r.visual?.kind).toBe('bolt');
    expect(y.dummies[3]!.total).toBe(0);
    settle(y);
    expect(y.dummies[3]!.total).toBeGreaterThan(0);
    expect(y.dummies[3]!.total).toBeLessThanOrEqual(10);
    expect(y.dummies.filter((d) => d.total > 0)).toHaveLength(1);
    expect(r.text).toMatch(/^Fire Bolt hits for \d+$/);
  });

  it('misses with a line that passes no dummy', () => {
    const y = yard();
    const r = y.cast(spell('fire-bolt'), { kind: 'line', from: { x: 5, y: 590 }, to: { x: 6, y: 595 } }, 1, seeded(1));
    settle(y);
    expect(r.text).toBe('Fire Bolt missed');
    expect(y.dummies.every((d) => d.total === 0)).toBe(true);
  });

  it('runs Lightning Bolt through every dummy along the line', () => {
    const y = yard();
    const [a, b] = [y.dummies[0]!, y.dummies[4]!];
    const r = y.cast(spell('lightning-bolt'), { kind: 'line', from: { x: b.x + (b.x - a.x) * 0.3, y: b.y + (b.y - a.y) * 0.3 }, to: b }, 1, seeded(2));
    expect(a.total).toBeGreaterThan(0);
    expect(b.total).toBe(a.total);
    expect(r.text).toMatch(/hits 2 dummies for \d+/);
  });

  it('bursts Fireball over everything inside the circle, up to its largest size', () => {
    const y = yard();
    y.cast(spell('fireball'), around(y, [3, 4], 60), 1, seeded(3));
    expect(y.dummies[3]!.total).toBeGreaterThan(0);
    expect(y.dummies[4]!.total).toBe(y.dummies[3]!.total);
    expect(y.dummies[1]!.total).toBe(0);
    const big = yard();
    const r = big.cast(spell('fireball'), { kind: 'circle', center: { x: 180, y: 300 }, radius: 1000 }, 1, seeded(3));
    expect(r.visual).toMatchObject({ radius: 90 });
  });

  it('hits harder the better the trace', () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const [weak, strong] = [yard(), yard()];
        weak.cast(spell('fireball'), around(weak, [3], 30), 0.8, seeded(seed));
        strong.cast(spell('fireball'), around(strong, [3], 30), 2, seeded(seed));
        expect(strong.dummies[3]!.total).toBeGreaterThan(weak.dummies[3]!.total);
      }),
      { numRuns: RUNS },
    );
  });

  it('lets a Shield ward soak damage until it breaks', () => {
    const y = yard();
    y.cast(spell('shield'), around(y, [3], 30), 1, seeded(1));
    expect(y.dummies[3]!.ward).toBe(12);
    y.cast(spell('fire-bolt'), through(y, 3), 1, seeded(1));
    settle(y);
    expect(y.dummies[3]!.total).toBe(0);
    expect(y.events.some((e) => e.kind === 'absorbed')).toBe(true);
    y.cast(spell('fireball'), around(y, [3], 30), 1, seeded(9));
    expect(y.dummies[3]!.ward).toBe(0);
    expect(y.dummies[3]!.total).toBeGreaterThan(0);
    expect(y.events.some((e) => e.kind === 'ward-broken')).toBe(true);
  });

  it('bonds two dummies so they share damage, and only between two dummies', () => {
    const y = yard();
    const [a, b] = [y.dummies[0]!, y.dummies[2]!];
    expect(y.cast(spell('warding-bond'), { kind: 'line', from: { x: a.x, y: a.y }, to: { x: 180, y: 590 } }, 1, seeded(1)).landed).toBe(false);
    expect(y.cast(spell('warding-bond'), { kind: 'line', from: { x: a.x + 5, y: a.y }, to: { x: b.x, y: b.y - 5 } }, 1, seeded(1)).landed).toBe(true);
    expect(a.bond).toBe(2);
    expect(b.bond).toBe(0);
    y.hurt(0, 9, 'fire');
    expect(a.total).toBe(5);
    expect(b.total).toBe(4);
  });

  it('ends wards and bonds inside a Dispel Magic circle, and leaves the rest', () => {
    const y = yard();
    y.cast(spell('shield'), around(y, [3], 30), 1, seeded(1));
    y.cast(spell('shield'), around(y, [0], 30), 1, seeded(1));
    const [c, d] = [y.dummies[3]!, y.dummies[4]!];
    y.cast(spell('warding-bond'), { kind: 'line', from: { x: c.x, y: c.y }, to: { x: d.x, y: d.y } }, 1, seeded(1));
    const r = y.cast(spell('dispel-magic'), around(y, [3], 30), 1, seeded(1));
    expect(c.ward).toBe(0);
    expect(c.bond).toBeNull();
    expect(d.bond).toBeNull();
    expect(y.dummies[0]!.ward).toBeGreaterThan(0);
    expect(r.text).toBe('Dispel Magic ends 2 effects');
  });

  it('lets wards and bonds wear off', () => {
    const y = yard();
    y.cast(spell('shield'), around(y, [3], 30), 1, seeded(1));
    for (let i = 0; i < 31; i++) y.step(1);
    expect(y.dummies[3]!.ward).toBe(0);
  });

  it('repeats exactly with the same random source', () => {
    const [a, b] = [yard(), yard()];
    a.cast(spell('lightning-bolt'), through(a, 1), 1.1, seeded(42));
    b.cast(spell('lightning-bolt'), through(b, 1), 1.1, seeded(42));
    expect(a.dummies.map((d) => d.total)).toEqual(b.dummies.map((d) => d.total));
  });
});

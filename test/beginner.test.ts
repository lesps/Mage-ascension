import { describe, it, expect } from 'vitest';
import { coach } from '../src/core/Coach';
import { rulesFor, Stage } from '../src/core/Mastery';
import { FIRE_BOLT, FIREBALL, LIGHTNING_BOLT, METEOR_SWARM, Sigil, WARDING_BOND } from '../src/core/Sigils';
import { CastRules, landed, scoreTrace, STRICT } from '../src/core/Trace';
import { TUNING } from '../src/core/Tuning';
import { handTrace } from './beginnerKit';
import { seeded } from './seeded';

const TRIES = 40;

/** Out of 40 simulated tries: how many cast at all, how many cast clean on their own merits, and how many count toward mastery. */
function run(s: Sigil, offMm: number, parTimes: number, rules: CastRules) {
  const rng = seeded(7);
  let cast = 0;
  let clean = 0;
  let counted = 0;
  for (let i = 0; i < TRIES; i++) {
    const stroke = handTrace(s, offMm, parTimes, rng);
    const score = scoreTrace(stroke, s, TUNING, rules)!;
    if (score.outcome === 'clean' || score.outcome === 'overchannel') cast++;
    if (landed(score)) clean++;
    if (coach(s, stroke, score, TUNING, rules.lane).pieces.every((p) => p.precision >= TUNING.mastery.cleanPiece)) counted++;
  }
  return { cast: cast / TRIES, clean: clean / TRIES, counted: counted / TRIES };
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const SPELLS = [FIRE_BOLT, LIGHTNING_BOLT, FIREBALL, METEOR_SWARM, WARDING_BOND];
const HANDS = [
  ['practised hand (1.5 mm off, at par)', 1.5, 1],
  ['careful beginner (3.5 mm off, twice par)', 3.5, 2],
  ['slow beginner (3.5 mm off, three times par)', 3.5, 3],
] as const;

describe('a beginner’s hand, simulated', () => {
  it('prints clean casts by stage, before and after the training plan', () => {
    const rows: string[] = [];
    for (const [name, off, par] of HANDS) {
      rows.push(name);
      for (const [label, rules] of [['0.3.6 rules', STRICT], ...(['learning', 'practised', 'memorised'] as Stage[]).map((st) => [st, rulesFor(st)] as const)] as const)
        rows.push(`  ${label.padEnd(11)} ${SPELLS.map((s) => { const r = run(s, off, par, rules); return `${s.name} ${pct(r.clean)}/${pct(r.cast)}/${pct(r.counted)}`; }).join(' | ')}`);
    }
    console.log(`clean on its own merits / casts at all / counts toward mastery\n${rows.join('\n')}`);
  }, 60_000);

  it('lets a slow, careful beginner cast every time while learning, mostly on their own merits', () => {
    const r = run(FIRE_BOLT, 3.5, 3, rulesFor('learning'));
    expect(r.cast).toBe(1);
    expect(r.clean).toBeGreaterThanOrEqual(0.7);
    expect(r.counted).toBeGreaterThanOrEqual(0.5);
    expect(run(FIRE_BOLT, 3.5, 3, STRICT).clean).toBeLessThan(0.2);
  });

  it('still asks more of a practised hand once a spell is Memorised', () => {
    expect(run(FIRE_BOLT, 3.5, 2, rulesFor('memorised')).clean).toBeLessThan(run(FIRE_BOLT, 3.5, 2, rulesFor('learning')).clean);
    expect(run(FIRE_BOLT, 1.5, 1, rulesFor('memorised')).clean).toBeGreaterThanOrEqual(0.9);
  });
});

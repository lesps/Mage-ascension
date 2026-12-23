import type { Form } from './Shape';
import { DISPEL_MAGIC, FIRE_BOLT, FIREBALL, LIGHTNING_BOLT, METEOR_SWARM, School, SHIELD, Sigil, WARDING_BOND } from './Sigils';

/** Dice as [how many, sides]: [8, 6] is 8d6. */
export type Dice = [number, number];

/**
 * What a spell does once its shape lands. Distances are in logical units on the practice field.
 * Bolt: hits the first thing along the line. Beam: everything along it. Blast: everything inside
 * the circle. Ward: shields everything inside the circle. Bond: links the two things at the line's
 * ends. Dispel: ends wards and bonds inside the circle.
 */
export type Effect =
  | { kind: 'bolt'; dice: Dice; element: 'fire' }
  | { kind: 'beam'; dice: Dice; element: 'lightning' }
  | { kind: 'blast'; dice: Dice; element: 'fire'; maxRadius: number; meteors?: number }
  | { kind: 'ward'; strength: number; maxRadius: number }
  | { kind: 'bond' }
  | { kind: 'dispel'; maxRadius: number };

export interface Spell {
  id: string;
  name: string;
  school: School;
  /** Spell level as in the SRD; 0 is a cantrip. */
  level: number;
  sigil: Sigil;
  /** The shape you draw to place it. */
  form: Form;
  effect: Effect;
  /** What the shape step asks for, after the spell's name. */
  prompt: string;
}

const spell = (s: Omit<Spell, 'id' | 'name' | 'school'>): Spell => ({ id: s.sigil.id, name: s.sigil.name, school: s.sigil.school, ...s });

export const SPELLS: Spell[] = [
  spell({ sigil: FIRE_BOLT, level: 0, form: 'line', effect: { kind: 'bolt', dice: [1, 10], element: 'fire' }, prompt: 'Touch where to aim, lift to fire' }),
  spell({ sigil: LIGHTNING_BOLT, level: 3, form: 'line', effect: { kind: 'beam', dice: [8, 6], element: 'lightning' }, prompt: 'Touch where to aim, lift to fire' }),
  spell({ sigil: FIREBALL, level: 3, form: 'circle', effect: { kind: 'blast', dice: [8, 6], element: 'fire', maxRadius: 90 }, prompt: 'Circle where it bursts' }),
  // A test of the grammar at 9th level, not tuned for fights: the SRD's four meteors (20d6 fire and
  // 20d6 bludgeoning each) as one huge circle of 40d6.
  spell({ sigil: METEOR_SWARM, level: 9, form: 'circle', effect: { kind: 'blast', dice: [40, 6], element: 'fire', maxRadius: 130, meteors: 4 }, prompt: 'Circle where the meteors fall' }),
  spell({ sigil: SHIELD, level: 1, form: 'circle', effect: { kind: 'ward', strength: 12, maxRadius: 70 }, prompt: 'Circle what to ward' }),
  spell({ sigil: WARDING_BOND, level: 2, form: 'line', effect: { kind: 'bond' }, prompt: 'Draw a line from one dummy to another' }),
  spell({ sigil: DISPEL_MAGIC, level: 3, form: 'circle', effect: { kind: 'dispel', maxRadius: 100 }, prompt: 'Circle the magic to end' }),
];

export const spellOf = (sigil: Sigil): Spell => SPELLS.find((s) => s.sigil === sigil)!;

/** Projectiles fly from your mage: you aim them by touching where to send them, not by drawing a line. */
export const isAimed = (spell: Spell): boolean => spell.effect.kind === 'bolt' || spell.effect.kind === 'beam';

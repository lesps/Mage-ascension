import { freshMastery, Mastery } from '../core/Mastery';
import { Format, loadSave, writeSave } from './Versioned';
import { Store } from './Store';

/** Each glyph's clean casts, which set its mastery stage. Saved since 0.3.7; earlier builds saved none. */
export interface MasteryData extends Mastery {
  version: number;
}

export const MASTERY: Format<MasteryData> = {
  key: 'mastery',
  version: 1,
  migrations: {},
  fresh: () => ({ version: 1, ...freshMastery() }),
  clean: (raw) => {
    const r = (raw ?? {}) as Partial<MasteryData>;
    const clean: Record<string, number> = {};
    if (r.clean && typeof r.clean === 'object' && !Array.isArray(r.clean))
      for (const [k, v] of Object.entries(r.clean)) if (typeof v === 'number' && Number.isFinite(v) && Math.floor(v) > 0) clean[k] = Math.floor(v);
    return { version: 1, clean };
  },
};

export const MasterySave = {
  load: (store: Store): Mastery => ({ clean: loadSave(store, MASTERY).clean }),
  save: (store: Store, m: Mastery): boolean => writeSave(store, MASTERY, { version: MASTERY.version, clean: m.clean }),
};

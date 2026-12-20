import { Format, loadSave, writeSave } from './Versioned';
import { Store } from './Store';

/** The one save so far: when this device first opened the game, and how many times since. */
export interface ProfileData {
  version: number;
  firstOpened: string | null;
  opens: number;
}

export const PROFILE: Format<ProfileData> = {
  key: 'profile',
  version: 1,
  migrations: {},
  fresh: () => ({ version: 1, firstOpened: null, opens: 0 }),
  clean: (raw) => {
    const r = (raw ?? {}) as Partial<ProfileData>;
    const opens = typeof r.opens === 'number' && Number.isFinite(r.opens) ? Math.max(0, Math.floor(r.opens)) : 0;
    return { version: 1, firstOpened: typeof r.firstOpened === 'string' ? r.firstOpened : null, opens };
  },
};

export const Profile = {
  open(store: Store, now: Date): ProfileData {
    const p = loadSave(store, PROFILE);
    const next = { ...p, firstOpened: p.firstOpened ?? now.toISOString(), opens: p.opens + 1 };
    writeSave(store, PROFILE, next);
    return next;
  },
};

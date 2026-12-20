import { readJson, Store } from './Store';

/**
 * How one save key is stored. Every save carries a `version`. When the format changes, bump
 * `version` and add `migrations[old]`, which turns a save at `old` into one at `old + 1`.
 * `clean` repairs whatever comes out (missing or wrong-typed fields) so the game can trust it.
 */
export interface Format<T extends { version: number }> {
  key: string;
  version: number;
  migrations: Record<number, (old: any) => any>;
  fresh(): T;
  clean(raw: unknown): T;
}

/**
 * Reads a save and brings it up to date. Never throws and never wipes data: anything it can't read
 * is kept under `<key>:unreadable`, and a save from a newer build under `<key>:newer`, before the
 * game carries on with a fresh value.
 */
export function loadSave<T extends { version: number }>(store: Store, format: Format<T>): T {
  const raw = readJson(store, format.key);
  if (raw === null) return format.fresh();
  const aside = (suffix: string) => {
    store.save(`${format.key}:${suffix}`, store.load(format.key) ?? '');
    return format.fresh();
  };
  if (typeof raw !== 'object' || Array.isArray(raw)) return aside('unreadable');
  let data = raw as { version?: unknown };
  let v = data.version;
  if (typeof v !== 'number' || !Number.isInteger(v)) return aside('unreadable');
  if (v > format.version) return aside('newer');
  try {
    while (v < format.version) {
      const step = format.migrations[v];
      if (!step) return aside('unreadable');
      data = step(data);
      v += 1;
    }
    return format.clean({ ...data, version: format.version });
  } catch {
    return aside('unreadable');
  }
}

/** False when the save didn't stick (storage full or blocked). */
export function writeSave<T extends { version: number }>(store: Store, format: Format<T>, value: T): boolean {
  return store.save(format.key, JSON.stringify({ ...value, version: format.version }));
}

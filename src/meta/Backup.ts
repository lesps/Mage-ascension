import { readJson, Store } from './Store';

export const BACKUP_FORMAT = 'mage-save';
export const BACKUP_VERSION = 1;

/** Every key the game saves. A backup must hold them all; add new keys here. */
export const SAVE_KEYS = ['profile', 'mastery', 'lessons'] as const;
export type SaveKey = (typeof SAVE_KEYS)[number];

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exported: string;
  saves: Partial<Record<SaveKey, unknown>>;
}

export function makeBackup(store: Store, now: Date): BackupFile {
  const saves: Partial<Record<SaveKey, unknown>> = {};
  for (const key of SAVE_KEYS) saves[key] = readJson(store, key);
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exported: now.toISOString(), saves };
}

export type Parsed = { ok: true; file: BackupFile } | { ok: false; error: string };

export function parseBackup(text: string): Parsed {
  const notOurs = { ok: false, error: "That file isn't a Mage Ascension backup." } as const;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return notOurs;
  }
  const f = raw as Partial<BackupFile> | null;
  if (!f || typeof f !== 'object' || f.format !== BACKUP_FORMAT) return notOurs;
  if (f.version !== BACKUP_VERSION) return { ok: false, error: 'That backup is from a newer version. Update the game first.' };
  const saves = f.saves && typeof f.saves === 'object' ? f.saves : {};
  return { ok: true, file: { format: BACKUP_FORMAT, version: BACKUP_VERSION, exported: String(f.exported ?? ''), saves } };
}

/** Makes this device exactly the file. Each save is still migrated and cleaned when it's next loaded. */
export function applyBackup(store: Store, file: BackupFile): void {
  for (const key of SAVE_KEYS) {
    const value = file.saves[key];
    if (value == null) store.remove(key);
    else store.save(key, JSON.stringify(value));
  }
}

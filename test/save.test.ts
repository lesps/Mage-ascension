import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { MemoryStore, readJson } from '../src/meta/Store';
import { Format, loadSave, writeSave } from '../src/meta/Versioned';
import { PROFILE, Profile } from '../src/meta/Profile';
import { MASTERY, MasterySave } from '../src/meta/MasterySave';
import { LESSONS_SAVE, LessonsSave } from '../src/meta/LessonsSave';
import { LESSONS } from '../src/core/Lessons';
import { applyBackup, BACKUP_VERSION, makeBackup, parseBackup, SAVE_KEYS } from '../src/meta/Backup';
import { RUNS } from './props';

interface Thing {
  version: number;
  name: string;
  count: number;
}

/** A made-up format at version 3 that renamed `title` to `name` in v2 and added `count` in v3. */
const THING: Format<Thing> = {
  key: 'thing',
  version: 3,
  migrations: {
    1: (old) => ({ ...old, name: old.title, version: 2 }),
    2: (old) => ({ ...old, count: 0, version: 3 }),
  },
  fresh: () => ({ version: 3, name: 'new', count: 0 }),
  clean: (raw) => {
    const r = raw as Partial<Thing>;
    return { version: 3, name: typeof r.name === 'string' ? r.name : 'new', count: Number.isFinite(r.count) ? Number(r.count) : 0 };
  },
};

describe('readJson', () => {
  it('keeps unreadable text aside instead of losing it', () => {
    const s = new MemoryStore();
    s.save('thing', '{oops');
    expect(readJson(s, 'thing')).toBeNull();
    expect(s.load('thing:unreadable')).toBe('{oops');
  });
});

describe('versioned saves', () => {
  it('gives a fresh value when nothing is saved', () => {
    expect(loadSave(new MemoryStore(), THING)).toEqual(THING.fresh());
  });

  it('carries an old save up through every migration in order', () => {
    const s = new MemoryStore();
    s.save('thing', JSON.stringify({ version: 1, title: 'Ember' }));
    expect(loadSave(s, THING)).toEqual({ version: 3, name: 'Ember', count: 0 });
  });

  it('reads back exactly what it wrote', () => {
    const s = new MemoryStore();
    writeSave(s, THING, { version: 3, name: 'Frost', count: 7 });
    expect(loadSave(s, THING)).toEqual({ version: 3, name: 'Frost', count: 7 });
  });

  it('keeps a save from a newer build aside rather than wiping it', () => {
    const s = new MemoryStore();
    const newer = JSON.stringify({ version: 9, name: 'Future' });
    s.save('thing', newer);
    expect(loadSave(s, THING)).toEqual(THING.fresh());
    expect(s.load('thing:newer')).toBe(newer);
  });

  it('keeps a save with no known migration aside', () => {
    const s = new MemoryStore();
    s.save('thing', JSON.stringify({ version: 0 }));
    expect(loadSave(s, THING)).toEqual(THING.fresh());
    expect(s.load('thing:unreadable')).not.toBeNull();
  });

  it('never throws, whatever is in storage', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (raw) => {
        const s = new MemoryStore();
        s.save('thing', raw);
        const t = loadSave(s, THING);
        expect(t.version).toBe(3);
        expect(typeof t.name).toBe('string');
      }),
      { numRuns: RUNS },
    );
  });
});

describe('profile', () => {
  it('records the first time the game was opened and counts opens', () => {
    const s = new MemoryStore();
    const a = Profile.open(s, new Date('2026-12-20T10:00:00Z'));
    const b = Profile.open(s, new Date('2026-12-21T10:00:00Z'));
    expect(a.firstOpened).toBe('2026-12-20T10:00:00.000Z');
    expect(b.firstOpened).toBe('2026-12-20T10:00:00.000Z');
    expect(b.opens).toBe(2);
    expect(loadSave(s, PROFILE).opens).toBe(2);
  });
});

describe('backups', () => {
  it('covers every save key and round-trips through text', () => {
    const s = new MemoryStore();
    Profile.open(s, new Date('2026-12-20T10:00:00Z'));
    const file = makeBackup(s, new Date('2026-12-20T12:00:00Z'));
    for (const key of SAVE_KEYS) expect(key in file.saves).toBe(true);
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    const fresh = new MemoryStore();
    if (parsed.ok) applyBackup(fresh, parsed.file);
    for (const key of SAVE_KEYS) expect(fresh.load(key)).toBe(s.load(key));
  });

  it('turns away files that are not backups or come from a newer version', () => {
    expect(parseBackup('not json').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ format: 'something-else' })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ format: 'mage-save', version: BACKUP_VERSION + 1, saves: {} })).ok).toBe(false);
  });

  it('clears a key the backup has no value for, so the device matches the file', () => {
    const s = new MemoryStore();
    Profile.open(s, new Date());
    applyBackup(s, { format: 'mage-save', version: BACKUP_VERSION, exported: '', saves: { profile: null } });
    expect(s.load('profile')).toBeNull();
  });
});

describe('mastery save', () => {
  it('starts empty, reads back what it wrote, and is part of every backup', () => {
    const s = new MemoryStore();
    expect(MasterySave.load(s)).toEqual({ clean: {} });
    MasterySave.save(s, { clean: { flame: 7, 'evocation-opening': 12 } });
    expect(MasterySave.load(s)).toEqual({ clean: { flame: 7, 'evocation-opening': 12 } });
    expect(SAVE_KEYS).toContain(MASTERY.key);
  });

  it('repairs anything it can’t trust instead of throwing', () => {
    fc.assert(
      fc.property(fc.anything(), (junk) => {
        const s = new MemoryStore();
        s.save('mastery', JSON.stringify({ version: 1, clean: junk }));
        const m = MasterySave.load(s);
        for (const v of Object.values(m.clean)) expect(Number.isInteger(v) && v > 0).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('lessons save', () => {
  it('starts at the first lesson, reads back what it wrote, and is part of every backup', () => {
    const s = new MemoryStore();
    expect(LessonsSave.load(s)).toEqual({ step: 0, good: 0, skipped: false });
    LessonsSave.save(s, { step: 4, good: 2, skipped: false });
    expect(LessonsSave.load(s)).toEqual({ step: 4, good: 2, skipped: false });
    expect(SAVE_KEYS).toContain(LESSONS_SAVE.key);
  });

  it('repairs anything it can’t trust instead of throwing', () => {
    fc.assert(
      fc.property(fc.anything(), fc.anything(), fc.anything(), (step, good, skipped) => {
        const s = new MemoryStore();
        s.save('lessons', JSON.stringify({ version: 1, step, good, skipped }));
        const p = LessonsSave.load(s);
        expect(Number.isInteger(p.step) && p.step >= 0 && p.step <= LESSONS.length).toBe(true);
        expect(Number.isInteger(p.good) && p.good >= 0).toBe(true);
        expect(typeof p.skipped).toBe('boolean');
      }),
      { numRuns: RUNS },
    );
  });
});

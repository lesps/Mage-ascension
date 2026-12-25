import { freshLessons, LESSONS, LessonProgress } from '../core/Lessons';
import { Format, loadSave, writeSave } from './Versioned';
import { Store } from './Store';

/** Where you are in the lessons. Saved since 0.3.8; earlier builds had no lessons. */
export interface LessonsData extends LessonProgress {
  version: number;
}

const count = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

export const LESSONS_SAVE: Format<LessonsData> = {
  key: 'lessons',
  version: 1,
  migrations: {},
  fresh: () => ({ version: 1, ...freshLessons() }),
  clean: (raw) => {
    const r = (raw ?? {}) as Partial<LessonsData>;
    return { version: 1, step: count(r.step, LESSONS.length), good: count(r.good, 99), skipped: r.skipped === true };
  },
};

export const LessonsSave = {
  load: (store: Store): LessonProgress => {
    const { step, good, skipped } = loadSave(store, LESSONS_SAVE);
    return { step, good, skipped };
  },
  save: (store: Store, p: LessonProgress): boolean => writeSave(store, LESSONS_SAVE, { version: LESSONS_SAVE.version, ...p }),
};

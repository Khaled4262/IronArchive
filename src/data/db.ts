import Dexie, { type Table } from 'dexie';
import { DEFAULT_SETTINGS, SEED_EXERCISES } from '../domain/library';
import {
  addNewExercises,
  combineOverhead,
  splitCloseGrip,
  updateLibrary,
  wristIsCuff,
  type Records,
} from '../domain/libraryUpdate';
import type {
  BodyweightEntry,
  EditRecord,
  Exercise,
  Goal,
  LockedDay,
  Measurement,
  PainLog,
  Session,
  Settings,
  Template,
} from '../domain/types';

export interface SettingsRow {
  id: 'settings';
  value: Settings;
}

/**
 * One table per backup list. Sessions hold their entries and sets, so saving a set is one atomic
 * write. A new `version(n).upgrade()` goes here for each change to the stored shape.
 */
export class GymDb extends Dexie {
  exercises!: Table<Exercise, string>;
  sessions!: Table<Session, string>;
  bodyweight!: Table<BodyweightEntry, string>;
  lockedDays!: Table<LockedDay, string>;
  measurements!: Table<Measurement, string>;
  pain!: Table<PainLog, string>;
  goals!: Table<Goal, string>;
  templates!: Table<Template, string>;
  edits!: Table<EditRecord, string>;
  settings!: Table<SettingsRow, string>;

  constructor(name = 'gym-tracker') {
    super(name);
    this.version(1).stores({
      exercises: 'id, updatedAt',
      sessions: 'id, date, updatedAt',
      bodyweight: 'id, date, updatedAt',
      lockedDays: 'id, updatedAt',
      measurements: 'id, date, updatedAt',
      pain: 'id, date, updatedAt',
      goals: 'id, updatedAt',
      templates: 'id, updatedAt',
      edits: 'id, sessionId, at',
      settings: 'id',
    });
    this.version(2).upgrade(async (tx) => {
      const exercises = tx.table<Exercise, string>('exercises');
      const at = new Date().toISOString();
      await exercises.bulkPut(updateLibrary(await exercises.toArray()).map((e) => ({ ...e, updatedAt: at })));
    });
    this.version(3).upgrade(async (tx) => {
      const exercises = tx.table<Exercise, string>('exercises');
      const sessions = tx.table<Session, string>('sessions');
      const updatedAt = new Date().toISOString();
      const before = new Map((await exercises.toArray()).map((e) => [e.id, e]));
      const library = addNewExercises([...before.values()]);
      const changed = library.filter((e) => JSON.stringify(e) !== JSON.stringify(before.get(e.id)));
      await exercises.bulkPut(changed.map((e) => ({ ...e, updatedAt })));
      const moved = splitCloseGrip(await sessions.toArray(), library);
      await sessions.bulkPut(moved.map((s) => ({ ...s, updatedAt })));
    });
    this.version(4).upgrade(async (tx) => {
      const at = new Date().toISOString();
      const lists = ['exercises', 'sessions', 'templates', 'goals', 'pain'] as const;
      const rows = await Promise.all(
        lists.map(async (name) => [name, await tx.table(name).toArray()] as const),
      );
      const changed = combineOverhead(Object.fromEntries(rows) as unknown as Records, at);
      for (const name of lists)
        await tx.table(name).bulkPut(changed[name].map((r) => ({ ...r, updatedAt: at })));
    });
    this.version(5).upgrade(async (tx) => {
      const updatedAt = new Date().toISOString();
      const [exercises, sessions] = [tx.table<Exercise>('exercises'), tx.table<Session>('sessions')];
      const changed = wristIsCuff({
        exercises: await exercises.toArray(),
        sessions: await sessions.toArray(),
      });
      await exercises.bulkPut(changed.exercises.map((e) => ({ ...e, updatedAt })));
      await sessions.bulkPut(changed.sessions.map((s) => ({ ...s, updatedAt })));
    });
    this.on('populate', () => {
      void this.exercises.bulkAdd(SEED_EXERCISES);
      void this.settings.add({ id: 'settings', value: DEFAULT_SETTINGS });
    });
  }
}

export const db = new GymDb();

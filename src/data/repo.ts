import { nanoid } from 'nanoid';
import {
  LISTS,
  SCHEMA_VERSION,
  leavesAlone,
  mergeRows,
  type Backup,
  type BackupFile,
  type ListName,
} from '../domain/backup';
import { explicitLoads } from '../domain/bareUnits';
import { readGymRules } from '../domain/gymRules';
import { applyPlan, learnStacks, type PlannedSession } from '../domain/importPlan';
import { DEFAULT_SETTINGS, SEED_EXERCISES } from '../domain/library';
import { withAlias } from '../domain/names';
import type { ParseResult } from '../domain/parse';
import { prune } from '../domain/prune';
import { answerInSession, dismissInSession, type Answer, type Question } from '../domain/review';
import { setFacts } from '../domain/session';
import { findTwins, settleTwins, type Dated, type Keep } from '../domain/twins';
import type { EditRecord, Exercise, Session, SetEntry, Settings, Stamped } from '../domain/types';
import { db as appDb, type GymDb } from './db';

export const newId = () => nanoid();
const now = () => new Date().toISOString();

/** All writes go through here. A sync adapter would listen to the same `updatedAt` and `deletedAt`. */
export function createRepo(db: GymDb) {
  type StampedTable = Exclude<ListName, 'edits'>;

  /** Repeated keystrokes in one field within this window become a single history entry. */
  const EDIT_WINDOW_MS = 60_000;

  const stamp = <T extends object>(data: T): T & Stamped => ({
    id: newId(),
    createdAt: now(),
    updatedAt: now(),
    ...data,
  });

  async function add<T extends object>(table: StampedTable, data: T): Promise<string> {
    const row = stamp(data);
    await db.table(table).add(row);
    return row.id;
  }

  /** Several rows at once: all of them or none. */
  async function addAll(table: StampedTable, rows: object[]): Promise<string[]> {
    const stamped = rows.map(stamp);
    await db.transaction('rw', db.table(table), () => db.table(table).bulkAdd(stamped));
    return stamped.map((r) => r.id);
  }

  async function patch(table: StampedTable, id: string, change: object): Promise<void> {
    await db.transaction('rw', db.table(table), async () => {
      const row = await db.table(table).get(id);
      if (row) await db.table(table).put(prune({ ...row, ...change, updatedAt: now() }));
    });
  }

  const remove = (table: StampedTable, id: string) => patch(table, id, { deletedAt: now() });
  const restore = (table: StampedTable, id: string) => patch(table, id, { deletedAt: undefined });

  /**
   * Read, change and write one session in a single transaction. Once a session is finished, every
   * changed value is also kept in the edit history.
   */
  async function updateSession(id: string, change: (draft: Session) => void): Promise<void> {
    await db.transaction('rw', db.sessions, db.edits, async () => {
      const before = await db.sessions.get(id);
      if (!before) return;
      const draft = structuredClone(before);
      change(draft);
      draft.updatedAt = now();
      const finished = Boolean(before.endedAt) || before.source === 'import';
      if (finished) await recordEdits(before, draft);
      await db.sessions.put(draft);
    });
  }

  async function recordEdits(before: Session, after: Session) {
    const at = now();
    const changes: Omit<EditRecord, 'id' | 'at'>[] = [];
    for (const field of ['date', 'title', 'notes'] as const) {
      if (before[field] !== after[field]) {
        changes.push({ sessionId: before.id, field, oldValue: before[field], newValue: after[field] });
      }
    }
    const sets = (s: Session) =>
      new Map(
        s.entries.flatMap((e) =>
          e.sets.map((x) => [x.id, { set: x, exerciseId: e.exerciseId, gone: x.deletedAt ?? e.deletedAt }]),
        ),
      );
    const old = sets(before);
    for (const [setId, next] of sets(after)) {
      const prev = old.get(setId);
      if (!prev) {
        changes.push({ sessionId: before.id, setId, field: 'set', oldValue: undefined, newValue: 'added' });
        continue;
      }
      if (Boolean(prev.gone) !== Boolean(next.gone)) {
        changes.push({
          sessionId: before.id,
          setId,
          field: 'set',
          oldValue: prev.gone ? 'deleted' : 'kept',
          newValue: next.gone ? 'deleted' : 'restored',
        });
      }
      if (prev.exerciseId !== next.exerciseId) {
        changes.push({
          sessionId: before.id,
          setId,
          field: 'exercise',
          oldValue: prev.exerciseId,
          newValue: next.exerciseId,
        });
      }
      const a = setFacts(prev.set);
      const b = setFacts(next.set);
      for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
        // Follows from the other fields, so it would only repeat them.
        if (field === 'incomplete' || JSON.stringify(a[field]) === JSON.stringify(b[field])) continue;
        changes.push({ sessionId: before.id, setId, field, oldValue: a[field], newValue: b[field] });
      }
    }
    const recent = await db.edits
      .where('sessionId')
      .equals(before.id)
      .filter((e) => Date.parse(at) - Date.parse(e.at) < EDIT_WINDOW_MS)
      .toArray();
    for (const c of changes) {
      const open = recent.find((e) => e.setId === c.setId && e.field === c.field && c.field !== 'set');
      await db.edits.put(open ? { ...open, newValue: c.newValue, at } : { ...c, id: newId(), at });
    }
  }

  const updateSet = (
    sessionId: string,
    setId: string,
    change: Partial<SetEntry> | ((set: SetEntry) => void),
  ) =>
    updateSession(sessionId, (s) => {
      for (const e of s.entries) {
        const set = e.sets.find((x) => x.id === setId);
        if (!set) continue;
        if (typeof change === 'function') change(set);
        else Object.assign(set, change);
        prune(set);
      }
    });

  async function saveSettings(change: Partial<Settings>): Promise<void> {
    await db.transaction('rw', db.settings, async () => {
      const row = await db.settings.get('settings');
      await db.settings.put({ id: 'settings', value: { ...DEFAULT_SETTINGS, ...row?.value, ...change } });
    });
  }

  /** Takes over the set rules that were edited in gym.md since the last time. */
  const applyGymRules = (text: string) =>
    db.transaction('rw', db.exercises, db.settings, async () => {
      const row = await db.settings.get('settings');
      const before = row?.value.gymRules ?? {};
      const { changed, applied, unread } = readGymRules(text, await db.exercises.toArray(), before);
      await db.exercises.bulkPut(changed.map((e) => ({ ...e, updatedAt: now() })));
      if (Object.keys(applied).some((id) => applied[id] !== before[id]))
        await saveSettings({ gymRules: applied });
      return { changed: changed.length, unread };
    });

  /** Remembers a spelling so it is never asked about again. */
  async function addAlias(exerciseId: string, alias: string, perHandOnly = false): Promise<void> {
    await db.transaction('rw', db.exercises, async () => {
      const e = await db.exercises.get(exerciseId);
      if (e) {
        const next = withAlias(e, alias, perHandOnly);
        if (next !== e) await db.exercises.put({ ...next, updatedAt: now() });
      }
    });
  }

  /** Settles one question everywhere it was asked. */
  async function answerQuestion(q: Question, answer: Answer): Promise<void> {
    await db.transaction('rw', db.sessions, db.exercises, db.edits, async () => {
      if (answer.kind === 'exercise' && q.name) await addAlias(answer.exerciseId, q.name, q.perHandName);
      if (answer.kind === 'stack') {
        await patch('exercises', q.exerciseId, { stackMaxWeight: answer.weight });
      }
      const exercises = await db.exercises.toArray();
      const known = explicitLoads(await db.sessions.toArray());
      for (const id of new Set(q.items.map((i) => i.session.id))) {
        await updateSession(id, (s) => answerInSession(s, q, answer, exercises, known, newId));
      }
    });
  }

  async function dismissQuestion(q: Question, dismissed: boolean): Promise<void> {
    await db.transaction('rw', db.sessions, db.edits, async () => {
      for (const id of new Set(q.items.map((i) => i.session.id))) {
        await updateSession(id, (s) => dismissInSession(s, q, dismissed));
      }
    });
  }

  /** Moves all history of one exercise onto another and keeps the old name as an alias. */
  async function mergeExercises(fromId: string, intoId: string): Promise<void> {
    if (fromId === intoId) return;
    await db.transaction('rw', [db.exercises, db.sessions, db.templates, db.goals, db.pain], async () => {
      const [from, into] = await Promise.all([db.exercises.get(fromId), db.exercises.get(intoId)]);
      if (!from || !into) return;
      const aliases = new Set([...into.aliases, from.name, ...from.aliases]);
      await db.exercises.put({ ...into, aliases: [...aliases], updatedAt: now() });
      await db.exercises.put({ ...from, aliases: [], deletedAt: now(), updatedAt: now() });
      await db.sessions.toCollection().modify((s) => {
        if (!s.entries.some((e) => e.exerciseId === fromId)) return;
        s.entries.forEach((e) => {
          if (e.exerciseId === fromId) e.exerciseId = intoId;
        });
        s.updatedAt = now();
      });
      await db.templates.toCollection().modify((t) => {
        if (!t.exerciseIds.includes(fromId)) return;
        t.exerciseIds = [...new Set(t.exerciseIds.map((id) => (id === fromId ? intoId : id)))];
        t.updatedAt = now();
      });
      const move = (r: { exerciseId?: string; updatedAt: string }) => {
        if (r.exerciseId !== fromId) return;
        r.exerciseId = intoId;
        r.updatedAt = now();
      };
      await db.goals.toCollection().modify(move);
      await db.pain.toCollection().modify(move);
    });
  }

  async function importLedger(
    plan: PlannedSession[],
    result: ParseResult,
    exercises: Exercise[],
  ): Promise<number> {
    const at = now();
    const sessions = applyPlan(plan, newId, at);
    await db.transaction('rw', db.sessions, db.exercises, async () => {
      const changed = exercises.filter((e) => e.updatedAt === '');
      const current = exercises.map((e) => (e.updatedAt === '' ? { ...e, updatedAt: at } : e));
      const learned = learnStacks(result, current, at);
      await db.exercises.bulkPut([...changed.map((e) => ({ ...e, updatedAt: at })), ...learned]);
      await db.sessions.bulkPut(sessions);
    });
    return sessions.length;
  }

  async function exportBackup(): Promise<Backup> {
    return db.transaction('r', db.tables, async () => {
      const lists = await Promise.all(LISTS.map((name) => db.table(name).toArray()));
      const settings = (await db.settings.get('settings'))?.value ?? DEFAULT_SETTINGS;
      return {
        version: SCHEMA_VERSION,
        exportedAt: now(),
        ...(Object.fromEntries(LISTS.map((name, i) => [name, lists[i]])) as Pick<Backup, ListName>),
        settings,
      };
    });
  }

  /** What a merge writes. The preview and the merge itself both use this, so their counts are the same. */
  async function planMerge(backup: Backup, picks: Record<string, Keep> = {}) {
    const plans = await Promise.all(
      LISTS.map(async (name) => {
        const mine = await db.table(name).toArray();
        // A library without the built-in exercises gets them back.
        const have = new Set([...mine, ...backup[name]].map((r) => r.id));
        const theirs =
          name === 'exercises'
            ? [...backup.exercises, ...SEED_EXERCISES.filter((e) => !have.has(e.id))]
            : leavesAlone(backup, name)
              ? []
              : backup[name];
        const plan = { ...mergeRows(mine, theirs), mine, here: mine.filter((r) => !r.deletedAt).length };
        return [name, plan] as const;
      }),
    );
    const lists = Object.fromEntries(plans) as Record<ListName, (typeof plans)[number][1]>;

    // The same day can be here under another id, if the notes were imported again since the file was saved.
    const at = now();
    const settle = <K extends keyof Dated>(name: K) => {
      const list = lists[name];
      const incoming = list.write as Dated[K][];
      const twins = findTwins(name, list.mine as Dated[K][], incoming, backup[name] as unknown as Dated[K][]);
      list.write = settleTwins(incoming, twins, picks, at);
      const here = new Set(list.mine.map((r) => r.id));
      list.added = list.write.filter((r) => !r.deletedAt && !here.has(r.id)).length;
      return twins;
    };
    const twins = {
      sessions: settle('sessions'),
      bodyweight: settle('bodyweight'),
      measurements: settle('measurements'),
    };
    // The history of a session that is left out goes with it.
    const left = new Set(
      [...twins.sessions.repeats, ...twins.sessions.differing]
        .map((t) => t.file.id)
        .filter((id) => !lists.sessions.write.some((s) => s.id === id)),
    );
    const edits = lists.edits.write as EditRecord[];
    lists.edits.write = edits.filter((e) => !left.has(e.sessionId));
    lists.edits.added -= edits.length - lists.edits.write.length;

    const all = Object.values(twins);
    return {
      ...lists,
      repeats: all.reduce((n, t) => n + t.repeats.length, 0),
      differing: {
        sessions: twins.sessions.differing,
        bodyweight: twins.bodyweight.differing,
        measurements: twins.measurements.differing,
      },
      unpicked: all.some((t) => t.differing.some((d) => !picks[d.file.id])),
    };
  }

  /** What each list has now, and what a merge would add and update. */
  const previewMerge = (backup: Backup, picks?: Record<string, Keep>) =>
    db.transaction('r', db.tables, () => planMerge(backup, picks));

  /** All or nothing: if one write fails, every table is as it was. */
  async function restoreBackup(
    { backup, missing }: Pick<BackupFile, 'backup' | 'missing'>,
    mode: 'replace' | 'merge',
    picks?: Record<string, Keep>,
  ): Promise<void> {
    if (mode === 'replace' && missing.length) throw new Error('An incomplete file cannot replace everything');
    await db.transaction('rw', db.tables, async () => {
      if (mode === 'replace')
        for (const name of LISTS) if (!leavesAlone(backup, name)) await db.table(name).clear();
      const plan = await planMerge(backup, picks);
      if (plan.unpicked) throw new Error('A day that is here and in the file differs, and none was picked');
      for (const name of LISTS) await db.table(name).bulkPut(plan[name].write);
      const mine = (await db.settings.get('settings'))?.value;
      const value = { ...DEFAULT_SETTINGS, ...backup.settings, ...(mode === 'merge' && mine) };
      await db.settings.put({ id: 'settings', value });
    });
  }

  async function deleteEverything(): Promise<void> {
    await db.transaction('rw', db.tables, async () => {
      for (const table of db.tables) await table.clear();
      await db.exercises.bulkAdd(SEED_EXERCISES);
      await db.settings.add({ id: 'settings', value: DEFAULT_SETTINGS });
    });
  }

  return {
    add,
    addAll,
    patch,
    remove,
    restore,
    updateSession,
    updateSet,
    saveSettings,
    applyGymRules,
    addAlias,
    answerQuestion,
    dismissQuestion,
    mergeExercises,
    importLedger,
    exportBackup,
    previewMerge,
    restoreBackup,
    deleteEverything,
  };
}

export const repo = createRepo(appDb);

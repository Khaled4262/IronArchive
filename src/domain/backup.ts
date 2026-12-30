import { isIsoDate } from './dates';
import { DEFAULT_SETTINGS } from './library';
import {
  addNewExercises,
  combineOverhead,
  splitCloseGrip,
  updateLibrary,
  wristIsCuff,
} from './libraryUpdate';
import { readGithealth } from './locked';
import { mendRows, mendSettings } from './mend';
import { isBodyValue } from './units';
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
} from './types';

/** Bump together with a new entry in MIGRATIONS. */
export const SCHEMA_VERSION = 6;

export interface BackupData {
  exercises: Exercise[];
  sessions: Session[];
  bodyweight: BodyweightEntry[];
  lockedDays: LockedDay[];
  measurements: Measurement[];
  pain: PainLog[];
  goals: Goal[];
  templates: Template[];
  edits: EditRecord[];
  settings: Partial<Settings>;
}

export interface Backup extends BackupData {
  version: number;
  exportedAt: string;
}

export const LISTS = [
  'exercises',
  'sessions',
  'bodyweight',
  'lockedDays',
  'measurements',
  'pain',
  'goals',
  'templates',
  'edits',
] as const satisfies (keyof BackupData)[];
export type ListName = (typeof LISTS)[number];

export const emptyBackup = (exportedAt: string): Backup => ({
  version: SCHEMA_VERSION,
  exportedAt,
  exercises: [],
  sessions: [],
  bodyweight: [],
  lockedDays: [],
  measurements: [],
  pain: [],
  goals: [],
  templates: [],
  edits: [],
  settings: {},
});

type Json = Record<string, unknown>;

const TIME = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2}))?$/;
/** A moment in milliseconds, whatever its offset. NaN if it is not one. */
const timeOf = (value: unknown) => (typeof value === 'string' && TIME.test(value) ? Date.parse(value) : NaN);
const STAMPS = ['createdAt', 'updatedAt', 'deletedAt', 'at'] as const;

/** What is wrong with the ids and times of a list, if anything. */
function badRow(rows: Json[]): string | undefined {
  const ids = new Set<unknown>();
  for (const r of rows) {
    if (typeof r?.id !== 'string' || !r.id.trim()) return 'a record with no id';
    if (ids.has(r.id)) return 'the same id twice';
    ids.add(r.id);
    if (STAMPS.some((key) => (r[key] ?? '') !== '' && Number.isNaN(timeOf(r[key]))))
      return 'an impossible time';
  }
  return undefined;
}

/** Every time in the same form, so that two of them can be compared. */
const inUtc = <T extends object>(row: T): T => ({
  ...row,
  ...Object.fromEntries(
    STAMPS.flatMap((key) => {
      const time = timeOf((row as Json)[key]);
      return Number.isNaN(time) ? [] : [[key, new Date(time).toISOString()]];
    }),
  ),
});

const isLibrary = (rows: unknown): rows is Exercise[] =>
  Array.isArray(rows) &&
  rows.length > 0 &&
  rows.every((e: Partial<Exercise> | null) => typeof e?.name === 'string' && Array.isArray(e.aliases));

/** Whole enough to look into. What is wrong with it is said later. */
const isHistory = (rows: unknown): rows is Session[] =>
  Array.isArray(rows) &&
  rows.every((s) => typeof s === 'object' && s !== null && !damagedSession(s as Session));

/** The data with some of its records changed, and new ones added. */
function withRecords(data: Json, changed: Partial<Record<ListName, { id: string }[]>>): Json {
  const out = { ...data };
  for (const [list, fresh] of Object.entries(changed)) {
    if (!fresh.length) continue;
    const byId = new Map(fresh.map((r) => [r.id, r]));
    const before = data[list] as { id: string }[];
    const have = new Set(before.map((r) => r?.id));
    out[list] = [...before.map((r) => byId.get(r?.id) ?? r), ...fresh.filter((r) => !have.has(r.id))];
  }
  return out;
}

/** Each step turns version N into N + 1. */
export const MIGRATIONS: Record<number, (data: Json) => Json> = {
  // Version 1 is the githealth export: a plain list of locked dates.
  1: (data) => {
    const at = new Date(timeOf(data.exportedAt) || 0).toISOString();
    const days = readGithealth(data)?.days ?? [];
    return {
      ...emptyBackup(at),
      lockedDays: days.map((date) => ({ id: date, date, locked: true, createdAt: at, updatedAt: at })),
    };
  },
  // Version 2 has the exercise names from before they followed the ledger.
  2: (data) => (isLibrary(data.exercises) ? { ...data, exercises: updateLibrary(data.exercises) } : data),
  // Version 3 has Close grip bench press as another name of Close grip Smith.
  3: (data) => {
    if (!isLibrary(data.exercises)) return data;
    const exercises = addNewExercises(data.exercises);
    if (!isHistory(data.sessions)) return { ...data, exercises };
    const moved = new Map(splitCloseGrip(data.sessions, exercises).map((s) => [s.id, s]));
    return { ...data, exercises, sessions: data.sessions.map((s) => moved.get(s.id) ?? s) };
  },
  // Version 4 has Single overhead tricep cable apart from Single overhead tricep extension.
  4: (data) => {
    const rows = (list: unknown) =>
      Array.isArray(list) ? list.filter((r) => typeof r === 'object' && r) : [];
    const changed = combineOverhead(
      {
        exercises: isLibrary(data.exercises) ? data.exercises : [],
        sessions: isHistory(data.sessions) ? data.sessions : [],
        templates: rows(data.templates).filter((t: Json) => Array.isArray(t.exerciseIds)) as Template[],
        goals: rows(data.goals) as Goal[],
        pain: rows(data.pain) as PainLog[],
      },
      new Date(timeOf(data.exportedAt) || 0).toISOString(),
    );
    return withRecords(data, changed);
  },
  // Version 5 has the wrist handle as something else than the cuff.
  5: (data) =>
    withRecords(
      data,
      wristIsCuff({
        exercises: isLibrary(data.exercises) ? data.exercises : [],
        sessions: isHistory(data.sessions) ? data.sessions : [],
      }),
    ),
};

const SET_NUMBERS = ['load', 'extraLoad', 'addedLoad', 'totalLoad', 'reps', 'repsLeft', 'distanceM'] as const;
const numeric = (value: unknown) => (value ?? undefined) === undefined || typeof value === 'number';

const damagedSession = (s: Session) =>
  !isIsoDate(s.date) ||
  !Array.isArray(s.entries) ||
  s.entries.some(
    (e) =>
      !Array.isArray(e?.sets) ||
      e.sets.some(
        (x) =>
          !Array.isArray(x?.tags) ||
          SET_NUMBERS.some((key) => !numeric(x[key])) ||
          (x.segments !== undefined &&
            (!Array.isArray(x.segments) || x.segments.some((p) => !numeric(p?.load) || !numeric(p?.reps)))),
      ),
  );
const validZone = (timeZone: unknown) => {
  try {
    return typeof timeZone === 'string' && Boolean(new Intl.DateTimeFormat('en-CA', { timeZone }));
  } catch {
    return false;
  }
};

/** Settings decide what every screen draws, so a value of the wrong kind is left at its default. */
function cleanSettings(settings: Json): Partial<Settings> {
  const allowed: Record<string, unknown[]> = {
    theme: ['system', 'dark', 'light'],
    displayUnit: ['asLogged', 'lb', 'kg'],
    bodyweightUnit: ['lb', 'kg', undefined],
  };
  return Object.fromEntries(
    Object.entries(settings).filter(([key, value]) => {
      if (key === 'timeZone') return validZone(value);
      if (allowed[key]) return allowed[key].includes(value);
      const usual = (DEFAULT_SETTINGS as unknown as Json)[key];
      return usual === undefined || (value !== null && typeof value === typeof usual);
    }),
  );
}

/** A file that was read and checked. */
export interface BackupFile {
  backup: Backup;
  /** Weigh-ins and measurements left out because their date or value cannot be real. */
  skipped: number;
  /** Parts the file does not have. It can then be merged, but never replace what is here. */
  missing: (ListName | 'settings')[];
}
export type ReadBackup = ({ ok: true; from: number } & BackupFile) | { ok: false; error: string };

export function readBackup(input: unknown): ReadBackup {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: 'This is not a backup file.' };
  }
  let data = input as Json;
  const from = data.version;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 1) {
    return { ok: false, error: 'This file has no backup version.' };
  }
  if (from > SCHEMA_VERSION) {
    return { ok: false, error: `This backup is version ${from}. This app reads up to ${SCHEMA_VERSION}.` };
  }
  // Version 1 held only locked days, so it is never whole.
  const missing = ([...LISTS, 'settings'] as const).filter((part) =>
    from === 1 ? part !== 'lockedDays' : !Object.hasOwn(input, part),
  );
  if (from === 1 && !readGithealth(data)) return { ok: false, error: 'The locked days list is missing.' };
  // Before the steps below, which leave a library alone if one of its exercises is damaged.
  if (Array.isArray(data.exercises)) data = { ...data, exercises: mendRows('exercises', data.exercises) };
  for (let v = from; v < SCHEMA_VERSION; v++) data = MIGRATIONS[v](data);

  const backup = {
    ...emptyBackup(String(data.exportedAt ?? '')),
    ...data,
    version: SCHEMA_VERSION,
  } as Backup;
  for (const list of LISTS) {
    const rows: unknown = backup[list];
    if (!Array.isArray(rows)) return { ok: false, error: `"${list}" is not a list.` };
    const bad = badRow(rows as Json[]);
    if (bad) return { ok: false, error: `"${list}" has ${bad}.` };
    Object.assign(backup, { [list]: (rows as object[]).map(inUtc) });
  }
  if (typeof backup.settings !== 'object' || backup.settings === null) {
    return { ok: false, error: '"settings" is not readable.' };
  }
  if (backup.sessions.some(damagedSession)) {
    return { ok: false, error: 'A session in this file is damaged.' };
  }
  for (const list of LISTS) Object.assign(backup, { [list]: mendRows(list, backup[list]) });
  // One bad row must not keep the rest of a backup from coming back.
  const bodyweight = backup.bodyweight.filter((x) => isIsoDate(x.date) && isBodyValue(x.weightLb));
  const measurements = backup.measurements.filter((x) => isIsoDate(x.date) && isBodyValue(x.valueIn));
  const skipped =
    backup.bodyweight.length + backup.measurements.length - bodyweight.length - measurements.length;
  return {
    ok: true,
    backup: {
      ...backup,
      bodyweight,
      measurements,
      settings: mendSettings(cleanSettings(backup.settings as Json)),
    },
    from,
    skipped,
    missing,
  };
}

/** A file with no weigh-ins, or no measurements, leaves the ones that are here alone, also when it replaces. */
export const leavesAlone = (backup: Backup, list: ListName) =>
  (list === 'bodyweight' || list === 'measurements') && backup[list].every((r) => r.deletedAt);

interface Row {
  id: string;
  updatedAt?: string;
}

/** Newest version of each record wins. Records only on one side are kept. */
export function mergeRows<T extends Row>(
  mine: T[],
  theirs: T[],
): { write: T[]; added: number; updated: number } {
  const have = new Map(mine.map((r) => [r.id, r]));
  let added = 0;
  let updated = 0;
  const write = theirs.filter((r) => {
    const own = have.get(r.id);
    if (!own) added++;
    else if ((timeOf(r.updatedAt) || 0) > (timeOf(own.updatedAt) || 0)) updated++;
    else return false;
    return true;
  });
  return { write, added, updated };
}

import { SEED_EXERCISES, UNSORTED_ID } from './library';
import { MEASUREMENT_SITES, MUSCLES } from './types';
import { isBodyValue } from './units';

/**
 * Makes the records of a backup safe to draw. A value that is missing or of the wrong kind gets a safe one or is left
 * out, and everything else stays exactly as it is, so a file that is whole comes back unchanged.
 */

type Row = Record<string, unknown>;
interface Rule {
  ok: (value: unknown) => boolean;
  /** Used when the value is not ok. Undefined leaves the field out. */
  or?: unknown;
}
type Rules = Record<string, Rule>;

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown) => typeof value === 'string';
const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const isYesNo = (value: unknown) => typeof value === 'boolean';
const oneOf =
  (...values: unknown[]) =>
  (value: unknown) =>
    values.includes(value);
const optional = (ok: Rule['ok']): Rule => ({ ok: (value) => value === undefined || ok(value) });
const isUnit = oneOf('lb', 'kg');

function apply(row: Row, rules: Rules): Row {
  const out = { ...row };
  for (const [key, { ok, or }] of Object.entries(rules)) {
    if (ok(row[key])) continue;
    if (or === undefined) Reflect.deleteProperty(out, key);
    else out[key] = or;
  }
  return out;
}

/** The items of a list that are ok. */
const only = (list: unknown, ok: Rule['ok'], or: unknown = []) =>
  Array.isArray(list) ? list.filter(ok) : or;

const NEVER = new Date(0).toISOString();
const STAMPED: Rules = {
  createdAt: { ok: isText, or: NEVER },
  updatedAt: { ok: isText, or: NEVER },
  deletedAt: optional(isText),
};

const LOAD_KINDS = oneOf('external', 'perHand', 'stack', 'bodyweightPlus', 'distance');
const isMuscle = oneOf(...MUSCLES);
const SEEDS = new Map<unknown, Row>(SEED_EXERCISES.map((e) => [e.id, { ...e }]));

/** An exercise that is built in gets its own values back, another one the plainest there are. */
function mendExercise(row: Row): Row {
  const seed = SEEDS.get(row.id) ?? {};
  const lists: Row = {
    aliases: only(row.aliases, isText, seed.aliases ?? []),
    primaryMuscles: only(row.primaryMuscles, isMuscle, seed.primaryMuscles ?? []),
    secondaryMuscles: only(row.secondaryMuscles, isMuscle, seed.secondaryMuscles ?? []),
    variationTags: only(row.variationTags, isText, seed.variationTags ?? []),
  };
  for (const key of ['separateTags', 'parenAliases'])
    if (row[key] !== undefined) lists[key] = only(row[key], isText);
  return {
    ...apply(row, {
      ...STAMPED,
      name: { ok: isText, or: seed.name ?? row.id },
      equipment: { ok: isText, or: seed.equipment ?? 'other' },
      loadKind: { ok: LOAD_KINDS, or: seed.loadKind ?? 'external' },
      unilateral: { ok: isYesNo, or: seed.unilateral ?? false },
      defaultUnit: { ok: isUnit, or: seed.defaultUnit ?? 'lb' },
      loadIncrement: { ok: (n) => isNumber(n) && Number(n) > 0, or: seed.loadIncrement ?? 5 },
      archived: { ok: isYesNo, or: seed.archived ?? false },
      unitVaries: optional(isYesNo),
      stackMaxWeight: optional(isNumber),
    }),
    ...lists,
  };
}

const SET_RULES: Rules = {
  setType: { ok: oneOf('normal', 'warmup', 'drop', 'restPause', 'failedAttempt', 'amrap'), or: 'normal' },
  unit: optional(isUnit),
  incomplete: { ok: isYesNo, or: false },
  failed: { ok: isYesNo, or: false },
  note: optional(isText),
  rawText: optional(isText),
  deletedAt: optional(isText),
  ...Object.fromEntries(
    ['load', 'extraLoad', 'addedLoad', 'totalLoad', 'reps', 'repsLeft', 'assistedReps', 'distanceM'].map(
      (key) => [key, optional(isNumber)],
    ),
  ),
  ...Object.fromEntries(
    ['loadIsFullStack', 'extraLoadUnknown', 'perHand', 'ghost'].map((key) => [key, optional(isYesNo)]),
  ),
};

function mendReview(review: unknown): Row[] {
  if (!Array.isArray(review)) return [];
  return review
    .filter((f) => isRow(f) && isText(f.code))
    .map((f: Row) => {
      const flag = apply(f, {
        message: { ok: isText, or: '' },
        name: optional(isText),
        suggestUnit: optional(isUnit),
        suggestLoad: optional(isNumber),
        suggestSets: optional(isNumber),
      });
      if (f.suggestExerciseIds !== undefined) flag.suggestExerciseIds = only(f.suggestExerciseIds, isText);
      return flag;
    });
}

/** Gives the id back if it is one and not taken yet, otherwise a new one that is the same every time. */
function idIn(taken: Set<unknown>, id: unknown, other: string): string {
  const free = typeof id === 'string' && id.trim() && !taken.has(id) ? id : other;
  taken.add(free);
  return free;
}

function mendSession(session: Row): Row {
  const entryIds = new Set<unknown>();
  const setIds = new Set<unknown>();
  const entries = (session.entries as Row[]).map((entry, i) => ({
    ...apply(entry, {
      exerciseId: { ok: isText, or: UNSORTED_ID },
      order: { ok: isNumber, or: i },
      nameText: optional(isText),
      notes: optional(isText),
      deletedAt: optional(isText),
    }),
    id: idIn(entryIds, entry.id, `${String(session.id)}-${i}`),
    sets: (entry.sets as Row[]).map((set, j) => {
      const out: Row = {
        ...apply(set, { ...SET_RULES, order: { ok: isNumber, or: j } }),
        id: idIn(setIds, set.id, `${String(session.id)}-${i}-${j}`),
        tags: only(set.tags, isText),
      };
      if (set.review !== undefined) {
        const review = mendReview(set.review);
        if (review.length) out.review = review;
        else delete out.review;
      }
      if (Array.isArray(set.segments))
        out.segments = (set.segments as Row[]).map((p) =>
          apply(p, {
            load: { ok: isNumber, or: 0 },
            unit: { ok: isUnit, or: isUnit(set.unit) ? set.unit : 'lb' },
            reps: optional(isNumber),
          }),
        );
      return out;
    }),
  }));
  return {
    ...apply(session, {
      ...STAMPED,
      title: optional(isText),
      notes: optional(isText),
      startedAt: optional(isText),
      endedAt: optional(isText),
      bodyweightLbAtSession: optional(isBodyValue),
      source: { ok: oneOf('app', 'import'), or: 'import' },
      isPlaceholder: optional(isYesNo),
    }),
    entries,
  };
}

function mendMeasurement(row: Row): Row {
  const known = oneOf(...MEASUREMENT_SITES)(row.site);
  // A place this app does not know keeps its name.
  const note = isText(row.note) ? row.note : isText(row.site) ? row.site : undefined;
  return apply(known ? row : { ...row, site: 'other', note }, {
    ...STAMPED,
    note: optional(isText),
    flexed: optional(isYesNo),
    pumped: optional(isYesNo),
  });
}

const BY_LIST: Record<string, (row: Row) => Row> = {
  exercises: mendExercise,
  // The caller has checked that these hold lists of sets.
  sessions: mendSession,
  measurements: mendMeasurement,
  bodyweight: (row) => apply(row, { ...STAMPED, fasted: { ok: isYesNo, or: false }, note: optional(isText) }),
  templates: (row) => ({ ...apply(row, STAMPED), exerciseIds: only(row.exerciseIds, isText) }),
};

/** The rows of one list of a backup, safe to draw. Rows that are not records are left for the caller to refuse. */
export const mendRows = (list: string, rows: unknown[]): unknown[] =>
  BY_LIST[list] ? rows.map((row) => (isRow(row) ? BY_LIST[list](row) : row)) : rows;

const isMapOf = (ok: Rule['ok']) => (value: unknown) => isRow(value) && Object.values(value).every(ok);

/** Settings the screens and calculations use, without the values that are of the wrong kind. */
export function mendSettings(settings: Row): Row {
  const out = apply(settings, {
    gymRules: optional(isMapOf(isText)),
    chartExerciseId: optional(isText),
    fallbackBodyweightLb: optional(isBodyValue),
    lastBackupAt: optional(isText),
  });
  if (isRow(out.weeklySetTargets))
    out.weeklySetTargets = Object.fromEntries(
      Object.entries(out.weeklySetTargets).filter(([, target]) => isNumber(target)),
    );
  return out;
}

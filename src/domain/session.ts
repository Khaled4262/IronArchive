import type { Exercise, ExerciseEntry, ReviewCode, Session, SetEntry } from './types';

/** Open questions that make the numbers themselves unreliable. */
const BLOCKING: ReviewCode[] = ['exercise', 'unit', 'perHand', 'setCount', 'reps', 'load', 'addedLoad'];

export const isOpen = (set: SetEntry) => Boolean(set.review?.some((f) => BLOCKING.includes(f.code)));

/** The weight did not go up. Kept as a note, and in no count. */
export const isFailed = (set: SetEntry) => set.failed || set.setType === 'failedAttempt';

/** Without soft-deleted entries and sets. */
export function withoutDeleted(session: Session): Session {
  return {
    ...session,
    entries: session.entries
      .filter((e) => !e.deletedAt)
      .map((e) => ({ ...e, sets: e.sets.filter((s) => !s.deletedAt) })),
  };
}

/** Only what was actually done: no deleted rows and no unconfirmed prefilled sets. */
export function logged(session: Session): Session {
  const view = withoutDeleted(session);
  return {
    ...view,
    entries: view.entries
      .map((e) => ({ ...e, sets: e.sets.filter((s) => !s.ghost) }))
      .filter((e) => e.sets.length > 0),
  };
}

export const isWorkout = (session: Session) =>
  Boolean(session.isPlaceholder) || session.entries.some((e) => e.sets.some((s) => s.setType !== 'warmup'));

export const byDate = (a: Session, b: Session) =>
  a.date.localeCompare(b.date) ||
  (a.startedAt ?? '').localeCompare(b.startedAt ?? '') ||
  a.createdAt.localeCompare(b.createdAt) ||
  a.id.localeCompare(b.id);

/** Only the failed sets, newest day first. */
export const failedSets = (sessions: Session[]): Session[] =>
  sessions
    .map((s) => ({
      ...s,
      entries: s.entries
        .map((e) => ({ ...e, sets: e.sets.filter(isFailed) }))
        .filter((e) => e.sets.length > 0),
    }))
    .filter((s) => s.entries.length > 0)
    .sort((a, b) => byDate(b, a));

const SET_FIELDS = [
  'setType',
  'load',
  'unit',
  'loadIsFullStack',
  'extraLoad',
  'extraLoadUnknown',
  'perHand',
  'addedLoad',
  'reps',
  'repsLeft',
  'assistedReps',
  'distanceM',
  'totalLoad',
  'segments',
  'incomplete',
  'failed',
  'note',
] as const satisfies (keyof SetEntry)[];

/** The facts of a set, without ids, order, raw text or open questions. */
export function setFacts(set: SetEntry): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of SET_FIELDS) {
    const value = set[field];
    if (value !== undefined && value !== false && value !== '') out[field] = value;
  }
  if (set.tags.length) out.tags = [...set.tags].sort();
  return out;
}

export interface SessionFacts {
  date: string;
  title?: string;
  notes?: string;
  bodyweight?: number;
  placeholder: boolean;
  entries: { exerciseId: string; nameText?: string; notes?: string; sets: Record<string, unknown>[] }[];
}

/** Comparable content of a session. Neighbouring entries of one exercise count as one. */
export function sessionFacts(session: Session): SessionFacts {
  const entries: SessionFacts['entries'] = [];
  for (const e of logged(session).entries) {
    const sets = e.sets.map(setFacts);
    const last = entries.at(-1);
    if (last && last.exerciseId === e.exerciseId && last.nameText === e.nameText && !last.notes) {
      last.sets.push(...sets);
      if (e.notes) last.notes = e.notes;
    } else {
      entries.push({
        exerciseId: e.exerciseId,
        ...(e.nameText && { nameText: e.nameText }),
        ...(e.notes && { notes: e.notes }),
        sets,
      });
    }
  }
  return {
    date: session.date,
    ...(session.title && { title: session.title }),
    ...(session.notes && { notes: session.notes }),
    ...(session.bodyweightLbAtSession !== undefined && { bodyweight: session.bodyweightLbAtSession }),
    placeholder: Boolean(session.isPlaceholder),
    entries,
  };
}

/** PR pool: same exercise, and same handle or stance where the exercise keeps those apart. */
export function variantKey(exercise: Exercise | undefined, entry: ExerciseEntry, set: SetEntry): string {
  const apart = set.tags.filter((t) => exercise?.separateTags?.includes(t)).sort();
  return [entry.exerciseId, ...apart].join('|');
}

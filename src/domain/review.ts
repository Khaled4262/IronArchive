import { UNSORTED_ID } from './library';
import { nameKey } from './names';
import { parseLedger } from './parse';
import { prune } from './prune';
import type { Exercise, ExerciseEntry, ReviewCode, ReviewFlag, Session, SetEntry, Unit } from './types';

export interface OpenItem {
  session: Session;
  entry: ExerciseEntry;
  set: SetEntry;
  flag: ReviewFlag;
}

/** Open sets that share one answer, such as "these six are in kg". */
export interface Question {
  key: string;
  code: ReviewCode;
  title: string;
  detail: string;
  exerciseId: string;
  items: OpenItem[];
  suggestUnit?: Unit;
  suggestExerciseIds?: string[];
  suggestSets: boolean;
  name?: string;
  perHandName?: boolean;
}

export type Answer =
  | { kind: 'accept' }
  | { kind: 'unit'; unit: Unit }
  | { kind: 'exercise'; exerciseId: string }
  | { kind: 'stack'; weight: number }
  | { kind: 'sets' };

const ORDER: ReviewCode[] = ['exercise', 'unit', 'stackWeight', 'leftRight', 'setCount'];

/** Collects the open flags of many sessions into as few questions as possible. */
export function collectQuestions(sessions: Session[], exercises: Map<string, Exercise>): Question[] {
  const groups = new Map<string, Question>();
  for (const session of sessions) {
    for (const entry of session.entries) {
      for (const set of entry.sets) {
        for (const flag of set.review ?? []) {
          if (flag.dismissed) continue;
          const key = groupKey(flag, entry, set);
          const found = groups.get(key);
          if (found) {
            found.items.push({ session, entry, set, flag });
            continue;
          }
          groups.set(key, {
            key,
            code: flag.code,
            title: '',
            detail: '',
            exerciseId: entry.exerciseId,
            items: [{ session, entry, set, flag }],
            suggestUnit: flag.suggestUnit,
            suggestExerciseIds: flag.suggestExerciseIds,
            suggestSets: Boolean(flag.suggestSets),
            name: flag.name,
            perHandName: flag.perHandName,
          });
        }
      }
    }
  }
  const rank = (q: Question) => (ORDER.includes(q.code) ? ORDER.indexOf(q.code) : ORDER.length);
  const all = [...groups.values()].sort((a, b) => rank(a) - rank(b) || b.items.length - a.items.length);
  for (const q of all) describe(q, exercises.get(q.exerciseId)?.name ?? 'Unknown');
  return all;
}

function groupKey(flag: ReviewFlag, entry: ExerciseEntry, set: SetEntry): string {
  switch (flag.code) {
    case 'exercise':
      return `exercise|${nameKey(flag.name ?? '')}|${entry.exerciseId}`;
    case 'unit':
      return `unit|${entry.exerciseId}|${set.unit}|${flag.suggestUnit ?? ''}`;
    case 'stackWeight':
      return `stackWeight|${entry.exerciseId}`;
    case 'leftRight':
      return 'leftRight';
    case 'setCount':
      return `setCount|${Boolean(flag.suggestSets)}`;
    default:
      return `${flag.code}|${set.id}`;
  }
}

function describe(q: Question, exercise: string) {
  const first = q.items[0];
  switch (q.code) {
    case 'exercise':
      q.title = first.flag.message;
      q.detail = '';
      break;
    case 'unit': {
      const unit = first.set.unit;
      q.title = `${exercise}: ${unit} or ${unit === 'lb' ? 'kg' : 'lb'}?`;
      q.detail = `No unit written, read as ${unit}.`;
      break;
    }
    case 'stackWeight':
      q.title = `${exercise}: how much is the full stack?`;
      q.detail = 'Written as "stack", so there is no load yet.';
      break;
    case 'leftRight':
      q.title = 'Left and right reps';
      q.detail = `"88 RL" is read as 8 each side, and "6-5 RL" as 6 right, 5 left.`;
      break;
    case 'setCount':
      q.title = q.suggestSets ? 'Sets or reps?' : 'Sets with no numbers';
      q.detail = q.suggestSets
        ? 'Lines like "Hack squat x2" with no weight, read as reps.'
        : 'Lines like "3x calves", stored empty.';
      break;
    default:
      q.title = exercise;
      q.detail = first.flag.message;
  }
}

export function clearFlags(set: SetEntry, codes: ReviewCode[]): void {
  if (!set.review) return;
  set.review = set.review.filter((f) => !codes.includes(f.code));
  if (!set.review.length) delete set.review;
}

/** Takes a question off the list, or puts it back. What the sets hold stays as it was read. */
export function dismissInSession(session: Session, q: Question, dismissed: boolean): void {
  const ids = new Set(q.items.map((i) => i.set.id));
  for (const set of session.entries.flatMap((e) => e.sets)) {
    if (!ids.has(set.id)) continue;
    for (const flag of set.review ?? []) {
      if (flag.code !== q.code) continue;
      if (dismissed) flag.dismissed = true;
      else delete flag.dismissed;
    }
  }
}

const CLEARED_BY: Partial<Record<keyof SetEntry, ReviewCode[]>> = {
  load: ['load', 'perHand', 'unit', 'leftover', 'stackWeight', 'addedLoad'],
  addedLoad: ['addedLoad', 'unit', 'leftover'],
  totalLoad: ['unit', 'leftover'],
  unit: ['unit'],
  reps: ['reps', 'setCount', 'leftover', 'failedReps'],
  repsLeft: ['leftRight'],
  extraLoad: ['extraLoad'],
  segments: ['drop', 'cluster', 'leftover'],
};

/** Applies a hand edit: settles the questions it answers and works out if the set is complete. */
export function editSet(set: SetEntry, change: Partial<SetEntry>, exercise: Exercise | undefined): void {
  Object.assign(set, change);
  if (change.extraLoad !== undefined) delete set.extraLoadUnknown;
  prune(set);
  for (const field of Object.keys(change) as (keyof SetEntry)[]) clearFlags(set, CLEARED_BY[field] ?? []);
  set.incomplete = isIncomplete(set, exercise);
}

export function isIncomplete(set: SetEntry, exercise: Exercise | undefined): boolean {
  if (exercise?.loadKind === 'distance') return set.totalLoad === undefined || set.distanceM === undefined;
  const noLoad = exercise?.loadKind !== 'bodyweightPlus' && set.load === undefined && !set.loadIsFullStack;
  return noLoad || set.reps === undefined || Boolean(set.extraLoadUnknown);
}

/** Reads a stored set's original text again as the given exercise, keeping its id and place. */
export function rereadAs(
  set: SetEntry,
  exerciseId: string,
  exercises: Exercise[],
  known: Record<string, number[]>,
): SetEntry {
  if (!set.rawText) return { ...set };
  const { sessions } = parseLedger(`2026-01-01\n${set.rawText}`, {
    exercises,
    knownLoads: known,
    overrides: { 2: { exerciseId } },
  });
  const fresh = sessions[0]?.entries[0]?.sets[0];
  return fresh ? { ...fresh, id: set.id, order: set.order, rawText: set.rawText } : { ...set };
}

/** Answers a question on stored sessions. Changes only the sets it covers. */
export function answerInSession(
  session: Session,
  q: Question,
  answer: Answer,
  exercises: Exercise[],
  known: Record<string, number[]>,
  newId: () => string,
): void {
  const ids = new Set(q.items.map((i) => i.set.id));
  for (const entry of [...session.entries]) {
    if (!entry.sets.some((s) => ids.has(s.id))) continue;
    entry.sets = entry.sets.flatMap((set) => {
      if (!ids.has(set.id)) return [set];
      switch (answer.kind) {
        case 'unit':
          set.unit = answer.unit;
          break;
        case 'exercise':
          return [rereadAs(set, answer.exerciseId, exercises, known)];
        case 'sets': {
          const count = set.review?.find((f) => f.code === 'setCount')?.suggestSets ?? 1;
          const { reps: _reps, review: _review, ...empty } = set;
          return Array.from({ length: count }, (_, i) => ({
            ...empty,
            incomplete: true,
            id: i ? newId() : set.id,
          }));
        }
      }
      clearFlags(set, [q.code]);
      return [set];
    });
    entry.sets.forEach((s, i) => (s.order = i));
    if (answer.kind === 'exercise') {
      const rest = entry.sets.filter((s) => !ids.has(s.id));
      if (rest.length && answer.exerciseId !== entry.exerciseId) {
        const moved = entry.sets.filter((s) => ids.has(s.id));
        entry.sets = rest;
        session.entries.splice(session.entries.indexOf(entry) + 1, 0, {
          id: newId(),
          exerciseId: answer.exerciseId,
          order: 0,
          sets: moved,
        });
      } else {
        entry.exerciseId = answer.exerciseId;
        if (answer.exerciseId !== UNSORTED_ID) delete entry.nameText;
      }
    }
  }
  session.entries.forEach((e, i) => (e.order = i));
}

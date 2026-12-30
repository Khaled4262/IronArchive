import { daysBetween } from './dates';
import type { BodyweightEntry, Exercise, Session, SetEntry } from './types';
import { isBodyValue, toLb } from './units';
import { isFailed, isOpen } from './session';

/** A weigh-in this many days before or after a session still counts for it. */
const NEAR_DAYS = 3;

/** The weigh-in of that day, else the closest one near it, else the session's own snapshot, else the setting. */
export function bodyweightOn(
  date: string,
  weighIns: BodyweightEntry[],
  session?: Session,
  fallback?: number,
): number | undefined {
  let best: BodyweightEntry | undefined;
  let away = NEAR_DAYS;
  for (const w of weighIns) {
    const days = Math.abs(daysBetween(w.date, date));
    if (w.deletedAt || days > away) continue;
    // Two that are equally close: the earlier day, and the last one of that day.
    if (
      best &&
      days === away &&
      (w.date > best.date || (w.date === best.date && w.createdAt <= best.createdAt))
    )
      continue;
    best = w;
    away = days;
  }
  const written = session?.bodyweightLbAtSession;
  return best?.weightLb ?? (isBodyValue(written) ? written : fallback);
}

/**
 * The number on the bar, stack or belt in lb. Dumbbells are per hand and pull-ups and dips are the
 * added weight only, so a PR at +90 stays a PR while bodyweight drops.
 */
export function workingLoadLb(set: SetEntry, exercise: Exercise | undefined): number | undefined {
  const unit = set.unit ?? exercise?.defaultUnit ?? 'lb';
  switch (exercise?.loadKind) {
    case 'bodyweightPlus':
      return toLb(set.addedLoad ?? 0, unit);
    case 'distance':
      return set.totalLoad === undefined ? undefined : toLb(set.totalLoad, unit);
    default: {
      if (set.extraLoadUnknown) return undefined;
      const extra = toLb(set.extraLoad ?? 0, unit);
      if (set.load !== undefined) return toLb(set.load, unit) + extra;
      if (set.loadIsFullStack && exercise?.stackMaxWeight !== undefined) {
        return toLb(exercise.stackMaxWeight, exercise.defaultUnit) + extra;
      }
      return undefined;
    }
  }
}

/** Load that actually moves, for e1RM. Pull-ups and dips include bodyweight. */
export function movedLoadLb(set: SetEntry, exercise: Exercise | undefined, bodyweight?: number) {
  const working = workingLoadLb(set, exercise);
  if (exercise?.loadKind !== 'bodyweightPlus') return working;
  return bodyweight === undefined || working === undefined ? undefined : bodyweight + working;
}

/** Reps that count on both sides: the weaker side of a left/right set. */
export const countedReps = (set: SetEntry) =>
  set.reps === undefined ? undefined : Math.min(set.reps, set.repsLeft ?? set.reps);

export function epley(weight: number, reps: number): number | undefined {
  if (reps < 1 || reps > 12) return undefined;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

export function setE1rm(set: SetEntry, exercise: Exercise | undefined, bodyweight?: number) {
  if (exercise?.loadKind === 'distance') return undefined;
  const load = movedLoadLb(set, exercise, bodyweight);
  const reps = countedReps(set);
  return load === undefined || reps === undefined || load <= 0 ? undefined : epley(load, reps);
}

/** Finished, readable, and not a warmup: allowed to count toward PRs. */
export const isScored = (set: SetEntry) =>
  !set.ghost && !set.incomplete && !isFailed(set) && set.setType !== 'warmup' && !isOpen(set);

/** "x8" with one arm or leg is eight reps on each side. */
const sidesOf = (exercise: Exercise | undefined) => (exercise?.unilateral ? 2 : 1);

/** Every rep done: both sides, and the drops after a set. */
export function setReps(set: SetEntry, exercise?: Exercise): number {
  if (set.incomplete || isFailed(set) || set.ghost || isOpen(set)) return 0;
  const sides = sidesOf(exercise);
  const own = set.repsLeft === undefined ? (set.reps ?? 0) * sides : (set.reps ?? 0) + set.repsLeft;
  return own + sides * (set.segments ?? []).reduce((n, p) => n + (p.reps ?? 0), 0);
}

/** Load times reps in lb. Undefined when the load or bodyweight is not known. */
export function setVolumeLb(set: SetEntry, exercise: Exercise | undefined, bodyweight?: number) {
  if (set.incomplete || isFailed(set) || set.ghost || isOpen(set) || exercise?.loadKind === 'distance')
    return undefined;
  const load = movedLoadLb(set, exercise, bodyweight);
  if (load === undefined || set.reps === undefined) return undefined;
  // Each side moves the weight once per rep: two dumbbells, or one arm or leg after the other.
  const both = exercise?.loadKind === 'perHand' || set.perHand ? 2 : sidesOf(exercise);
  let total = load * (set.repsLeft === undefined ? both * set.reps : set.reps + set.repsLeft);
  for (const piece of set.segments ?? []) {
    const own = toLb(piece.load, piece.unit);
    const moved = exercise?.loadKind === 'bodyweightPlus' ? (bodyweight ?? 0) + own : own;
    total += moved * both * (piece.reps ?? 0);
  }
  return total;
}

export interface StrengthContext {
  exercises: Map<string, Exercise>;
  weighIns: BodyweightEntry[];
  fallbackBodyweightLb?: number;
}

export function sessionVolumeLb(session: Session, ctx: StrengthContext, exerciseId?: string): number {
  const bodyweight = bodyweightOn(session.date, ctx.weighIns, session, ctx.fallbackBodyweightLb);
  let total = 0;
  for (const e of session.entries) {
    if (exerciseId && e.exerciseId !== exerciseId) continue;
    for (const s of e.sets) total += setVolumeLb(s, ctx.exercises.get(e.exerciseId), bodyweight) ?? 0;
  }
  return total;
}

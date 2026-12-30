import { isIncomplete } from './review';
import { prune } from './prune';
import type { Exercise, SetEntry } from './types';
import { workingLoadLb } from './strength';

/** Heaviest completed set, then most reps. */
export function bestSet(sets: SetEntry[], exercise: Exercise | undefined): SetEntry | undefined {
  const done = sets.filter((s) => !s.failed && !s.incomplete && s.setType !== 'warmup');
  const load = (s: SetEntry) => workingLoadLb(s, exercise) ?? -Infinity;
  return done.reduce<SetEntry | undefined>((best, s) => {
    if (!best) return s;
    const gap = load(s) - load(best);
    return gap > 0 || (gap === 0 && (s.reps ?? 0) > (best.reps ?? 0)) ? s : best;
  }, undefined);
}

export function blankSet(exercise: Exercise | undefined, id: string, order: number): SetEntry {
  return prune({
    id,
    order,
    setType: 'normal' as const,
    unit: exercise?.defaultUnit,
    perHand: exercise?.loadKind === 'perHand' || undefined,
    distanceM: exercise?.loadKind === 'distance' ? 37 : undefined,
    incomplete: true,
    failed: false,
    tags: [],
  });
}

/** Same values, without what was specific to that one set. */
export function copySet(set: SetEntry, id: string, order: number): SetEntry {
  const {
    rawText: _raw,
    review: _review,
    note: _note,
    assistedReps: _help,
    ghost: _ghost,
    ...kept
  } = structuredClone(set);
  return { ...kept, id, order };
}

/** Moves the typed numbers to the fields the other exercise uses. */
export function retarget(set: SetEntry, to: Exercise): void {
  const load = set.load ?? set.addedLoad ?? set.totalLoad;
  delete set.load;
  delete set.addedLoad;
  delete set.totalLoad;
  if (to.loadKind === 'bodyweightPlus') set.addedLoad = load;
  else if (to.loadKind === 'distance') set.totalLoad = load;
  else set.load = load;
  if (to.loadKind !== 'stack') delete set.loadIsFullStack;
  if (to.loadKind === 'perHand') set.perHand = true;
  else delete set.perHand;
  set.review = set.review?.filter((f) => f.code !== 'exercise');
  if (!set.review?.length) delete set.review;
  prune(set);
  set.incomplete = isIncomplete(set, to);
}

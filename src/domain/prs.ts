import { UNSORTED_ID } from './library';
import { byDate, variantKey } from './session';
import { countedReps, isScored, workingLoadLb } from './strength';
import type { Exercise, Session } from './types';

/** A top set heavier than every earlier one of the same exercise. */
export interface Pr {
  sessionId: string;
  /** Exercise plus the tags that keep it apart, such as "cuff". */
  variant: string;
  setId: string;
}

/**
 * Walks history in date order. The first session of an exercise has nothing to beat, so it is where PRs start from.
 * Always rebuilt in full, so an edit to an old set moves every later PR.
 */
export function findPrs(sessions: Session[], exercises: Map<string, Exercise>): Pr[] {
  const best = new Map<string, number>();
  const prs: Pr[] = [];
  for (const session of [...sessions].sort(byDate)) {
    const tops = new Map<string, { setId: string; load: number; reps: number }>();
    for (const entry of session.entries) {
      const exercise = exercises.get(entry.exerciseId);
      if (!exercise || exercise.id === UNSORTED_ID) continue;
      for (const set of entry.sets) {
        if (!isScored(set)) continue;
        const load = workingLoadLb(set, exercise);
        const reps = exercise.loadKind === 'distance' ? set.distanceM : countedReps(set);
        if (load === undefined || reps === undefined || reps < 1) continue;
        const key = variantKey(exercise, entry, set);
        const top = tops.get(key);
        if (!top || load > top.load || (load === top.load && reps > top.reps))
          tops.set(key, { setId: set.id, load, reps });
      }
    }
    for (const [variant, { setId, load }] of tops) {
      const before = best.get(variant);
      if (before !== undefined && load > before + 0.005) prs.push({ sessionId: session.id, variant, setId });
      best.set(variant, Math.max(before ?? load, load));
    }
  }
  return prs;
}

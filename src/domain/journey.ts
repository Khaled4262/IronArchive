import { isScored, workingLoadLb } from './strength';
import type { Exercise, Session } from './types';

/** The weights to work toward, in lb. Which ones are done is read from the sets. */
export const JOURNEY: { exerciseId: string; targetsLb: number[] }[] = [
  { exerciseId: 'ex_flat_barbell_bench', targetsLb: [225, 315, 405] },
  { exerciseId: 'ex_deadlift', targetsLb: [440, 550, 660] },
];

/** The heaviest weight lifted for at least one full rep. */
export function heaviestLb(sessions: Session[], exercise: Exercise): number {
  let best = 0;
  for (const s of sessions)
    for (const e of s.entries)
      if (e.exerciseId === exercise.id)
        for (const set of e.sets)
          if (isScored(set) && (set.reps ?? 0) >= 1) best = Math.max(best, workingLoadLb(set, exercise) ?? 0);
  return best;
}

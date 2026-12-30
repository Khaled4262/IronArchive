import { addDays } from './dates';
import { isFailed, isOpen } from './session';
import { MUSCLE_GROUPS, type Exercise, type Muscle, type Session, type SetEntry } from './types';

/** The muscles of Sets this year, in the order of gym.md. */
export const LISTED_MUSCLES = {
  Quads: ['quads'],
  Hamstrings: ['hamstrings'],
  'Upper back': ['back', 'upperTraps'],
  Lats: ['lats'],
  Chest: ['chest'],
  'Front delts': ['frontDelt'],
  'Side delts': ['sideDelt'],
  'Rear delts': ['rearDelt'],
  Triceps: ['triceps'],
  Biceps: ['biceps'],
  Forearms: ['forearms'],
  Core: ['abs'],
  'Lower back': ['lowerBack'],
} as const satisfies Record<string, readonly Muscle[]>;
export type ListedMuscle = keyof typeof LISTED_MUSCLES;

export const isHardSet = (set: SetEntry) =>
  !set.ghost &&
  !isFailed(set) &&
  set.setType !== 'warmup' &&
  !isOpen(set) &&
  ((set.reps ?? 0) >= 1 || (set.distanceM ?? 0) > 0);

/** A main muscle gets the whole set, an assisting one half. */
const muscleShare = (exercise: Exercise, muscle: Muscle) =>
  exercise.primaryMuscles.includes(muscle) ? 1 : exercise.secondaryMuscles.includes(muscle) ? 0.5 : 0;

/** One set of leg press trains quads and glutes but is still one set for legs. */
const groupShare = (exercise: Exercise, members: readonly Muscle[]) =>
  Math.max(...members.map((m) => muscleShare(exercise, m)));

interface SetVolume<G extends string> {
  groups: Record<G, number>;
  /** Sets credited to each group, by exercise. */
  byExercise: Record<G, Record<string, number>>;
}

/** Sets per group of muscles, from one date to another, both included. */
export function setsPer<G extends string>(
  members: Record<G, readonly Muscle[]>,
  sessions: Session[],
  exercises: Map<string, Exercise>,
  from: string,
  to: string,
): SetVolume<G> {
  const names = Object.keys(members) as G[];
  const zero = <T>(make: () => T) => Object.fromEntries(names.map((g) => [g, make()])) as Record<G, T>;
  const out: SetVolume<G> = {
    groups: zero(() => 0),
    byExercise: zero(() => ({}) as Record<string, number>),
  };
  for (const session of sessions) {
    if (session.date < from || session.date > to) continue;
    for (const entry of session.entries) {
      const exercise = exercises.get(entry.exerciseId);
      if (!exercise) continue;
      const hard = entry.sets.filter(isHardSet).length;
      if (!hard) continue;
      for (const group of names) {
        const share = groupShare(exercise, members[group]) * hard;
        if (!share) continue;
        out.groups[group] += share;
        const own: Record<string, number> = out.byExercise[group];
        own[exercise.id] = (own[exercise.id] ?? 0) + share;
      }
    }
  }
  return out;
}

/** The sets of the last seven days, today included, for the groups that have a weekly goal. */
export const weekVolume = (sessions: Session[], exercises: Map<string, Exercise>, today: string) =>
  setsPer(MUSCLE_GROUPS, sessions, exercises, addDays(today, -6), today);

import { SLOT_MUSCLE, type Slot } from './days';
import { EQUIPMENT_WORDS, nameKey, tokens } from './names';
import type { Equipment, Exercise, LoadKind, Muscle, Unit } from './types';

/** The exercise that goes by this name, other than `exceptId`. */
export const nameOwner = (library: Exercise[], name: string, exceptId?: string) =>
  library.find((e) => e.id !== exceptId && [e.name, ...e.aliases].some((n) => nameKey(n) === nameKey(name)));

/** The load a new exercise most likely has, from the words in its name. */
export function likelyLoad(name: string): LoadKind {
  const words = tokens(name);
  return words.includes('dumbbell') ? 'perHand' : words.includes('cable') ? 'stack' : 'external';
}

export function newExercise(
  id: string,
  at: string,
  { name, loadKind, defaultUnit, slot }: { name: string; loadKind: LoadKind; defaultUnit: Unit; slot?: Slot },
): Exercise {
  const words = tokens(name);
  return {
    id,
    createdAt: at,
    updatedAt: at,
    name: name.trim(),
    aliases: [],
    equipment: (EQUIPMENT_WORDS.find((w) => words.includes(w)) ?? 'other') as Equipment,
    loadKind,
    unilateral: words.includes('single'),
    defaultUnit,
    loadIncrement: 5,
    primaryMuscles: slot ? [SLOT_MUSCLE[slot]] : [],
    secondaryMuscles: [],
    variationTags: [],
    archived: false,
  };
}

/** The old name stays as another name, so old text still finds the exercise. */
export const renamed = (e: Exercise, name: string): Pick<Exercise, 'name' | 'aliases'> => ({
  name: name.trim(),
  aliases: [...new Set([...e.aliases, e.name])],
});

export type MuscleRole = 'none' | 'secondary' | 'primary';

export const roleOf = (e: Exercise, muscle: Muscle): MuscleRole =>
  e.primaryMuscles.includes(muscle) ? 'primary' : e.secondaryMuscles.includes(muscle) ? 'secondary' : 'none';

export const withRole = (
  e: Exercise,
  muscle: Muscle,
  role: MuscleRole,
): Pick<Exercise, 'primaryMuscles' | 'secondaryMuscles'> => ({
  primaryMuscles: [...e.primaryMuscles.filter((m) => m !== muscle), ...(role === 'primary' ? [muscle] : [])],
  secondaryMuscles: [
    ...e.secondaryMuscles.filter((m) => m !== muscle),
    ...(role === 'secondary' ? [muscle] : []),
  ],
});

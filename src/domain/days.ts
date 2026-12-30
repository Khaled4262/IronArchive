import type { Exercise, Muscle, Session } from './types';

export type Slot =
  'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hams' | 'innerThigh' | 'calves';
export type DayId = 'chestBack' | 'shouldersArms' | 'legs';

export interface Day {
  id: DayId;
  name: string;
  /** What is trained on it. */
  slots: Slot[];
  title: RegExp;
}

export const SLOT_NAMES: Record<Slot, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulder',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quads: 'Quad',
  hams: 'Hamstring',
  innerThigh: 'Inner thigh',
  calves: 'Calves',
};

export const DAYS: Day[] = [
  {
    id: 'chestBack',
    name: 'Chest & Back',
    slots: ['chest', 'back'],
    title: /\b(chest|back)\b/i,
  },
  {
    id: 'shouldersArms',
    name: 'Shoulder & Arms',
    slots: ['shoulders', 'biceps', 'triceps'],
    title: /\b(shoulders?|arms?)\b/i,
  },
  {
    id: 'legs',
    name: 'Legs',
    slots: ['quads', 'hams', 'innerThigh', 'calves'],
    title: /\blegs?\b/i,
  },
];

const SLOT_OF: Partial<Record<Muscle, Slot>> = {
  chest: 'chest',
  back: 'back',
  lats: 'back',
  upperTraps: 'back',
  lowerBack: 'back',
  frontDelt: 'shoulders',
  sideDelt: 'shoulders',
  rearDelt: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  quads: 'quads',
  glutes: 'quads',
  hamstrings: 'hams',
  adductors: 'innerThigh',
  calves: 'calves',
};

/** The muscle a new exercise gets when it is made from a slot. */
export const SLOT_MUSCLE: Record<Slot, Muscle> = {
  chest: 'chest',
  back: 'back',
  shoulders: 'frontDelt',
  biceps: 'biceps',
  triceps: 'triceps',
  quads: 'quads',
  hams: 'hamstrings',
  innerThigh: 'adductors',
  calves: 'calves',
};

/** The first main muscle decides the slot, so dips are chest and a deadlift is hamstrings. */
export const slotOf = (exercise: Exercise | undefined): Slot | undefined =>
  exercise?.primaryMuscles.length ? SLOT_OF[exercise.primaryMuscles[0]] : undefined;

/** Read from the title if it names one day, otherwise from what most of the exercises train. */
export function dayOf(session: Session, exercises: Map<string, Exercise>): Day | undefined {
  const named = session.title ? DAYS.filter((d) => d.title.test(session.title!)) : [];
  if (named.length === 1) return named[0];
  const slots = session.entries.flatMap((e) => slotOf(exercises.get(e.exerciseId)) ?? []);
  return DAYS.find((d) => {
    const mine = slots.filter((s) => d.slots.includes(s)).length;
    return mine > 0 && mine * 2 > slots.length;
  });
}

export const sessionName = (session: Session, exercises: Map<string, Exercise>) =>
  session.title ?? dayOf(session, exercises)?.name ?? (session.isPlaceholder ? 'Not logged' : 'Mixed');

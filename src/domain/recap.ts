import { isFailed, isWorkout } from './session';
import { bodyweightOn, isScored, setReps, setVolumeLb, workingLoadLb } from './strength';
import type { BodyweightEntry, Exercise, Session, SetEntry } from './types';

interface TopSet {
  exerciseId: string;
  set: SetEntry;
  loadLb: number;
  date: string;
}
interface Recap {
  logged: number;
  placeholders: number;
  perMonth: { logged: number; placeholders: number }[];
  sets: number;
  reps: number;
  volumeLb: number;
  /** Most sets first. */
  favorites: { exerciseId: string; sets: number; sessions: number }[];
  /** The top set of each exercise, most weight first. */
  heaviest: TopSet[];
}

const heavierFirst = (a: TopSet, b: TopSet) =>
  b.loadLb - a.loadLb || (b.set.reps ?? 0) - (a.set.reps ?? 0) || a.date.localeCompare(b.date);

export function yearRecap(
  year: number,
  data: {
    sessions: Session[];
    exercises: Map<string, Exercise>;
    weighIns: BodyweightEntry[];
    fallbackBodyweightLb?: number;
  },
): Recap {
  const sessions = data.sessions.filter((s) => !s.deletedAt && s.date.startsWith(`${year}-`) && isWorkout(s));
  const perMonth = Array.from({ length: 12 }, () => ({ logged: 0, placeholders: 0 }));
  const trained = new Map<string, { sets: number; sessions: Set<string> }>();
  const best = new Map<string, TopSet>();
  let sets = 0;
  let reps = 0;
  let volumeLb = 0;

  for (const s of sessions) {
    perMonth[Number(s.date.slice(5, 7)) - 1][s.isPlaceholder ? 'placeholders' : 'logged']++;
    const bodyweight = bodyweightOn(s.date, data.weighIns, s, data.fallbackBodyweightLb);
    for (const { exerciseId, sets: all } of s.entries) {
      const own = all.filter((set) => !isFailed(set));
      if (!own.length) continue;
      const exercise = data.exercises.get(exerciseId);
      const tally = trained.get(exerciseId) ?? { sets: 0, sessions: new Set() };
      tally.sets += own.length;
      tally.sessions.add(s.id);
      trained.set(exerciseId, tally);
      sets += own.length;
      for (const set of own) {
        reps += setReps(set, exercise);
        volumeLb += setVolumeLb(set, exercise, bodyweight) ?? 0;
        // A carry has a distance and no reps, so it is not on the list.
        const loadLb = isScored(set) && (set.reps ?? 0) >= 1 ? workingLoadLb(set, exercise) : undefined;
        if (!loadLb) continue;
        const top = { exerciseId, set, loadLb, date: s.date };
        const was = best.get(exerciseId);
        if (!was || heavierFirst(top, was) < 0) best.set(exerciseId, top);
      }
    }
  }
  const placeholders = sessions.filter((s) => s.isPlaceholder).length;
  return {
    logged: sessions.length - placeholders,
    placeholders,
    perMonth,
    sets,
    reps,
    volumeLb,
    favorites: [...trained]
      .map(([exerciseId, t]) => ({ exerciseId, sets: t.sets, sessions: t.sessions.size }))
      .sort((a, b) => b.sets - a.sets || b.sessions - a.sessions),
    heaviest: [...best.values()].sort(heavierFirst),
  };
}

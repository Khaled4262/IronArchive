import { emptyBackup, type Backup } from './backup';
import { applyPlan, learnStacks, planImport } from './importPlan';
import { DEFAULT_SETTINGS, SEED_EXERCISES } from './library';
import { parseLedger, type ParseResult } from './parse';
import type { Goal, Stamped, Template } from './types';

export interface PersonalData {
  weighIns: { date: string; weightLb: number }[];
  goals: Omit<Goal, keyof Stamped>[];
  templates: { name: string; fromDates: string[] }[];
}

/** Builds a backup file from the ledger. Ids are stable, so building it twice gives the same records. */
export function buildSeed(
  ledger: string,
  personal: PersonalData,
  at: string,
): { backup: Backup; result: ParseResult } {
  const result = parseLedger(ledger, { exercises: SEED_EXERCISES, defaultYear: Number(at.slice(0, 4)) });
  let n = 0;
  const id = () => `seed_${String(++n).padStart(4, '0')}`;
  const stamps = { createdAt: at, updatedAt: at };
  const sessions = applyPlan(planImport(result, []), id, at);
  const learned = new Map(learnStacks(result, SEED_EXERCISES, at).map((e) => [e.id, e]));
  const templates: Template[] = personal.templates.map((t, order) => ({
    id: `seed_template_${order + 1}`,
    ...stamps,
    name: t.name,
    order,
    exerciseIds: [
      ...new Set(
        t.fromDates.flatMap((d) =>
          sessions.filter((s) => s.date === d).flatMap((s) => s.entries.map((e) => e.exerciseId)),
        ),
      ),
    ],
  }));
  const backup: Backup = {
    ...emptyBackup(at),
    exercises: SEED_EXERCISES.map((e) => learned.get(e.id) ?? e),
    sessions,
    bodyweight: personal.weighIns.map((w) => ({
      id: `seed_weight_${w.date}`,
      ...stamps,
      ...w,
      fasted: true,
    })),
    goals: personal.goals.map((g, i) => ({ id: `seed_goal_${i + 1}`, ...stamps, ...g })),
    templates,
    settings: DEFAULT_SETTINGS,
  };
  return { backup, result };
}

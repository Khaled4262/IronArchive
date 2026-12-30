import { addDays } from './dates';
import type { BodyweightEntry } from './types';

/** Mean of the fasted weigh-ins in the 7 days ending on `date`. Needs at least 2. */
export function average7(entries: BodyweightEntry[], date: string): number | undefined {
  const from = addDays(date, -6);
  const values = entries
    .filter((e) => !e.deletedAt && e.fasted && e.date >= from && e.date <= date)
    .map((e) => e.weightLb);
  return values.length < 2 ? undefined : values.reduce((a, b) => a + b, 0) / values.length;
}

/** Change in the 7-day average against 7 days earlier. */
export function weeklyChange(entries: BodyweightEntry[], date: string): number | undefined {
  const now = average7(entries, date);
  const before = average7(entries, addDays(date, -7));
  return now === undefined || before === undefined ? undefined : now - before;
}

export const latestWeight = (entries: BodyweightEntry[]) =>
  entries
    .filter((e) => !e.deletedAt)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .at(-1);

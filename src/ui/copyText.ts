import { missingFrom } from '../domain/importPlan';
import type { Exercise, Session } from '../domain/types';
import { setText, type DisplayUnit } from './format';

/** The sets of one copy of a day that the others do not have, in words. */
export function ownSets(
  copy: Session,
  others: Session[],
  exercises: Map<string, Exercise>,
  display: DisplayUnit,
): string[] {
  return missingFrom({ ...copy, entries: others.flatMap((s) => s.entries) }, copy).map(
    ({ exerciseId, nameText, set }) =>
      `${nameText ? `"${nameText}"` : exercises.get(exerciseId)?.name} ${setText(set, exercises.get(exerciseId), display)}`,
  );
}

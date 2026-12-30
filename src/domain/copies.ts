import { UNDATED_ID } from './parse';
import { sessionFacts } from './session';
import type { Session } from './types';

/** Goes in place of a session's id where every copy of a day is kept. */
export const ALL_COPIES = 'all';

export interface Copies {
  /** Without the days that are still to be picked. */
  sessions: Session[];
  /** Copies left out because they are the same line by line. */
  repeats: number;
  /** Days that stand in the text more than once with a difference, so the user picks the one to keep. */
  groups: Session[][];
}

const exercisesOf = (s: Session) => new Set(s.entries.map((e) => `${e.exerciseId}|${e.nameText ?? ''}`));

/** The same workout with a fix or an extra set shares most exercises. Another workout of that day does not. */
export function alike(a: Session, b: Session): boolean {
  const [few, many] = [exercisesOf(a), exercisesOf(b)].sort((x, y) => x.size - y.size);
  const shared = [...few].filter((id) => many.has(id)).length;
  return few.size > 0 && shared * 2 >= few.size;
}

/**
 * Takes out sessions that stand in one text more than once. `picks` holds the id of the copy to keep, or
 * ALL_COPIES, by the id of the first copy.
 */
export function withoutCopies(sessions: Session[], picks: Record<string, string>): Copies {
  const seen = new Set<string>();
  const single = sessions.filter((s) => {
    if (s.id === UNDATED_ID) return true;
    const key = JSON.stringify(sessionFacts(s));
    return !seen.has(key) && seen.add(key);
  });
  const groups: Session[][] = [];
  for (const s of single) {
    if (s.id === UNDATED_ID) continue;
    const mine = groups.find((g) => g.some((other) => other.date === s.date && alike(other, s)));
    if (mine) mine.push(s);
    else groups.push([s]);
  }
  const several = groups.filter((g) => g.length > 1);
  const out = new Set(
    several.flatMap((g) => {
      const pick = picks[g[0].id];
      return pick === ALL_COPIES ? [] : g.filter((s) => s.id !== pick);
    }),
  );
  return {
    sessions: single.filter((s) => !out.has(s)),
    repeats: sessions.length - single.length,
    groups: several,
  };
}

import { alike } from './copies';
import { sessionFacts } from './session';
import type { BodyweightEntry, Measurement, Session, Stamped } from './types';

/** What to keep of a day that is here and in the file with a difference. */
export type Keep = 'here' | 'file' | 'both';

/** One day under two ids: the record that is here, and the one a merge would put next to it. */
export interface Twin<T> {
  here: T;
  file: T;
}

/** The lists where a second record of one day would count twice. */
export interface Dated {
  sessions: Session;
  bodyweight: BodyweightEntry;
  measurements: Measurement;
}

interface Compare<T> {
  same: (here: T, file: T) => boolean;
  alike: (here: T, file: T) => boolean;
}

const unlogged = (s: Session) => Boolean(s.isPlaceholder) && !s.entries.length;
const remarks = (r: { note?: string }) => r.note ?? '';

const COMPARE: { [K in keyof Dated]: Compare<Dated[K]> } = {
  sessions: {
    same: (a, b) => JSON.stringify(sessionFacts(a)) === JSON.stringify(sessionFacts(b)),
    // A day that only says "worked out" is the same day as the one with its sets.
    alike: (a, b) => unlogged(a) || unlogged(b) || alike(a, b),
  },
  bodyweight: {
    same: (a, b) =>
      a.weightLb === b.weightLb && Boolean(a.fasted) === Boolean(b.fasted) && remarks(a) === remarks(b),
    alike: () => true,
  },
  measurements: {
    same: (a, b) => a.valueIn === b.valueIn && remarks(a) === remarks(b),
    alike: (a, b) =>
      a.site === b.site &&
      Boolean(a.flexed) === Boolean(b.flexed) &&
      Boolean(a.pumped) === Boolean(b.pumped) &&
      // The note of another place is its name.
      (a.site !== 'other' || remarks(a) === remarks(b)),
  },
};

export interface Twins<T> {
  /** The same in everything, so the one in the file is left out. */
  repeats: Twin<T>[];
  /** The same day with a difference, so the user picks. */
  differing: Twin<T>[];
}

/**
 * Finds the days a merge would bring in a second time. `incoming` is what it would write, `file` everything in the
 * file. Records that are on both sides under one id are two records there too, so they are nobody's twin.
 */
export function findTwins<K extends keyof Dated>(
  list: K,
  mine: Dated[K][],
  incoming: Dated[K][],
  file: Dated[K][],
): Twins<Dated[K]> {
  type T = Dated[K];
  const compare: Compare<T> = COMPARE[list];
  const live = (rows: T[]) => rows.filter((r) => !r.deletedAt);
  const paired = new Set([...live(file), ...incoming].map((r) => r.id));
  const own = live(mine);
  const has = new Set(own.map((r) => r.id));
  const days = new Map<string, T[]>();
  for (const r of own) if (!paired.has(r.id)) days.set(r.date, [...(days.get(r.date) ?? []), r]);

  const repeats: Twin<T>[] = [];
  const differing: Twin<T>[] = [];
  const rest: T[] = [];
  /** Here and in the file, so another one in the file is a second record there too. */
  const both = new Set<T>();
  for (const r of live(incoming)) {
    if (has.has(r.id)) continue;
    const here = days.get(r.date)?.find((h) => compare.same(h, r));
    if (here) {
      repeats.push({ here, file: r });
      both.add(here);
    } else rest.push(r);
  }
  const taken = new Set<T>();
  for (const r of rest) {
    const like = days.get(r.date)?.filter((h) => !both.has(h) && compare.alike(h, r)) ?? [];
    const here = like.find((h) => !taken.has(h)) ?? like[0];
    if (!here) continue;
    differing.push({ here, file: r });
    taken.add(here);
  }
  return { repeats, differing };
}

/** What is written once each day is settled. Picks go by the id in the file; a day with no pick stays as it is here. */
export function settleTwins<T extends Stamped>(
  incoming: T[],
  { repeats, differing }: Twins<T>,
  picks: Record<string, Keep>,
  now: string,
): T[] {
  const pick = (t: Twin<T>) => picks[t.file.id] ?? 'here';
  const out = new Set([...repeats, ...differing.filter((t) => pick(t) === 'here')].map((t) => t.file.id));
  // One that is compared with several in the file goes only if none of the answers keeps it.
  const kept = new Set(differing.filter((t) => pick(t) !== 'file').map((t) => t.here.id));
  const gone = new Map(differing.filter((t) => !kept.has(t.here.id)).map((t) => [t.here.id, t.here]));
  return [
    ...incoming.filter((r) => !out.has(r.id)),
    ...[...gone.values()].map((r) => ({ ...r, deletedAt: now, updatedAt: now })),
  ];
}

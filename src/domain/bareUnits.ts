import { loadOf } from './buildSet';
import { UNSORTED_ID } from './library';
import type { ParseResult } from './parse';
import type { Exercise, Session, SetEntry, Unit } from './types';
import { toLb } from './units';

/** Loads typed with an explicit unit, in lb, per exercise. */
export function explicitLoads(
  sessions: Session[],
  skip: Set<SetEntry> = new Set(),
): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const session of sessions) {
    for (const entry of session.entries) {
      for (const set of entry.sets) {
        const load = loadOf(set);
        if (!load || !set.unit || skip.has(set) || set.review?.some((f) => f.code === 'unit')) continue;
        (out[entry.exerciseId] ??= []).push(toLb(load, set.unit));
      }
    }
  }
  return out;
}

const logGap = (value: number, others: number[]) =>
  Math.min(...others.map((o) => Math.abs(Math.log(value / o))));

/**
 * A number with no unit is stored in the exercise's default unit. When that sits far from every
 * load typed with a unit and the other unit fits, the set is flagged instead of trusted.
 */
export function questionBareUnits(
  result: ParseResult,
  bare: { set: SetEntry; exerciseId: string; session: Session }[],
  exercises: Exercise[],
  known: Record<string, number[]>,
) {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const bareSets = new Set(bare.map((b) => b.set));
  const explicit = explicitLoads(result.sessions, bareSets);
  const flag = (set: SetEntry, message: string, suggestUnit?: Unit) => {
    if (set.review?.some((f) => f.code === 'unit')) return;
    set.review = [...(set.review ?? []), { code: 'unit', message, ...(suggestUnit && { suggestUnit }) }];
  };
  const other = (u: Unit): Unit => (u === 'lb' ? 'kg' : 'lb');
  const metricSessions = new Set<Session>();
  const once = <T>(work: (id: string) => T) => {
    const done = new Map<string, T>();
    return (id: string) => {
      if (!done.has(id)) done.set(id, work(id));
      return done.get(id)!;
    };
  };
  const allRefs = once((id) => [...(explicit[id] ?? []), ...(known[id] ?? [])].sort((a, b) => a - b));
  const distinct = once((id) => [...new Set(allRefs(id))]);

  for (const { set, exerciseId, session } of bare) {
    const value = Math.abs(loadOf(set) ?? 0);
    if (!value || !set.unit || exerciseId === UNSORTED_ID) continue;
    const alt = other(set.unit);
    const neighbour = session.entries
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => e.sets)
      .find((s) => !bareSets.has(s) && loadOf(s) && s.unit === alt);
    const refs = distinct(exerciseId);
    const ask = `No unit written. Stored as ${value} ${set.unit}.`;
    if (neighbour) {
      flag(set, `${ask} Other sets of this exercise that day are in ${alt}.`, alt);
    } else if (refs.length) {
      const asIs = logGap(toLb(value, set.unit), refs);
      const swapped = logGap(toLb(value, alt), refs);
      if (asIs > 0.25 && swapped < asIs - 0.1) {
        flag(set, `${ask} ${value} ${alt} fits your other sets better.`, alt);
      } else if (asIs > 0.15 && byId.get(exerciseId)?.unitVaries) {
        flag(set, `${ask} You log this exercise in both units.`);
      }
    } else if (byId.get(exerciseId)?.unitVaries) {
      flag(set, `${ask} You log this exercise in both units.`);
    }
    if (set.review?.some((f) => f.suggestUnit === 'kg')) metricSessions.add(session);
  }
  // One suggestion covers every open set of that exercise on that day.
  for (const { set, exerciseId, session } of bare) {
    const open = set.review?.find((f) => f.code === 'unit' && !f.suggestUnit);
    if (!open) continue;
    open.suggestUnit = bare
      .filter((b) => b.session === session && b.exerciseId === exerciseId)
      .flatMap((b) => b.set.review ?? [])
      .find((f) => f.suggestUnit)?.suggestUnit;
    if (!open.suggestUnit) delete open.suggestUnit;
  }
  // On a day that looks metric, exercises with nothing to compare against are open too.
  for (const { set, exerciseId, session } of bare) {
    if (!metricSessions.has(session) || set.unit !== 'lb') continue;
    if (explicit[exerciseId]?.length || known[exerciseId]?.length || exerciseId === UNSORTED_ID) continue;
    flag(set, `No unit written. Stored as ${loadOf(set)} lb, but other sets that day look like kg.`, 'kg');
  }
  // An explicit load many times away from the rest is more likely a slip than a real set.
  for (const session of result.sessions) {
    for (const entry of session.entries) {
      const refs = allRefs(entry.exerciseId);
      if (refs.length < 4 || entry.exerciseId === UNSORTED_ID) continue;
      const kind = byId.get(entry.exerciseId)?.loadKind;
      const median = refs[Math.floor(refs.length / 2)];
      for (const set of entry.sets) {
        const load = set.load;
        if (!load || !set.unit || bareSets.has(set) || kind === 'bodyweightPlus') continue;
        const asked = set.review?.some((f) => f.code === 'load');
        if (!asked && Math.abs(Math.log(toLb(load, set.unit) / median)) > Math.log(5)) {
          set.review = [
            ...(set.review ?? []),
            { code: 'load', message: `${load} ${set.unit} looks like a typo.` },
          ];
        }
      }
    }
  }
}

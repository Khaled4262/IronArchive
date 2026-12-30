import { useMemo } from 'react';
import { bestSet } from '../domain/sets';
import { variantKey } from '../domain/session';
import { bodyweightOn, isScored, setE1rm, workingLoadLb } from '../domain/strength';
import type { Session, SetEntry } from '../domain/types';
import { fromLb } from '../domain/units';
import { isHardSet } from '../domain/volume';
import type { Point } from './charts';
import { useData } from './data';
import { chartUnit, repsText } from './format';

export interface LiftRow {
  session: Session;
  sets: SetEntry[];
  top?: SetEntry;
  topLb?: number;
  e1rmLb?: number;
}

/** Everything the graph and the table of one lift need. */
export function useLift(id: string, variant?: string) {
  const { exercises, history, settings, weighIns, prs, today } = useData();
  return useMemo(() => {
    const exercise = exercises.get(id);
    // A kg lift is charted in kg, unless the display setting says otherwise.
    const unit =
      settings.displayUnit === 'asLogged' ? (exercise?.defaultUnit ?? 'lb') : chartUnit(settings.displayUnit);
    const count = new Map<string, number>();
    for (const s of history)
      for (const e of s.entries)
        if (e.exerciseId === id)
          for (const x of e.sets) {
            const key = variantKey(exercise, e, x);
            count.set(key, (count.get(key) ?? 0) + 1);
          }
    const variants = [...count].sort((a, b) => b[1] - a[1]).map(([key]) => key);
    const picked = variant && count.has(variant) ? variant : (variants[0] ?? id);
    const rows = history.flatMap((session): LiftRow[] => {
      const sets = session.entries
        .filter((e) => e.exerciseId === id)
        .flatMap((e) => e.sets.filter((s) => variantKey(exercise, e, s) === picked));
      if (!sets.length) return [];
      const scored = sets.filter(isScored);
      const top = bestSet(scored, exercise);
      const bodyweight = bodyweightOn(session.date, weighIns, session, settings.fallbackBodyweightLb);
      const e1rm = Math.max(0, ...scored.map((s) => setE1rm(s, exercise, bodyweight) ?? 0));
      return [{ session, sets, top, topLb: top && workingLoadLb(top, exercise), e1rmLb: e1rm || undefined }];
    });
    const prSessions = new Set(prs.filter((p) => p.variant === picked).map((p) => p.sessionId));
    const load: Point[] = rows.flatMap((r) =>
      r.top && r.topLb !== undefined
        ? [
            {
              date: r.session.date,
              value: fromLb(r.topLb, unit),
              pr: prSessions.has(r.session.id),
              note: r.top.reps === undefined ? '' : `× ${repsText(r.top)}`,
            },
          ]
        : [],
    );
    const e1rm: Point[] = rows.flatMap((r) =>
      r.e1rmLb ? [{ date: r.session.date, value: fromLb(r.e1rmLb, unit) }] : [],
    );
    const best = rows.reduce<LiftRow | undefined>(
      (a, b) =>
        b.topLb !== undefined &&
        (a?.topLb === undefined ||
          b.topLb > a.topLb ||
          (b.topLb === a.topLb && (b.top?.reps ?? 0) >= (a.top?.reps ?? 0)))
          ? b
          : a,
      undefined,
    );
    const yearSets = rows
      .filter((r) => r.session.date.startsWith(today.slice(0, 4)))
      .reduce((n, r) => n + r.sets.filter(isHardSet).length, 0);
    return { exercise, unit, variants, picked, rows, load, e1rm, best, yearSets };
  }, [id, variant, exercises, history, settings, weighIns, prs, today]);
}

/** Exercises that have sets, most trained first, with the sets done this year. */
export function useTrained() {
  const { history, library, today } = useData();
  return useMemo(() => {
    const count = new Map<string, { sessions: number; yearSets: number }>();
    for (const s of history) {
      const seen = new Set<string>();
      for (const e of s.entries) {
        const n = count.get(e.exerciseId) ?? { sessions: 0, yearSets: 0 };
        if (!seen.has(e.exerciseId)) n.sessions++;
        if (s.date.startsWith(today.slice(0, 4))) n.yearSets += e.sets.filter(isHardSet).length;
        seen.add(e.exerciseId);
        count.set(e.exerciseId, n);
      }
    }
    return library
      .flatMap((exercise) => {
        const n = count.get(exercise.id);
        return n ? [{ exercise, ...n }] : [];
      })
      .sort((a, b) => b.sessions - a.sessions);
  }, [history, library, today]);
}

import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { db } from '../data/db';
import { todayIn } from '../domain/dates';
import { DEFAULT_SETTINGS, UNSORTED_ID } from '../domain/library';
import { findPrs, type Pr } from '../domain/prs';
import { byDate, logged, withoutDeleted } from '../domain/session';
import type { BodyweightEntry, Exercise, Measurement, Session, Settings } from '../domain/types';

export interface AppData {
  /** Every session with only what was done, oldest first. */
  history: Session[];
  exercises: Map<string, Exercise>;
  /** Exercises that can be picked, by name. */
  library: Exercise[];
  weighIns: BodyweightEntry[];
  measurements: Measurement[];
  settings: Settings;
  prs: Pr[];
  /** The ids of the sets that were a PR. */
  prSets: Set<string>;
  today: string;
}

const Data = createContext<AppData | undefined>(undefined);

const live = <T extends { deletedAt?: string }>(rows: T[] | undefined) =>
  (rows ?? []).filter((r) => !r.deletedAt);
const dated = <T extends { date: string; createdAt: string }>(rows: T[]) =>
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

/** Left behind by the set-by-set logging of earlier versions: started, and nothing written down. */
const neverDone = (s: Session) =>
  !s.isPlaceholder && s.entries.length > 0 && s.entries.every((e) => e.sets.every((x) => x.ghost));

const MINUTE = 60_000;
function onReturnOrMinute(check: () => void) {
  const timer = setInterval(check, MINUTE);
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    window.removeEventListener('focus', check);
    document.removeEventListener('visibilitychange', check);
  };
}
/** The day it is, also in an app that stays open past midnight. */
const useToday = (timeZone: string) => useSyncExternalStore(onReturnOrMinute, () => todayIn(timeZone));

export function DataProvider({ children }: { children: ReactNode }) {
  const exerciseRows = useLiveQuery(() => db.exercises.toArray());
  const sessionRows = useLiveQuery(() => db.sessions.toArray());
  const weightRows = useLiveQuery(() => db.bodyweight.toArray());
  const measureRows = useLiveQuery(() => db.measurements.toArray());
  const settingsRow = useLiveQuery(() => db.settings.toArray());

  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...settingsRow?.[0]?.value }), [settingsRow]);
  const exercises = useMemo(() => new Map((exerciseRows ?? []).map((e) => [e.id, e])), [exerciseRows]);
  const library = useMemo(
    () =>
      live(exerciseRows)
        .filter((e) => e.id !== UNSORTED_ID)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [exerciseRows],
  );
  const history = useMemo(
    () =>
      live(sessionRows)
        .filter((s) => !neverDone(withoutDeleted(s)))
        .map(logged)
        .sort(byDate),
    [sessionRows],
  );
  const weighIns = useMemo(() => dated(live(weightRows)), [weightRows]);
  const measurements = useMemo(() => dated(live(measureRows)), [measureRows]);
  const today = useToday(settings.timeZone);
  const prs = useMemo(() => findPrs(history, exercises), [history, exercises]);
  const prSets = useMemo(() => new Set(prs.map((p) => p.setId)), [prs]);

  const ready = exerciseRows && sessionRows && settingsRow && weightRows && measureRows;
  if (!ready) return null;
  const value: AppData = {
    history,
    exercises,
    library,
    weighIns,
    measurements,
    settings,
    prs,
    prSets,
    today,
  };
  return <Data.Provider value={value}>{children}</Data.Provider>;
}

export function useData(): AppData {
  const value = useContext(Data);
  if (!value) throw new Error('useData needs DataProvider');
  return value;
}

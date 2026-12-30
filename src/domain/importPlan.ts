import { UNDATED_ID, type ParseResult } from './parse';
import { logged, sessionFacts, setFacts } from './session';
import type { Exercise, ExerciseEntry, Session, SetEntry } from './types';

export type ImportAction = 'add' | 'skip' | 'merge' | 'replace';

export interface PlannedSession {
  session: Session;
  /** Session already stored on that date that this one was compared with. */
  existing?: Session;
  /** Same date but different sets: the user has to choose. */
  conflict: boolean;
  action: ImportAction;
  missingSets: number;
  /** The saved session with its unclear lines corrected in the notes since. */
  correction?: Correction;
}

interface Line {
  entry: ExerciseEntry;
  set: SetEntry;
}

/** What the session becomes, line by line: saved sets as they are, corrected ones as now written. */
export interface Correction {
  lines: (Line & { saved: boolean })[];
  /** How many sets are corrected or new. */
  sets: number;
}

const entriesKey = (s: Session) => {
  const facts = sessionFacts(s);
  return JSON.stringify(
    facts.entries.length
      ? facts.entries.map((e) => [e.exerciseId, e.nameText, e.sets])
      : [facts.title, facts.notes],
  );
};
const rawLines = (s: Session) => s.entries.flatMap((e) => e.sets.map((x) => x.rawText ?? '')).join('\n');

/** Same facts, or the same ledger lines even if values were corrected in the app since. */
export function sameSession(a: Session, b: Session): boolean {
  if (entriesKey(a) === entriesKey(b)) return true;
  const raw = rawLines(a);
  return raw.trim() !== '' && raw === rawLines(b);
}

const setKey = (exerciseId: string, set: SetEntry) => JSON.stringify([exerciseId, setFacts(set)]);

/** Sets of `incoming` that `existing` does not have, respecting duplicates. */
export function missingFrom(
  existing: Session,
  incoming: Pick<Session, 'entries'>,
): { exerciseId: string; nameText?: string; set: SetEntry }[] {
  const have = new Map<string, number>();
  for (const e of logged(existing).entries) {
    for (const s of e.sets) {
      const key = setKey(e.exerciseId, s);
      have.set(key, (have.get(key) ?? 0) + 1);
    }
  }
  return incoming.entries.flatMap((e) =>
    e.sets.flatMap((set) => {
      const key = setKey(e.exerciseId, set);
      const left = have.get(key) ?? 0;
      if (left > 0) {
        have.set(key, left - 1);
        return [];
      }
      return [{ exerciseId: e.exerciseId, nameText: e.nameText, set }];
    }),
  );
}

/** Several sessions as one, for a saved session that they all go into. */
const together = (sessions: Session[]) => ({ entries: sessions.flatMap((s) => s.entries) });

const linesOf = (s: Session): Line[] =>
  s.entries.flatMap((entry) => entry.sets.map((set) => ({ entry, set })));

/** Takes the first line that fits out of the list. */
function take(from: Line[], fits: (line: Line) => boolean): Line | undefined {
  const at = from.findIndex(fits);
  return at < 0 ? undefined : from.splice(at, 1)[0];
}

/**
 * The question about the unit went away with no change to the line. Then only earlier guesses speak for the number,
 * so it stays open until it is answered or the unit is written.
 */
const isGuess = (saved: SetEntry, now: SetEntry) =>
  saved.rawText === now.rawText && saved.unit === now.unit && saved.review!.some((f) => f.code === 'unit');

/**
 * Reads the incoming session as the saved one with only its unclear lines rewritten.
 * Lines that were not touched keep what was answered or edited in the app.
 * Undefined if a clear set would be lost, or if lines were only added: then the user has to choose.
 */
function correct(existing: Session, incoming: Session): Correction | undefined {
  const rest = linesOf(existing);
  const next = linesOf(incoming);
  if (!next.length) return undefined;
  const pairs = new Map<Line, Line[]>();
  for (const line of next) {
    const text = line.set.rawText?.trim();
    const same = text ? take(rest, (l) => l.set.rawText?.trim() === text) : undefined;
    if (same) pairs.set(line, [same]);
  }
  for (const [line, saved] of pairs) {
    // "Outer thigh x3" may have been answered as three sets.
    if (!line.set.review?.some((f) => f.suggestSets)) continue;
    for (let more; (more = take(rest, (l) => l.set.rawText === line.set.rawText));) saved.push(more);
  }
  for (const line of next) {
    if (pairs.has(line)) continue;
    const key = setKey(line.entry.exerciseId, line.set);
    const same = take(rest, (l) => setKey(l.entry.exerciseId, l.set) === key);
    if (same) pairs.set(line, [same]);
  }
  const added = next.filter((l) => !pairs.has(l));
  if (rest.some((l) => !l.set.review)) return undefined;
  if (rest.length ? added.length < rest.length : added.length) return undefined;
  // With no line in common it may be another workout of that day, so at least the reps have to agree.
  const alike = added.length === rest.length && rest.every((l, i) => l.set.reps === added[i].set.reps);
  if (!pairs.size && !alike) return undefined;

  let sets = added.length;
  const lines = next.flatMap((line) => {
    const saved = pairs.get(line);
    if (!saved) return [{ ...line, saved: false }];
    return saved.map(({ entry, set }) => {
      if (!set.review || line.set.review || isGuess(set, line.set)) return { entry, set, saved: true };
      sets++;
      // The same words can be clear by now, because the app has learned the exercise since.
      if (set.rawText === line.set.rawText) return { ...line, saved: false };
      const { review: _review, ...clear } = set;
      return { entry, set: { ...clear, rawText: line.set.rawText }, saved: true };
    });
  });
  return { lines, sets };
}

/** The incoming session with questions only on the lines that are new. */
function withoutSettled(incoming: Session, { lines }: Correction): Session {
  const fresh = new Set(lines.filter((l) => !l.saved).map((l) => l.set));
  return {
    ...incoming,
    entries: incoming.entries.map((e) => ({
      ...e,
      sets: e.sets.map((set) => (fresh.has(set) ? set : { ...set, review: undefined })),
    })),
  };
}

/** Puts the lines back into exercises, keeping the saved ones and their notes. */
function rebuild({ lines }: Correction, newId: () => string): ExerciseEntry[] {
  const entries: ExerciseEntry[] = [];
  const used = new Set<string>();
  let from: string | undefined;
  for (const { entry, set, saved } of lines) {
    let last = entries.at(-1);
    const fits = last && last.exerciseId === entry.exerciseId && last.nameText === entry.nameText;
    if (!last || !fits || (saved && from && from !== entry.id)) {
      last = { ...entry, id: newId(), order: entries.length, sets: [] };
      if (used.has(entry.id)) delete last.notes;
      entries.push(last);
      from = undefined;
    }
    if (saved && from !== entry.id && !used.has(entry.id)) {
      Object.assign(last, { ...entry, order: last.order, sets: last.sets });
      from = entry.id;
      used.add(entry.id);
    }
    last.sets.push({ ...set, id: saved ? set.id : newId(), order: last.sets.length });
  }
  return entries;
}

export function planImport(
  result: ParseResult,
  stored: Session[],
  choices: Record<string, ImportAction> = {},
): PlannedSession[] {
  const free = stored.filter((s) => !s.deletedAt).map(logged);
  const matched = new Map<string, Session>();
  // Exact matches claim their session first, so a second one on that date is compared with the rest.
  for (const session of result.sessions) {
    const at = free.findIndex((s) => s.date === session.date && sameSession(s, session));
    if (at >= 0) matched.set(session.id, free.splice(at, 1)[0]);
  }
  // Then the ones that are corrected, so that what is left is only compared by date.
  for (const session of result.sessions) {
    if (matched.has(session.id) || session.id === UNDATED_ID) continue;
    const at = free.findIndex((s) => s.date === session.date && correct(s, session));
    if (at >= 0) matched.set(session.id, free.splice(at, 1)[0]);
  }
  /** The sessions compared with each saved one by date, and which of them are to be merged into it. */
  const given = new Map<Session, Session[]>();
  return result.sessions.map((session) => {
    const same = matched.get(session.id);
    const correction = same && correct(same, session);
    if (same && correction?.sets) {
      const view = withoutSettled(session, correction);
      return { session: view, existing: same, conflict: false, action: 'merge', missingSets: 0, correction };
    }
    if (same) return { session, existing: same, conflict: false, action: 'skip', missingSets: 0 };
    const sameDay = free.filter((s) => s.date === session.date);
    // Each saved session is given out once, while there are enough of them.
    const other = sameDay.find((s) => !given.has(s)) ?? sameDay[0];
    if (!other) return { session, conflict: false, action: 'add', missingSets: 0 };
    const before = given.get(other) ?? [];
    const missingSets =
      missingFrom(other, together([...before, session])).length - missingFrom(other, together(before)).length;
    // Loose sets given to a day that is already here are meant to be added to it.
    const usual = session.id === UNDATED_ID && missingSets ? 'merge' : 'skip';
    const action = choices[session.id] ?? usual;
    given.set(other, action === 'merge' ? [...before, session] : before);
    return { session, existing: other, conflict: true, action, missingSets };
  });
}

/** The saved session that sets copied without their date belong to: the last one before the first date. */
export function homeOfUndated(result: ParseResult, stored: Session[]): Session | undefined {
  const first = result.sessions.find((s) => s.id !== UNDATED_ID)?.date;
  if (!first || !result.undated.length) return undefined;
  const before = stored.filter((s) => !s.deletedAt && s.date < first && s.entries.length);
  const last = before.reduce<Session | undefined>((a, b) => (a && a.date > b.date ? a : b), undefined);
  const lines = new Set(last && rawLines(last).split('\n'));
  return result.undated.every((u) => lines.has(u.text)) ? last : undefined;
}

/** Turns the plan into complete session records. `newId` and `now` keep this free of side effects. */
export function applyPlan(plan: PlannedSession[], newId: () => string, now: string): Session[] {
  const fresh = (s: Session): Session => ({
    ...s,
    id: newId(),
    createdAt: now,
    updatedAt: now,
    entries: s.entries.map((e) => ({ ...e, id: newId(), sets: e.sets.map((x) => ({ ...x, id: newId() })) })),
  });
  const addMissing = (existing: Session, incoming: Session[]): Session => {
    const merged = structuredClone(existing);
    for (const { exerciseId, nameText, set } of missingFrom(existing, together(incoming))) {
      let entry = merged.entries.find((e) => e.exerciseId === exerciseId && e.nameText === nameText);
      if (!entry) {
        entry = { id: newId(), exerciseId, order: merged.entries.length, sets: [] };
        if (nameText) entry.nameText = nameText;
        merged.entries.push(entry);
      }
      entry.sets.push({ ...set, id: newId(), order: entry.sets.length });
    }
    const { isPlaceholder, ...rest } = merged;
    return { ...rest, ...(isPlaceholder && !merged.entries.length && { isPlaceholder }), updatedAt: now };
  };
  /** Everything that goes to one saved session, so that it is written once and nothing new is lost. */
  const settle = (existing: Session, list: PlannedSession[]): Session[] => {
    const [first, ...more] = list.filter((p) => p.action === 'replace').map((p) => fresh(p.session));
    const base = first ? { ...first, id: existing.id, createdAt: existing.createdAt } : existing;
    const adding = list.filter((p) => p.action === 'merge').map((p) => p.session);
    return [adding.length ? addMissing(base, adding) : base, ...more];
  };

  const settled = new Set<string>();
  return plan.flatMap((p) => {
    if (p.action === 'skip') return [];
    if (p.action === 'add' || !p.existing) return [fresh(p.session)];
    if (p.correction) return [{ ...p.existing, entries: rebuild(p.correction, newId), updatedAt: now }];
    const { existing } = p;
    if (settled.has(existing.id)) return [];
    settled.add(existing.id);
    return settle(
      existing,
      plan.filter((q) => q.existing?.id === existing.id),
    );
  });
}

/** Stack weights written in the text, for exercises that do not have one yet. */
export function learnStacks(result: ParseResult, exercises: Exercise[], now: string): Exercise[] {
  return exercises.flatMap((e) => {
    const learned = result.learnedStacks[e.id];
    if (!learned || e.stackMaxWeight !== undefined || learned.unit !== e.defaultUnit) return [];
    return [{ ...e, stackMaxWeight: learned.weight, updatedAt: now }];
  });
}

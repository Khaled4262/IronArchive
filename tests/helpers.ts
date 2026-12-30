import { readFileSync } from 'node:fs';
import { SEED_EXERCISES } from '../src/domain/library';
import { parseLedger, type ParseOptions } from '../src/domain/parse';
import type { Exercise, Session, SetEntry } from '../src/domain/types';

const sample = (name: string) => readFileSync(new URL(`./sample/${name}`, import.meta.url), 'utf8');
/** A made-up year of notes, as messy as real ones. */
export const LEDGER = sample('ledger.txt');
/** The same year after every unclear line was corrected. */
export const CORRECTED = sample('ledger-corrected.md');
export const LIBRARY = new Map(SEED_EXERCISES.map((e) => [e.id, e]));
export const EX = (name: string): Exercise => {
  const found = SEED_EXERCISES.find((e) => e.name === name);
  if (!found) throw new Error(`No exercise ${name}`);
  return found;
};

export const parse = (text: string, opts: Partial<ParseOptions> = {}) =>
  parseLedger(text, { exercises: SEED_EXERCISES, ...(!opts.today && { defaultYear: 2026 }), ...opts });

export function parseOne(line: string) {
  const { sessions } = parse(`Jan 5\n${line}`);
  const entry = sessions[0].entries[0];
  return { session: sessions[0], entry, set: entry.sets[0], name: LIBRARY.get(entry.exerciseId)?.name };
}

let n = 0;
export const set = (values: Partial<SetEntry>): SetEntry => ({
  id: `set${++n}`,
  order: 0,
  setType: 'normal',
  unit: 'lb',
  incomplete: false,
  failed: false,
  tags: [],
  ...values,
});

export const session = (date: string, exercise: string, ...sets: Partial<SetEntry>[]): Session => ({
  id: `s-${date}`,
  createdAt: date,
  updatedAt: date,
  date,
  source: 'app',
  entries: [{ id: `e-${date}`, exerciseId: EX(exercise).id, order: 0, sets: sets.map(set) }],
});

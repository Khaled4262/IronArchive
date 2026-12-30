import { describe, expect, it } from 'vitest';
import { applyPlan, planImport } from '../src/domain/importPlan';
import { CORRECTED, EX, LEDGER, parse } from './helpers';

const ledger = parse(LEDGER);
const sets = ledger.sessions.flatMap((s) => s.entries.flatMap((e) => e.sets));

describe('a year of messy notes', () => {
  it('has 79 sessions through Dec 16 and three after it', () => {
    expect(ledger.sessions.filter((s) => s.date <= '2026-12-16')).toHaveLength(79);
    expect(ledger.sessions.slice(-3).map((s) => s.date)).toEqual(['2026-12-19', '2026-12-21', '2026-12-22']);
  });

  it('accounts for every line that is not blank', () => {
    const lines = LEDGER.split('\n').filter((l) => l.trim()).length;
    const read = new Set(Object.values(ledger.lineOf)).size;
    const clusterExtra = 5;
    const remarks = 1;
    const bodyweights = 1;
    expect(ledger.unresolved).toEqual([]);
    expect(
      ledger.preamble.length + ledger.sessions.length + read + clusterExtra + remarks + bodyweights,
    ).toBe(lines);
  });

  it('keeps the original text of every set', () => {
    for (const s of sets) for (const line of s.rawText!.split('\n')) expect(LEDGER).toContain(line);
  });

  it('keeps every line with missing reps as an incomplete set', () => {
    const bare = LEDGER.split('\n').filter((l) => /\dx?\s*x\s*$|\d(lb|pounds?|kg) x\s*$/i.test(l.trim()));
    expect(bare.length).toBeGreaterThan(5);
    for (const line of bare) {
      expect(sets.find((s) => s.rawText === line.trim())).toMatchObject({ incomplete: true });
    }
  });

  it('reads the three December sessions with no open question', () => {
    const late = ledger.sessions.slice(-3).flatMap((s) => s.entries.flatMap((e) => e.sets));
    expect(late).toHaveLength(38);
    expect(late.filter((s) => s.review)).toEqual([]);
  });
});

describe('the same year, corrected', () => {
  const corrected = parse(CORRECTED);
  const all = corrected.sessions.flatMap((s) => s.entries.flatMap((e) => e.sets));

  it('is read whole, with no open question', () => {
    expect([corrected.sessions.length, all.length]).toEqual([83, 983]);
    expect(corrected.unresolved).toEqual([]);
    expect(all.filter((s) => s.review).map((s) => s.rawText)).toEqual([]);
  });

  it('uses its own names for the exercises', () => {
    const typed = new Set(
      CORRECTED.toLowerCase()
        .match(/[a-z ]+/g)!
        .map((t) => t.trim()),
    );
    for (const name of ['Bench press', 'Pull ups', 'Flies', 'RDL', 'Incline DB press', 'Close grip Smith'])
      expect([typed.has(name.toLowerCase()), EX(name).name]).toEqual([true, name]);
  });
});

describe('importing', () => {
  let n = 0;
  const id = () => `id${++n}`;
  const stored = applyPlan(planImport(ledger, []), id, '2026-12-23T00:00:00Z');

  it('changes nothing the second time', () => {
    const plan = planImport(parse(LEDGER), stored);
    expect(plan.every((p) => p.action === 'skip' && !p.conflict)).toBe(true);
    expect(applyPlan(plan, id, 'later')).toEqual([]);
  });

  it('recognises a session whose values were corrected in the app', () => {
    const edited = structuredClone(stored);
    edited[0].entries[0].sets[0].reps = 11;
    expect(planImport(ledger, edited)[0]).toMatchObject({ conflict: false, action: 'skip' });
  });

  it('warns about different content on a stored date and can merge it', () => {
    const [plan] = planImport(parse('Dec 16\nSmith shoulder press 140lb x5\nDips x12'), stored, {});
    expect(plan).toMatchObject({ conflict: true, action: 'skip', missingSets: 1 });
    const [merged] = applyPlan([{ ...plan, action: 'merge' }], id, 'later');
    expect(merged.id).toBe(plan.existing!.id);
    expect(merged.entries.at(-1)).toMatchObject({ exerciseId: 'ex_dips', sets: [{ reps: 12 }] });
  });

  it('keeps two identical sets when merging', () => {
    const one = applyPlan(planImport(parse('Dec 1\nDips x9'), []), id, '');
    const [plan] = planImport(parse('Dec 1\nDips x9\nDips x9'), one);
    expect(plan.missingSets).toBe(1);
  });
});

import { describe, expect, it } from 'vitest';
import { withoutCopies } from '../src/domain/copies';
import { applyPlan, planImport } from '../src/domain/importPlan';
import { LEDGER, parse } from './helpers';

const DAY = 'Dec 27\nBench press 100lb x5\nBench press 90lb x8\nFlies 60lb x10\n';
const dates = (text: string, picks = {}) =>
  withoutCopies(parse(text).sessions, picks).sessions.map((s) => [
    s.date,
    s.entries.flatMap((e) => e.sets).length,
  ]);

describe('A11: the same day more than once in one paste', () => {
  it('A: keeps one of two that are the same line by line', () => {
    const read = withoutCopies(parse(`${DAY}\n${DAY}\n${DAY}`).sessions, {});
    expect(read).toMatchObject({ repeats: 2, groups: [] });
    expect(read.sessions).toHaveLength(1);
  });

  it('A: also when one of them is saved already', () => {
    const saved = applyPlan(planImport(parse(DAY), []), () => crypto.randomUUID(), '');
    const twice = parse(`${DAY}\n${DAY}`);
    const plan = planImport({ ...twice, sessions: withoutCopies(twice.sessions, {}).sessions }, saved);
    expect(plan.map((p) => p.action)).toEqual(['skip']);
  });

  it('B: asks when one copy has a fix or an extra set, and leaves both out until then', () => {
    for (const other of [DAY.replace('x5', 'x6'), `${DAY}Dips x9\n`]) {
      const text = `${DAY}\n${other}`;
      const { groups, sessions } = withoutCopies(parse(text).sessions, {});
      expect(groups.map((g) => g.map((s) => s.date))).toEqual([['2026-12-27', '2026-12-27']]);
      expect(sessions).toEqual([]);
      const [first, second] = groups[0];
      const kept = (pick: string) => withoutCopies(parse(text).sessions, { [first.id]: pick }).sessions;
      expect(kept(first.id).map((s) => s.id)).toEqual([first.id]);
      expect(kept(second.id).map((s) => s.id)).toEqual([second.id]);
      expect(kept('all')).toHaveLength(2);
    }
  });

  it('B: also with a single set that was fixed', () => {
    expect(withoutCopies(parse('Dec 27\nDips x5\n\nDec 27\nDips x6').sessions, {}).groups).toHaveLength(1);
  });

  it('C: keeps two different workouts of one day', () => {
    expect(dates(`${DAY}\nDec 27\nLeg press 200lb x8\nDips x9`)).toEqual([
      ['2026-12-27', 3],
      ['2026-12-27', 2],
    ]);
  });

  it('D: keeps the same workout on two dates', () => {
    expect(dates(`${DAY.replace('27', '20')}\n${DAY}`)).toEqual([
      ['2026-12-20', 3],
      ['2026-12-27', 3],
    ]);
  });

  it('changes nothing about a year with every day in it once', () => {
    const { sessions } = parse(LEDGER);
    expect(withoutCopies(sessions, {})).toEqual({ sessions, repeats: 0, groups: [] });
  });
});

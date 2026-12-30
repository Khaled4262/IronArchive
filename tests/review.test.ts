import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { GymDb } from '../src/data/db';
import { createRepo } from '../src/data/repo';
import { planImport } from '../src/domain/importPlan';
import { SEED_EXERCISES } from '../src/domain/library';
import { collectQuestions, editSet, type Question } from '../src/domain/review';
import { isOpen } from '../src/domain/session';
import { EX, LEDGER, LIBRARY, parse, parseOne } from './helpers';

let n = 0;
async function setup(text: string) {
  const db = new GymDb(`review-${++n}`);
  const repo = createRepo(db);
  const result = parse(text);
  await repo.importLedger(planImport(result, []), result, SEED_EXERCISES);
  const questions = async () => {
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    return collectQuestions(await db.sessions.orderBy('date').toArray(), exercises);
  };
  const find = async (test: (q: Question) => boolean) => (await questions()).find(test)!;
  const sets = async () =>
    (await db.sessions.orderBy('date').toArray()).flatMap((s) =>
      s.entries.flatMap((e) => e.sets.map((x) => ({ ...x, exerciseId: e.exerciseId }))),
    );
  return { db, repo, questions, find, sets };
}

describe('open questions', () => {
  it('asks about a year of messy notes in a few dozen taps, not one per set', async () => {
    const { questions } = await setup(LEDGER);
    const all = await questions();
    expect(all.length).toBeLessThan(45);
    expect(all.find((q) => q.key.startsWith('unit|ex_incline_db_press'))).toMatchObject({
      suggestUnit: 'kg',
    });
  });

  it('switches a whole group to the other unit without changing the numbers', async () => {
    const { repo, find, sets } = await setup(
      'Sep 1\nIncline DB press 70lb x9\nSep 2\nIncline press 64(32) x9\nIncline press 56(28) x11',
    );
    await repo.answerQuestion(await find((q) => q.code === 'unit'), { kind: 'unit', unit: 'kg' });
    expect((await sets()).map((s) => [s.load, s.unit, s.review])).toEqual([
      [70, 'lb', undefined],
      [32, 'kg', undefined],
      [28, 'kg', undefined],
    ]);
  });

  it('files unsorted sets under the chosen exercise and remembers the name', async () => {
    const { db, repo, find, sets } = await setup('Nov 2\nTbar Stack x9\nTbar Stack x7\nDips x5');
    await repo.answerQuestion(await find((q) => q.code === 'exercise'), {
      kind: 'exercise',
      exerciseId: 'ex_cable_row',
    });
    expect((await sets()).map((s) => s.exerciseId)).toEqual(['ex_cable_row', 'ex_cable_row', 'ex_dips']);
    const later = parse('Nov 11\nTbar 190lb x11', { exercises: await db.exercises.toArray() });
    expect(later.sessions[0].entries[0].exerciseId).toBe('ex_cable_row');
    // The stack weight is a new question now that the machine is known.
    await repo.answerQuestion(await find((q) => q.code === 'stackWeight'), { kind: 'stack', weight: 190 });
    expect((await db.exercises.get('ex_cable_row'))?.stackMaxWeight).toBe(190);
    expect((await sets()).some((s) => s.review)).toBe(false);
  });

  it('reads the line again when the new exercise means something else by the number', async () => {
    const { repo, find, sets } = await setup('Nov 2\nRing thing 45 x9');
    await repo.answerQuestion(await find((q) => q.code === 'exercise'), {
      kind: 'exercise',
      exerciseId: 'ex_dips',
    });
    expect((await sets())[0]).toMatchObject({ addedLoad: 45, reps: 9 });
    expect((await sets())[0].load).toBeUndefined();
  });

  it('takes a question off the list without an answer, and puts it back', async () => {
    const { repo, find, questions, sets } = await setup('Sep 1\nRDL 105 x12\nSep 2\nBlorp 50lb x5');
    const all = await questions();
    const unit = await find((q) => q.code === 'unit');
    const before = await sets();
    await repo.dismissQuestion(unit, true);
    expect(await questions()).toHaveLength(all.length - 1);
    // The number is still unsure, so it stays out of PRs and volume.
    expect((await sets()).every(isOpen)).toBe(true);
    await repo.dismissQuestion(unit, false);
    expect((await questions()).map((q) => q.key)).toEqual(all.map((q) => q.key));
    expect(await sets()).toEqual(before);
  });

  describe('lines corrected in the notes and imported again', () => {
    /** Saves the first text, changes it in the app, then imports the second. */
    async function again(
      first: string,
      second: string,
      change?: (s: Awaited<ReturnType<typeof setup>>) => Promise<void>,
    ) {
      const app = await setup(`Sep 1\n${first}`);
      await change?.(app);
      const run = async () => {
        const next = parse(`Sep 1\n${second}`, { exercises: await app.db.exercises.toArray() });
        const plan = planImport(next, await app.db.sessions.toArray());
        await app.repo.importLedger(plan, next, []);
        return plan[0];
      };
      const plan = await run();
      const lines = (await app.sets()).map((s) => [s.exerciseId, s.rawText, s.unit, isOpen(s)]);
      return { ...app, plan, lines, run };
    }
    const dismissAll = async ({ repo, questions }: Awaited<ReturnType<typeof setup>>) => {
      for (const q of await questions()) await repo.dismissQuestion(q, true);
    };

    it.each([
      ['same numbers', 'RDL 105 x12', 'RDL 105kg x12', 'kg'],
      ['the other unit', 'RDL 105 x12', 'RDL 105lb x12', 'lb'],
      ['another exercise', 'Blorp 105kg x12', 'RDL 105kg x12', 'kg'],
    ])('%s', async (_, first, second, unit) => {
      const { plan, lines, run, questions } = await again(
        `Leg press 155kg x9\n${first}\nDips x9`,
        `Leg press 155kg x9\n${second}\nDips x9`,
        dismissAll,
      );
      expect(plan).toMatchObject({ conflict: false, action: 'merge', correction: { sets: 1 } });
      expect(lines).toEqual([
        ['ex_leg_press', 'Leg press 155kg x9', 'kg', false],
        ['ex_romanian_deadlift', second, unit, false],
        ['ex_dips', 'Dips x9', undefined, false],
      ]);
      expect(await questions()).toEqual([]);
      expect((await run()).action).toBe('skip');
    });

    it('leaves lines alone that were answered or taken off the list', async () => {
      const { plan, sets, questions } = await again(
        'Tbar Stack x9\nBlorp 50lb x5\nRDL 105 x12',
        'Tbar Stack x9\nBlorp 50lb x5\nRDL 105kg x12',
        async (app) => {
          await app.repo.answerQuestion(await app.find((q) => q.name === 'Tbar'), {
            kind: 'exercise',
            exerciseId: 'ex_cable_row',
          });
          await dismissAll(app);
        },
      );
      expect(plan.correction?.sets).toBe(1);
      expect((await sets()).map((s) => [s.exerciseId === 'ex_cable_row', Boolean(s.review)])).toEqual([
        [true, true],
        [false, true],
        [false, false],
      ]);
      expect(await questions()).toEqual([]);
    });

    it('settles a line that was not changed but is understood by now', async () => {
      const app = await setup('Sep 1\nDips x9\nTbar 200lb x9');
      const tbar = { ...EX('Cable row'), aliases: ['tbar'] };
      const next = parse('Sep 1\nDips x9\nTbar 200lb x9', { exercises: [EX('Dips'), tbar] });
      const plan = planImport(next, await app.db.sessions.toArray());
      expect(plan[0]).toMatchObject({ action: 'merge', correction: { sets: 1 } });
      await app.repo.importLedger(plan, next, []);
      expect((await app.sets()).map((s) => [s.exerciseId, isOpen(s)])).toEqual([
        ['ex_dips', false],
        ['ex_cable_row', false],
      ]);
    });

    it('keeps the three sets that "x3" was answered with', async () => {
      const { lines } = await again(
        'Outer thigh x3\nRDL 105 x12',
        'Outer thigh x3\nRDL 105kg x12',
        async (app) =>
          app.repo.answerQuestion(await app.find((q) => q.code === 'setCount'), { kind: 'sets' }),
      );
      expect(lines.map((l) => l[1])).toEqual([
        'Outer thigh x3',
        'Outer thigh x3',
        'Outer thigh x3',
        'RDL 105kg x12',
      ]);
    });

    it.each([
      ['a clear line is missing', 'Dips x9\nRDL 105 x12', 'RDL 105kg x12'],
      ['only the unclear line is missing', 'Dips x9\nRDL 105 x12', 'Dips x9'],
      ['a line was added', 'Dips x9\nRDL 105 x12', 'Dips x9\nRDL 105 x12\nDips x7'],
      ['it is another session', 'Blorp 105kg x12', 'Dips x9\nLeg press 155kg x9'],
      ['it is another short session', 'Blorp 105kg x12', 'Dips x7'],
    ])('changes nothing by itself when %s', async (_, first, second) => {
      const { plan, lines } = await again(first, second);
      expect(plan).toMatchObject({ conflict: true, action: 'skip' });
      expect(lines.map((l) => l[1])).toEqual(first.split('\n'));
    });
  });

  it('turns "x3" into three sets when told so', async () => {
    const { repo, find, sets } = await setup('Jun 8\nOuter thigh x3');
    await repo.answerQuestion(await find((q) => q.code === 'setCount'), { kind: 'sets' });
    expect(await sets()).toHaveLength(3);
    expect((await sets()).every((s) => s.reps === undefined && !s.review)).toBe(true);
  });
});

describe('editing a set', () => {
  it('settles the question the edit answers and completes the set', () => {
    const { set } = parseOne('Cable Side Delt 22lb x144');
    editSet(set, { reps: 14 }, EX('Cable side delt'));
    expect(set.review).toBeUndefined();
    const bare = parseOne('Bench press 155 x').set;
    editSet(bare, { reps: 3 }, LIBRARY.get('ex_flat_barbell_bench'));
    expect(bare.incomplete).toBe(false);
    editSet(bare, { reps: undefined }, LIBRARY.get('ex_flat_barbell_bench'));
    expect(bare).toMatchObject({ incomplete: true });
    expect('reps' in bare).toBe(false);
  });
});

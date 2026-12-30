import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { GymDb } from '../src/data/db';
import { createRepo } from '../src/data/repo';
import { emptyBackup, readBackup, SCHEMA_VERSION } from '../src/domain/backup';
import { planImport } from '../src/domain/importPlan';
import { SEED_EXERCISES } from '../src/domain/library';
import { addNewExercises, updateLibrary } from '../src/domain/libraryUpdate';
import { buildSeed } from '../src/domain/seed';
import type { Exercise, Session, Template } from '../src/domain/types';
import { sessionFacts } from '../src/domain/session';
import { LEDGER, parse } from './helpers';

let db: GymDb;
let repo: ReturnType<typeof createRepo>;
let n = 0;
beforeEach(() => {
  db = new GymDb(`test-${++n}`);
  repo = createRepo(db);
});

async function load(text: string) {
  const result = parse(text);
  await repo.importLedger(planImport(result, await db.sessions.toArray()), result, SEED_EXERCISES);
  return db.sessions.toArray();
}

describe('storage', () => {
  it('starts with the exercise library and default settings', async () => {
    expect(await db.exercises.count()).toBe(SEED_EXERCISES.length);
    expect((await db.settings.get('settings'))?.value.showRecoverySuggestions).toBe(false);
  });

  it('imports the ledger once, and learns the fly stack', async () => {
    await load(LEDGER);
    await load(LEDGER);
    expect(await db.sessions.count()).toBe(82);
    expect((await db.exercises.get('ex_chest_fly'))?.stackMaxWeight).toBe(250);
  });

  it('keeps old and new values when an imported set is edited', async () => {
    const [s] = await load('Dec 16\nDips x17');
    const setId = s.entries[0].sets[0].id;
    await repo.updateSet(s.id, setId, { reps: 1 });
    await repo.updateSet(s.id, setId, { reps: 7 });
    const edits = await db.edits.toArray();
    expect(edits).toHaveLength(1);
    expect(edits[0]).toMatchObject({ field: 'reps', oldValue: 17, newValue: 7, setId });
    await repo.updateSession(s.id, (d) => void (d.date = '2026-12-17'));
    expect((await db.edits.toArray()).map((e) => e.field).sort()).toEqual(['date', 'reps']);
  });

  it('merges exercises without losing sets', async () => {
    await load('Dec 1\nMachine row 200lb x5\nCable row 300lb x5');
    await repo.mergeExercises('ex_machine_row', 'ex_cable_row');
    const [s] = await db.sessions.toArray();
    expect(s.entries.every((e) => e.exerciseId === 'ex_cable_row')).toBe(true);
    const again = parse('Dec 9\nMachine row 210lb x5', { exercises: await db.exercises.toArray() });
    expect(again.sessions[0].entries[0].exerciseId).toBe('ex_cable_row');
  });
});

describe('the library of an earlier version', () => {
  const lib = new Map(SEED_EXERCISES.map((e) => [e.id, e]));
  const old = (id: string, change: Partial<Exercise> & { ledgerName?: string } = {}) => ({
    ...lib.get(id)!,
    aliases: [],
    ...change,
  });
  const before = [
    old('ex_pull_up', {
      name: 'Pull-Up',
      ledgerName: 'Pull ups',
      primaryMuscles: ['lats', 'biceps'],
      secondaryMuscles: ['back', 'forearms'],
    }),
    old('ex_flat_barbell_bench', { name: 'Flat Barbell Bench', stackMaxWeight: 5 }),
    old('ex_deadlift', { name: 'My deadlift', secondaryMuscles: ['abs'] }),
    old('ex_own', { id: 'ex_own', name: 'Narrow grip row', aliases: ['row'] }),
    old('ex_cable_row', { name: 'Cable Row' }),
  ];
  const check = (after: Exercise[]) => {
    const get = (id: string) => after.find((e) => e.id === id)!;
    expect(get('ex_pull_up')).toMatchObject({
      name: 'Pull ups',
      primaryMuscles: ['lats', 'back'],
      secondaryMuscles: ['biceps'],
    });
    expect(get('ex_pull_up')).not.toHaveProperty('ledgerName');
    expect(get('ex_flat_barbell_bench')).toMatchObject({ name: 'Bench press', stackMaxWeight: 5 });
    expect(get('ex_flat_barbell_bench').aliases).toContain('Flat Barbell Bench');
    // What was changed in the app stays, and no name comes to mean two exercises.
    expect(get('ex_deadlift')).toMatchObject({ name: 'My deadlift', secondaryMuscles: ['abs'] });
    expect(get('ex_cable_row').aliases).not.toContain('row');
    expect(get('ex_narrow_grip_row')).toBeUndefined();
    expect(get('ex_incline_barbell')).toBeDefined();
  };

  it('gets the names of the ledger, and running it again changes nothing', () => {
    const after = updateLibrary(before);
    check(after);
    expect(updateLibrary(after)).toEqual(after);
  });

  it('is updated in a stored database and in an older backup, with the sessions as they were', async () => {
    const name = `old-${++n}`;
    const first = new Dexie(name);
    first.version(1).stores({ exercises: 'id, updatedAt', sessions: 'id, date, updatedAt' });
    const day = parse('Dec 1\nPull ups x13').sessions[0];
    await first.table('exercises').bulkAdd(before);
    await first.table('sessions').add(day);
    first.close();
    const now = new GymDb(name);
    check(await now.exercises.toArray());
    expect(await now.sessions.toArray()).toEqual([day]);

    const read = readBackup({ ...emptyBackup(''), version: 2, exercises: before });
    if (!read.ok) throw new Error(read.error);
    check(read.backup.exercises);
  });
});

describe('exercises added in version 4', () => {
  const NAMES = [
    'Guillotine press',
    'Overhead tricep extension',
    'Single overhead tricep extension',
    'Cuffed single overhead tricep extension',
    'Overhead DB tricep extension',
    'Close grip bench press',
  ];
  // A library from before, where one of the new names had already been given to another exercise.
  const extra: Record<string, string[]> = {
    ex_close_grip_smith_bench: ['close grip bench', 'close grip bench press'],
    ex_overhead_cable_tricep_extension: ['Overhead tricep extension'],
  };
  const before = SEED_EXERCISES.filter((e) => !NAMES.includes(e.name)).map((e) => ({
    ...e,
    aliases: [...e.aliases, ...(extra[e.id] ?? [])],
  }));

  it('each go by their own name', () => {
    const after = addNewExercises(before);
    expect(after).toHaveLength(SEED_EXERCISES.length);
    expect(addNewExercises(after)).toEqual(after);
    const text = [...NAMES, 'Single overhead tricep extension cuff'].map((n) => `${n} 50lb x5`).join('\n');
    const { sessions } = parse(`Dec 1\n${text}`, { exercises: after });
    const found = sessions[0].entries.map((e) => after.find((x) => x.id === e.exerciseId)?.name);
    // The last line is the cuffed one again.
    expect(found).toEqual([...NAMES, NAMES[3]]);
  });

  it('reach a stored database and an older backup, and Close grip bench is no longer the Smith one', async () => {
    const name = `v2-${++n}`;
    const first = new Dexie(name);
    first.version(2).stores({ exercises: 'id, updatedAt', sessions: 'id, date, updatedAt' });
    const days = parse(
      'Nov 9\nClose grip bench 55kg x12\nNov 25\nClose grip Smith 125lb x12\nNov 26\nClose grip bench Smith 125lb x9',
      { exercises: before },
    ).sessions;
    expect(days.map((s) => s.entries[0].exerciseId)).toEqual(Array(3).fill('ex_close_grip_smith_bench'));
    await first.table('exercises').bulkAdd(before);
    await first.table('sessions').bulkAdd(days);
    first.close();

    const now = new GymDb(name);
    expect(await now.exercises.count()).toBe(SEED_EXERCISES.length);
    const read = readBackup({ ...emptyBackup(''), version: 3, exercises: before, sessions: days });
    if (!read.ok) throw new Error(read.error);
    expect(read.backup.exercises).toHaveLength(SEED_EXERCISES.length);
    for (const sessions of [await now.sessions.orderBy('date').toArray(), read.backup.sessions]) {
      expect(sessions.map((s) => s.entries[0].exerciseId)).toEqual([
        'ex_close_grip_bench',
        'ex_close_grip_smith_bench',
        'ex_close_grip_smith_bench',
      ]);
      expect(sessions.map((s) => s.entries[0].sets)).toEqual(days.map((s) => s.entries[0].sets));
    }
  });
});

describe('Single overhead tricep cable', () => {
  // As stored in version 4: its own exercise, with a tag for the cuff.
  const OLD = 'ex_single_overhead_cable_tricep';
  const seed = SEED_EXERCISES.find((e) => e.id === 'ex_single_overhead_tricep_extension')!;
  const library = [
    ...SEED_EXERCISES.map((e) =>
      e.id.endsWith('single_overhead_tricep_extension')
        ? { ...e, aliases: [], variationTags: [], separateTags: undefined }
        : e,
    ),
    {
      ...seed,
      id: OLD,
      name: 'Single overhead tricep cable',
      aliases: ['overhead single tricep', 'overhead tricep cuff', 'my cable thing'],
      variationTags: ['cuff', 'wrist handle'],
      separateTags: ['cuff', 'wrist handle'],
      stackMaxWeight: 90,
    },
  ];
  const text = [
    'Nov 29\nOverhead single tricep 35lb x9',
    'Dec 8\nWrist handle single overhead tricep cable 30lb x11',
    'Dec 16\nSingle overhead tricep cable cuff 30lb x12\nSingle overhead tricep cable cuff 25lb x13',
    'Dec 17\nSingle overhead tricep cable 25lb x12\nSingle overhead tricep cable cuff 30lb x13\nDips x5',
  ].join('\n');
  const template = { ...seed, name: 'Arms', exerciseIds: [OLD, 'ex_dips', seed.id], order: 0 };
  const load = (exercises: Exercise[]) => parse(text, { exercises }).sessions;

  const check = async (all: { exercises: Exercise[]; sessions: Session[]; templates: Template[] }) => {
    const live = all.exercises.filter((e) => !e.deletedAt);
    expect(
      live.filter((e) => /single overhead/i.test(e.name)).map((e) => [e.name, e.stackMaxWeight]),
    ).toEqual(
      expect.arrayContaining([
        ['Single overhead tricep extension', 90],
        ['Cuffed single overhead tricep extension', 90],
      ]),
    );
    expect(live.some((e) => e.id === OLD)).toBe(false);
    const plain = live.find((e) => e.id === seed.id)!;
    expect(plain.aliases).toContain('my cable thing');
    expect(plain.variationTags).toEqual([]);
    expect(all.templates[0].exerciseIds).toEqual([seed.id, 'ex_dips']);
    // The same as reading the notes again, so importing them once more changes nothing.
    expect(all.sessions.map((s) => sessionFacts(s).entries)).toEqual(
      load(live).map((s) => sessionFacts(s).entries),
    );
    const cuffed = 'ex_cuffed_single_overhead_tricep_extension';
    expect(all.sessions.map((s) => s.entries.map((e) => e.exerciseId))).toEqual([
      [seed.id],
      [cuffed],
      [cuffed],
      [seed.id, cuffed, 'ex_dips'],
    ]);
    const numbers = (list: Session[]) =>
      list.flatMap((s) => s.entries.flatMap((e) => e.sets.map((x) => [s.date, x.load, x.unit, x.reps])));
    expect(numbers(all.sessions)).toEqual(numbers(load(library)));
  };

  it('is one lift with the extension in a stored database and in an older backup', async () => {
    const sessions = load(library);
    expect(sessions[0].entries[0].exerciseId).toBe(OLD);
    // Back then the wrist handle had a tag of its own.
    for (const set of sessions.flatMap((s) => s.entries.flatMap((e) => e.sets)))
      if (set.tags.length) set.tags = [/wrist/i.test(set.rawText!) ? 'wrist handle' : 'cuff'];
    const name = `v3-${++n}`;
    const first = new Dexie(name);
    first.version(3).stores({
      exercises: 'id, updatedAt',
      sessions: 'id, date, updatedAt',
      templates: 'id, updatedAt',
      goals: 'id, updatedAt',
      pain: 'id, date, updatedAt',
    });
    await first.table('exercises').bulkAdd(library);
    await first.table('sessions').bulkAdd(sessions);
    await first.table('templates').add(template);
    first.close();
    const now = new GymDb(name);
    await check({
      exercises: await now.exercises.toArray(),
      sessions: await now.sessions.orderBy('date').toArray(),
      templates: await now.templates.toArray(),
    });

    const read = readBackup({
      ...emptyBackup(''),
      version: 4,
      exercises: library,
      sessions,
      templates: [template],
    });
    if (!read.ok) throw new Error(read.error);
    await check(read.backup);
    expect(readBackup({ ...emptyBackup(''), version: 4, templates: [null], goals: 5 }).ok).toBe(false);
  });
});

describe('backup', () => {
  it('restores everything into an empty database', async () => {
    await load(LEDGER);
    await repo.add('bodyweight', { date: '2026-12-06', weightLb: 202, fasted: true });
    const file = JSON.parse(JSON.stringify(await repo.exportBackup()));
    const read = readBackup(file);
    if (!read.ok) throw new Error(read.error);
    const other = new GymDb('other');
    await createRepo(other).restoreBackup(read, 'replace');
    for (const table of ['sessions', 'exercises', 'bodyweight', 'edits'] as const) {
      expect(await other.table(table).toArray()).toEqual(await db.table(table).toArray());
    }
  });

  it('merges by newest record and shows counts first', async () => {
    const [s] = await load('Dec 1\nDips x5');
    const backup = await repo.exportBackup();
    backup.sessions = [
      { ...s, title: 'Old', updatedAt: '2020-01-01' },
      { ...s, id: 'new', date: '2026-12-02' },
    ];
    expect((await repo.previewMerge(backup)).sessions).toMatchObject({ added: 1, updated: 0 });
    await repo.restoreBackup({ backup, missing: [] }, 'merge');
    expect((await db.sessions.get(s.id))?.title).toBeUndefined();
    expect(await db.sessions.count()).toBe(2);
  });

  it('migrates the version 1 locked-day file', async () => {
    const read = readBackup({ version: 1, lockedDays: ['2026-09-10'], exportedAt: '2026-11-23T00:00:00Z' });
    expect(read).toMatchObject({
      ok: true,
      from: 1,
      backup: { version: SCHEMA_VERSION, lockedDays: [{ date: '2026-09-10', locked: true }] },
    });
  });

  it('leaves weigh-ins and measurements alone when the file has none', async () => {
    await load('Dec 1\nDips x5');
    await repo.add('bodyweight', { date: '2026-12-06', weightLb: 202, fasted: true });
    await repo.add('measurements', { date: '2026-12-06', site: 'armL', valueIn: 17 });
    const backup = emptyBackup('');
    // One that was deleted there does not take the one here along.
    const later = '2099-01-01T00:00:00.000Z';
    backup.bodyweight = [{ ...(await db.bodyweight.toArray())[0], updatedAt: later, deletedAt: later }];
    const body = async () => [await db.bodyweight.toArray(), await db.measurements.toArray()];
    const before = await body();
    for (const mode of ['merge', 'replace'] as const) {
      await repo.restoreBackup({ backup, missing: [] }, mode);
      expect(await body()).toEqual(before);
    }
    expect(await db.sessions.count()).toBe(0);
    await load('Dec 2\nDips x5');
    expect(await body()).toEqual(before);
  });

  it('never lets an incomplete file replace what is here', async () => {
    await repo.add('bodyweight', { date: '2026-12-06', weightLb: 202 });
    const { bodyweight: _left, ...part } = emptyBackup('');
    for (const input of [part, { ...part, version: 2 }]) {
      const read = readBackup(input);
      expect(read).toMatchObject({ ok: true, missing: ['bodyweight'] });
      if (read.ok) await expect(repo.restoreBackup(read, 'replace')).rejects.toThrow('incomplete');
    }
    expect(await db.bodyweight.count()).toBe(1);
    // A list that is there and empty is a choice, not a gap.
    expect(readBackup(emptyBackup(''))).toMatchObject({ ok: true, missing: [] });
    const days = readBackup({ version: 1, lockedDays: ['2026-09-10'], exportedAt: 'now' });
    expect(days).toMatchObject({ ok: true, missing: expect.not.arrayContaining(['lockedDays']) });
    if (!days.ok) throw new Error(days.error);
    expect(days.missing).toHaveLength(9);
    await repo.restoreBackup(days, 'merge');
    expect([await db.lockedDays.count(), await db.bodyweight.count()]).toEqual([1, 1]);
  });

  it('refuses ids that are empty or there twice, and times that cannot be read', () => {
    const row = { id: 'a', date: '2026-12-01', weightLb: 202, updatedAt: '2026-12-01T10:00:00Z' };
    const read = (...bodyweight: object[]) => readBackup({ ...emptyBackup(''), bodyweight });
    expect(read(row).ok).toBe(true);
    expect(read(row, { ...row, updatedAt: '2026-12-02T10:00:00Z' })).toMatchObject({
      error: '"bodyweight" has the same id twice.',
    });
    for (const change of [
      { id: '' },
      { id: ' ' },
      { updatedAt: 'yesterday' },
      { updatedAt: 5 },
      { deletedAt: 'x' },
    ])
      expect(read({ ...row, ...change }).ok).toBe(false);
  });

  it('compares times by the moment, and writes exactly what the preview counted', async () => {
    const at = (id: string, updatedAt: string, weightLb = 200) => ({
      id,
      date: '2026-12-01',
      weightLb,
      fasted: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt,
    });
    await db.bodyweight.bulkAdd([
      at('same', '2026-12-01T10:00:00.000Z'),
      at('older', '2026-12-01T10:00:00.000Z'),
      at('newer', '2026-12-01T10:00:00.000Z'),
    ]);
    const read = readBackup({
      ...emptyBackup(''),
      bodyweight: [
        at('same', '2026-12-01T12:00:00+02:00', 1),
        at('older', '2026-12-01T11:00:00+02:00', 1),
        at('newer', '2026-12-01T09:00:00-04:00', 1),
        at('new', '2026-12-01T09:00:00Z', 1),
      ],
    });
    if (!read.ok) throw new Error(read.error);
    await db.exercises.delete('ex_dips');
    const plan = await repo.previewMerge(read.backup);
    expect(plan.bodyweight).toMatchObject({ here: 3, added: 1, updated: 1 });
    expect(plan.exercises).toMatchObject({ added: 1, updated: 0 });
    await repo.restoreBackup(read, 'merge');
    const changed = (await db.bodyweight.toArray()).filter((w) => w.weightLb === 1);
    expect(changed.map((w) => w.id).sort()).toEqual(['new', 'newer']);
    expect(changed.find((w) => w.id === 'newer')!.updatedAt).toBe('2026-12-01T13:00:00.000Z');
    expect(await db.exercises.count()).toBe(SEED_EXERCISES.length);
  });

  it.each(['merge', 'replace'] as const)(
    'leaves everything as it was when a %s fails halfway',
    async (mode) => {
      await load('Dec 1\nDips x5');
      await repo.add('bodyweight', { date: '2026-12-06', weightLb: 202 });
      const name = db.name;
      const everything = async (from: GymDb) =>
        Object.fromEntries(
          await Promise.all(from.tables.map(async (t) => [t.name, await t.toArray()] as const)),
        );
      const before = await everything(db);
      const stamps = { createdAt: '2026-12-02T00:00:00Z', updatedAt: '2026-12-02T00:00:00Z' };
      const read = readBackup({
        ...emptyBackup(''),
        bodyweight: [{ id: 'w', date: '2026-12-02', weightLb: 200, ...stamps }],
        goals: [{ id: 'g', ...stamps }],
      });
      if (!read.ok) throw new Error(read.error);
      let written = 0;
      db.bodyweight.hook('creating', () => void written++);
      db.goals.hook('creating', () => {
        throw new Error('Disk full');
      });
      await expect(repo.restoreBackup(read, mode)).rejects.toThrow();
      expect(written).toBe(1);
      db.close();
      const again = new GymDb(name);
      expect(await everything(again)).toEqual(before);
      again.close();
    },
  );

  it('refuses files it cannot read, and leaves data alone', async () => {
    expect(readBackup([]).ok).toBe(false);
    expect(readBackup({ version: 99 }).ok).toBe(false);
    expect(readBackup({ ...emptyBackup(''), sessions: [{ id: 'a', date: 'soon', entries: [] }] }).ok).toBe(
      false,
    );
    expect(readBackup({ ...emptyBackup(''), sessions: {} }).ok).toBe(false);
    const sets = [{ id: 's', tags: [], load: '180' }];
    const day = { id: 'a', date: '2026-12-01', entries: [{ sets }] };
    expect(readBackup({ ...emptyBackup(''), sessions: [day] }).ok).toBe(false);
  });

  it('leaves out a weigh-in that cannot be real and reads the rest', () => {
    const rows = [180, 0, -180, 1e9, '180', undefined].map((weightLb, id) => ({
      id: String(id),
      date: '2026-12-01',
      weightLb,
    }));
    const read = readBackup({ ...emptyBackup(''), bodyweight: rows });
    expect(read).toMatchObject({ ok: true, skipped: 5, backup: { bodyweight: [{ weightLb: 180 }] } });
  });

  it('leaves out settings that would stop the app from drawing', () => {
    const read = readBackup({
      ...emptyBackup(''),
      settings: { timeZone: 'Mars/Base', theme: 'pink', weeklySetTargets: 'yes', displayUnit: 'kg' },
    });
    expect(read).toMatchObject({ ok: true, backup: { settings: { displayUnit: 'kg' } } });
    expect(read.ok && Object.keys(read.backup.settings)).toEqual(['displayUnit']);
  });

  it('builds the same seed twice, with templates and no invented locked days', () => {
    const personal = {
      weighIns: [{ date: '2026-12-06', weightLb: 202 }],
      goals: [],
      templates: [{ name: 'Legs', fromDates: ['2026-12-22'] }],
    };
    const make = () => buildSeed(LEDGER, personal, '2026-12-23T00:00:00Z').backup;
    expect(make()).toEqual(make());
    expect(make().templates[0].exerciseIds).toContain('ex_leg_press');
    expect(make().lockedDays).toEqual([]);
    expect(make().sessions.map(sessionFacts)).toEqual(parse(LEDGER).sessions.map(sessionFacts));
    expect(readBackup(JSON.parse(JSON.stringify(make()))).ok).toBe(true);
  });
});

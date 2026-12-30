import 'fake-indexeddb/auto';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GymDb } from '../src/data/db';
import { createRepo } from '../src/data/repo';
import { emptyBackup, readBackup } from '../src/domain/backup';
import { applyPlan, planImport, type ImportAction } from '../src/domain/importPlan';
import { SEED_EXERCISES } from '../src/domain/library';
import { yearRecap } from '../src/domain/recap';
import { failedSets, logged } from '../src/domain/session';
import { bodyweightOn, setReps, setVolumeLb } from '../src/domain/strength';
import type { Session } from '../src/domain/types';
import { EX, LIBRARY, parse, session, set } from './helpers';

/** One test or more for each bug in AUDIT.md, by its number there. */
let n = 0;
const open = () => {
  const db = new GymDb(`audit${++n}`);
  return { db, repo: createRepo(db) };
};
const lines = (sessions: Session[]) =>
  sessions.map((s) => s.entries.flatMap((e) => e.sets.map((x) => x.rawText)).sort()).sort();

describe('A01: gym.md after a merge', () => {
  const page = (...rules: string[]) => ['## Sets for each exercise', '### Chest', ...rules].join('\n');
  const text = page('1. Dips (1 Chest and Tricep, 0.5 Front delt)', '2. Flies (1 Chest)');

  it.each([
    ['Flies', 'Dips'],
    ['Dips', 'Flies'],
  ])('%s merged into %s keeps the rule of the one that stays', async (from, into) => {
    const { db, repo } = open();
    await repo.applyGymRules(text);
    const muscles = async () => (await db.exercises.get(EX(into).id))!.primaryMuscles;
    const before = await muscles();
    await repo.mergeExercises(EX(from).id, EX(into).id);
    for (let i = 0; i < 3; i++) {
      expect(await repo.applyGymRules(text)).toEqual({ changed: 0, unread: [] });
      expect(await muscles()).toEqual(before);
    }
    db.close();
  });
});

describe('A02: two sessions of one date in one import', () => {
  const add = async (saved: string, incoming: string, actions: ImportAction[]) => {
    const { db, repo } = open();
    const first = parse(saved);
    await repo.importLedger(planImport(first, []), first, []);
    const result = parse(incoming);
    const choices = Object.fromEntries(result.sessions.map((s, i) => [s.id, actions[i]]));
    const plan = planImport(result, (await db.sessions.toArray()).map(logged), choices);
    await repo.importLedger(plan, result, []);
    const all = await db.sessions.toArray();
    db.close();
    return { missing: plan.map((p) => p.missingSets), saved: lines(all) };
  };
  const two = 'Dec 1\nBench press 100lb x5\nDips x5\nDec 1\nLeg press 200kg x6\nDips x5';

  it('adds the sets of both to the one that is saved', async () => {
    expect(await add('Dec 1\nDips x5', two, ['merge', 'merge'])).toEqual({
      missing: [1, 2],
      saved: [['Bench press 100lb x5', 'Dips x5', 'Dips x5', 'Leg press 200kg x6']],
    });
  });
  it('replaces the saved one and keeps both new ones', async () => {
    expect((await add('Dec 1\nFlies 90lb x5', two, ['replace', 'replace'])).saved).toEqual([
      ['Bench press 100lb x5', 'Dips x5'],
      ['Dips x5', 'Leg press 200kg x6'],
    ]);
  });
  it.each([[['replace', 'merge'] as ImportAction[]], [['merge', 'replace'] as ImportAction[]]])(
    'loses no new set with %s',
    async (actions) => {
      const [only] = (await add('Dec 1\nFlies 90lb x5', two, actions)).saved;
      expect(only).toEqual(expect.arrayContaining(['Bench press 100lb x5', 'Leg press 200kg x6', 'Dips x5']));
      expect(only).not.toContain('Flies 90lb x5');
    },
  );
  it('gives each saved session one of the new ones', async () => {
    const saved = 'Dec 1\nFlies 90lb x5\nDec 1\nHack squat 100kg x5';
    const both = (await add(saved, two, ['merge', 'merge'])).saved;
    expect(both.map((s) => s.length)).toEqual([3, 3]);
    expect(both.flat().sort()).toEqual([
      'Bench press 100lb x5',
      'Dips x5',
      'Dips x5',
      'Flies 90lb x5',
      'Hack squat 100kg x5',
      'Leg press 200kg x6',
    ]);
  });
  it('corrects an unclear session after another one of that day was matched by date', async () => {
    const { saved } = await add(
      'Dec 1\nZorp 40lb x5\nZorp 50lb x4',
      'Dec 1\nBench press 100lb x9\nDec 1\nLeg press 40lb x5\nLeg press 50lb x4',
      ['merge', 'merge'],
    );
    expect(saved.flat().sort()).toEqual(['Bench press 100lb x9', 'Leg press 40lb x5', 'Leg press 50lb x4']);
  });
});

describe('A04: a damaged backup', () => {
  const stamps = { createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' };
  const mended = (change: object) => {
    const read = readBackup(JSON.parse(JSON.stringify({ ...emptyBackup(''), ...change })));
    if (!read.ok) throw new Error(read.error);
    return read.backup;
  };

  it('gets safe values for what an exercise lacks, and the built-in ones where there are any', () => {
    const { exercises } = mended({
      exercises: [
        { id: 'x', ...stamps },
        { id: 'ex_dips', name: 'Dips', primaryMuscles: ['chest', 'nose'], loadKind: 5, ...stamps },
      ],
    });
    expect(exercises[0]).toMatchObject({
      name: 'x',
      aliases: [],
      primaryMuscles: [],
      secondaryMuscles: [],
      variationTags: [],
      loadKind: 'external',
      defaultUnit: 'lb',
      loadIncrement: 5,
      archived: false,
    });
    expect(exercises[1]).toMatchObject({ primaryMuscles: ['chest'], loadKind: 'bodyweightPlus' });
  });

  it('gets ids, and loses what is of the wrong kind, inside a session', () => {
    const { sessions } = mended({
      sessions: [
        {
          id: 's',
          date: '2026-12-01',
          title: { a: 1 },
          notes: 5,
          bodyweightLbAtSession: null,
          entries: [
            { sets: [{ tags: ['cuff', 5], load: 5, reps: null, unit: 'stone', review: 'x' }] },
            { id: 'e', exerciseId: 'ex_dips', sets: [{ id: 'q', tags: [] }] },
            { id: 'e', exerciseId: 'ex_dips', sets: [{ id: 'q', tags: [], review: [{ code: 'unit' }] }] },
          ],
        },
      ],
    });
    const [s] = sessions;
    expect(s).not.toHaveProperty('title');
    expect(s).not.toHaveProperty('notes');
    expect(s).not.toHaveProperty('bodyweightLbAtSession');
    expect(s).toMatchObject({ source: 'import', createdAt: expect.any(String) });
    expect(s.entries[0]).toMatchObject({ exerciseId: 'ex_unsorted', id: expect.any(String) });
    expect(s.entries[0].sets[0]).toEqual({
      id: expect.any(String),
      order: 0,
      setType: 'normal',
      load: 5,
      tags: ['cuff'],
      incomplete: false,
      failed: false,
    });
    expect(s.entries[2].sets[0].review).toEqual([{ code: 'unit', message: '' }]);
    expect(new Set(s.entries.map((e) => e.id)).size).toBe(3);
    expect(new Set(s.entries.flatMap((e) => e.sets.map((x) => x.id))).size).toBe(3);
  });

  it('loses settings of the wrong kind, and keeps a measurement of an unknown place', () => {
    const { settings, measurements } = mended({
      settings: {
        gymRules: [],
        weeklySetTargets: { legs: 'x', back: 9 },
        fallbackBodyweightLb: '190',
        chartExerciseId: 5,
        lastBackupAt: '2026-12-01T00:00:00Z',
      },
      measurements: [{ id: 'm', date: '2026-12-01', site: 'nose', valueIn: 2, ...stamps }],
    });
    expect(settings).toEqual({ weeklySetTargets: { back: 9 }, lastBackupAt: '2026-12-01T00:00:00Z' });
    expect(measurements).toMatchObject([{ site: 'other', note: 'nose', valueIn: 2 }]);
  });

  it('changes nothing in a file that is whole', () => {
    const whole = {
      exercises: SEED_EXERCISES.map((e) => ({ ...e, ...stamps })),
      sessions: parse('Dec 1\nBench press 100lb x5\nZorp 5 x5\nRow x').sessions.map((s) => ({
        ...s,
        ...stamps,
      })),
    };
    expect(mended(whole)).toMatchObject(JSON.parse(JSON.stringify(whole)));
    expect(mended(whole).sessions).toEqual(JSON.parse(JSON.stringify(whole.sessions)));
    expect(mended(whole).exercises).toEqual(JSON.parse(JSON.stringify(whole.exercises)));
  });
});

describe('A07: the server', () => {
  it('answers 404 for a file that goes missing, and stays up', async () => {
    const root = mkdtempSync(join(tmpdir(), 'gym-serve-'));
    cpSync('public/icon.svg', join(root, 'icon.svg'));
    const page = join(root, 'index.html');
    // Its own port for each run, so two copies of the project can be tested at once.
    const port = 4200 + (process.pid % 700);
    const server = spawn(process.execPath, ['serve.mjs', root, `--port=${port}`], { stdio: 'pipe' });
    const ask = () =>
      new Promise<number | undefined>((done) => {
        get({ port, host: 'localhost', path: '/', agent: false }, (r) => {
          r.resume();
          r.on('close', () => done(r.statusCode));
        }).on('error', () => done(undefined));
      });
    try {
      await new Promise((ready) => server.stdout.once('data', ready));
      let working = true;
      const seen = new Set<number | undefined>();
      const load = async () => {
        while (working) seen.add(await ask());
      };
      const loads = Array.from({ length: 6 }, load);
      for (const end = Date.now() + 2500; Date.now() < end;) {
        writeFileSync(page, 'x'.repeat(500));
        await new Promise((next) => setImmediate(next));
        rmSync(page, { force: true });
        await new Promise((next) => setImmediate(next));
      }
      working = false;
      await Promise.all(loads);
      expect(server.exitCode).toBeNull();
      expect([...seen].filter((code) => code !== 200 && code !== 404)).toEqual([]);
    } finally {
      server.kill();
      rmSync(root, { recursive: true, force: true });
    }
  }, 20_000);
});

describe('A09: the Bodyweight line in notes', () => {
  const day = (value: string) => parse(`Dec 1\nBodyweight: ${value}\nDips x5`);
  it('reads lb and kg', () => {
    for (const [value, lb] of [
      ['200', 200],
      ['200.5 lb', 200.5],
      ['100 kg', 220.462],
      ['100kgs', 220.462],
    ] as const)
      expect(day(value).sessions[0].bodyweightLbAtSession).toBeCloseTo(lb);
  });
  it.each(['', 'unknown', '0', 'about 200'])('names a line it cannot read: "%s"', (value) => {
    const { sessions, unresolved } = day(value);
    expect(sessions[0]).not.toHaveProperty('bodyweightLbAtSession');
    expect(unresolved).toMatchObject([{ line: 2 }]);
  });
  it('passes over a broken value that is already saved', () => {
    const broken = { ...session('2026-12-01', 'Dips', { reps: 5 }), bodyweightLbAtSession: NaN };
    expect(bodyweightOn('2026-12-01', [], broken, 200)).toBe(200);
    expect(bodyweightOn('2026-12-01', [], broken)).toBeUndefined();
  });
});

describe('A08: several measurements at once', () => {
  it('are saved all or not at all', async () => {
    const { db, repo } = open();
    await db.open();
    let written = 0;
    db.measurements.hook('creating', () => {
      if (++written === 2) throw new Error('Disk full');
    });
    const row = { date: '2026-12-01', site: 'armL', valueIn: 15 };
    await expect(repo.addAll('measurements', [row, { ...row, site: 'armR' }])).rejects.toThrow();
    expect(await db.measurements.count()).toBe(0);
    db.close();
  });
});

describe('A12: volume counts both sides', () => {
  const single = EX('Single leg extension');
  it('of a one-arm or one-leg set with one number of reps', () => {
    expect(setVolumeLb(set({ load: 100, reps: 8 }), single)).toBe(1600);
    expect(setReps(set({ load: 100, reps: 8 }), single)).toBe(16);
    const drop = set({ load: 100, reps: 8, setType: 'drop', segments: [{ load: 50, unit: 'lb', reps: 4 }] });
    expect(setVolumeLb(drop, single)).toBe(2000);
  });
  it('and no side twice', () => {
    expect(setVolumeLb(set({ load: 100, reps: 8, repsLeft: 7 }), single)).toBe(1500);
    expect(setReps(set({ load: 100, reps: 8, repsLeft: 7 }), single)).toBe(15);
    expect(setVolumeLb(set({ load: 100, reps: 8 }), EX('Leg extension'))).toBe(800);
    const each = { load: 30, perHand: true, reps: 8 };
    expect(setVolumeLb(set(each), EX('Seated dumbbell curl'))).toBe(480);
    expect(setVolumeLb(set({ ...each, repsLeft: 7 }), EX('Seated dumbbell curl'))).toBe(450);
  });
});

describe('A14: failed sets', () => {
  const { sessions } = parse(
    'Dec 1\nDeadlift 200kg x5\nDeadlift 240kg x fail (half way)\n\nDec 3\nBench press 300lb x fail\nDips x9',
  );
  it('are in no number of Year Recap', () => {
    const r = yearRecap(2026, { sessions, exercises: LIBRARY, weighIns: [] });
    expect([r.sets, r.reps, r.logged]).toEqual([2, 14, 2]);
    expect(r.favorites.map((f) => [f.exerciseId, f.sets, f.sessions])).toEqual([
      ['ex_deadlift', 1, 1],
      ['ex_dips', 1, 1],
    ]);
  });
  it('are listed by day, newest first', () => {
    expect(
      failedSets(sessions).map((s) => [s.date, s.entries.map((e) => [e.exerciseId, e.sets.length])]),
    ).toEqual([
      ['2026-12-03', [['ex_flat_barbell_bench', 1]]],
      ['2026-12-01', [['ex_deadlift', 1]]],
    ]);
  });
});

describe('A21: an open question about the unit', () => {
  it('is still open after the same notes are imported again', () => {
    const text =
      'May 1\nBench press 45 x8\nBench press 55 x8\n\nMay 5\nBench press 60kg x5\nBench press 65kg x5\nBench press 62kg x5';
    const first = parse(text);
    const open = (list: Session[]) =>
      list.flatMap((s) => s.entries.flatMap((e) => e.sets)).filter((s) => s.review).length;
    const stored = applyPlan(planImport(first, []), () => crypto.randomUUID(), '');
    expect(open(stored)).toBeGreaterThan(0);
    // What the app knows by now makes the same number look right, though nobody has said so.
    const again = parse(text, { knownLoads: { ex_flat_barbell_bench: [45, 55] } });
    expect(open(again.sessions)).toBeLessThan(open(stored));
    expect(planImport(again, stored).map((p) => [p.action, p.correction])).toEqual([
      ['skip', undefined],
      ['skip', undefined],
    ]);
  });
});

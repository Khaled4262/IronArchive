import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { GymDb } from '../src/data/db';
import { createRepo } from '../src/data/repo';
import { emptyBackup, LISTS, readBackup, type Backup } from '../src/domain/backup';
import { planImport } from '../src/domain/importPlan';
import { SEED_EXERCISES } from '../src/domain/library';
import { findPrs } from '../src/domain/prs';
import { yearRecap } from '../src/domain/recap';
import { logged } from '../src/domain/session';
import { sessionVolumeLb } from '../src/domain/strength';
import { LISTED_MUSCLES, setsPer } from '../src/domain/volume';
import { readExport, writeExport } from '../src/ui/exportFile';
import { LIBRARY, parse } from './helpers';

/** Made-up numbers. What the app does with them must not change without a reason. */
const NOTES = `Dec 1
Bench press 100lb x5
Bench press 110lb x3
Dips +20lb x8
Single leg curl 30kg x10

Dec 8
Bench press 120lb x2
Incline DB press 100(50) x10
Farmer walk 100kg 40m
Bench press 130lb x0`;

const stamps = { createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z' };
const one = { id: 'one', ...stamps };

/** One record in every list, as a full export has them. */
const full = (): Backup => ({
  ...emptyBackup('2026-12-09T00:00:00.000Z'),
  exercises: SEED_EXERCISES,
  sessions: parse(NOTES).sessions.map((s, i) => ({ ...s, ...stamps, id: `s${i}` })),
  bodyweight: [{ ...one, date: '2026-12-01', weightLb: 200, fasted: true }],
  lockedDays: [{ ...one, date: '2026-12-01', locked: true }],
  measurements: [{ ...one, date: '2026-12-01', site: 'armL', valueIn: 15 }],
  pain: [{ ...one, date: '2026-12-01', area: 'elbow', score0to10: 2, context: 'daily' }],
  goals: [{ ...one, type: 'bodyweight', target: 190, unit: 'lb', metric: 'weight' }],
  templates: [{ ...one, name: 'Push', exerciseIds: ['ex_dips'], order: 0 }],
  edits: [{ id: 'one', sessionId: 's0', field: 'title', oldValue: 'a', newValue: 'b', at: stamps.updatedAt }],
  settings: { displayUnit: 'kg', timeZone: 'Europe/Paris' },
});

const read = (file: unknown) => {
  const result = readBackup(JSON.parse(JSON.stringify(file)));
  if (!result.ok) throw new Error(result.error);
  return result;
};
let n = 0;
const empty = () => {
  const db = new GymDb(`capture${++n}`);
  return { db, repo: createRepo(db) };
};

describe('the numbers of a few sessions', () => {
  const sessions = full().sessions.map(logged);
  const ctx = { exercises: LIBRARY, weighIns: full().bodyweight };

  it('has the same volume, sets per muscle and PRs', () => {
    expect(sessions.map((s) => sessionVolumeLb(s, ctx))).toEqual([
      expect.closeTo(100 * 5 + 110 * 3 + 220 * 8 + 30 * 2.20462 * 20),
      120 * 2 + 50 * 2 * 10,
    ]);
    const { groups } = setsPer(LISTED_MUSCLES, sessions, LIBRARY, '2026-01-01', '2026-12-31');
    // The failed set counts nowhere. Incline DB press has front delts as a main muscle until gym.md is read.
    expect(groups).toMatchObject({ Chest: 5, 'Front delts': 3, Hamstrings: 1, Forearms: 1, Lats: 0 });
    expect(findPrs(sessions, LIBRARY).map((p) => [p.sessionId, p.variant])).toEqual([
      ['s1', 'ex_flat_barbell_bench'],
    ]);
  });

  it('has the same recap', () => {
    const recap = yearRecap(2026, { sessions, ...ctx });
    expect(recap).toMatchObject({ logged: 2, reps: 48 });
    expect(recap.heaviest[0]).toMatchObject({ exerciseId: 'ex_flat_barbell_bench', loadLb: 120 });
  });
});

describe('old and new backups', () => {
  it.each([2, 3, 4, 5, 6])(
    'version %i brings back every list and can replace everything',
    async (version) => {
      const { db, repo } = empty();
      const file = read({ ...full(), version });
      expect(file).toMatchObject({ from: version, missing: [], skipped: 0 });
      await repo.restoreBackup(file, 'replace');
      const back = await repo.exportBackup();
      for (const list of LISTS.filter((l) => l !== 'exercises')) expect(back[list]).toEqual(full()[list]);
      expect(back.exercises.map((e) => e.id).sort()).toEqual(SEED_EXERCISES.map((e) => e.id).sort());
      expect(back.settings).toMatchObject({ displayUnit: 'kg', timeZone: 'Europe/Paris' });
      db.close();
    },
  );

  it('an export, read again, is the same data, and merging it changes nothing', async () => {
    const { db, repo } = empty();
    await repo.restoreBackup(read(full()), 'replace');
    const before = await repo.exportBackup();
    const file = readExport(writeExport(before, '2026-12-09'));
    if (!file || 'error' in file) throw new Error(file?.error);
    expect(file.backup).toEqual(before);
    const plan = await repo.previewMerge(file.backup);
    for (const list of LISTS) expect(plan[list]).toMatchObject({ added: 0, updated: 0 });
    db.close();
  });
});

describe('importing notes', () => {
  it('adds each session once', async () => {
    const { db, repo } = empty();
    for (const saved of [2, 0]) {
      const result = parse(NOTES);
      const plan = planImport(result, await db.sessions.toArray());
      expect(await repo.importLedger(plan, result, [])).toBe(saved);
    }
    expect(await db.sessions.count()).toBe(2);
    db.close();
  });
});

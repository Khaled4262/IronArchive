import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDb } from '../src/data/db';
import { createRepo } from '../src/data/repo';
import { emptyBackup, type Backup } from '../src/domain/backup';
import type { Keep } from '../src/domain/twins';
import { DEFAULT_SETTINGS } from '../src/domain/library';
import { parse } from './helpers';

let db: GymDb;
let repo: ReturnType<typeof createRepo>;
let n = 0;
beforeEach(async () => {
  db = new GymDb(`twins-${n++}`);
  await db.open();
  repo = createRepo(db);
});

const at = '2026-12-01T00:00:00.000Z';
const stamps = { createdAt: at, updatedAt: at };
/** Sessions of a text, each under its own id. */
const sessions = (text: string, name: string) =>
  parse(text).sessions.map((s, i) => ({ ...s, ...stamps, id: `${name}${i}` }));
const file = (part: Partial<Backup>): Backup => ({ ...emptyBackup(at), ...part });
const merge = (backup: Backup, picks?: Record<string, Keep>) =>
  repo.restoreBackup({ backup, missing: [] }, 'merge', picks);
const live = async (table: 'sessions' | 'bodyweight' | 'measurements') =>
  (await db.table(table).toArray())
    .filter((r) => !r.deletedAt)
    .map((r) => r.id)
    .sort();

const DAY = 'Dec 1\nBench press 100lb x5\nDips x9';
const weigh = (id: string, date: string, weightLb: number) => ({
  id,
  date,
  weightLb,
  fasted: true,
  ...stamps,
});

describe('merging a file whose days are here under other ids', () => {
  it('reads an identical day once, with its edit history', async () => {
    await db.sessions.bulkAdd(sessions(DAY, 'here'));
    const edit = { id: 'e', sessionId: 'file0', field: 'title', oldValue: 1, newValue: 2, at };
    const backup = file({ sessions: sessions(DAY, 'file'), edits: [edit] });
    expect(await repo.previewMerge(backup)).toMatchObject({
      repeats: 1,
      unpicked: false,
      sessions: { added: 0 },
      edits: { added: 0 },
    });
    await merge(backup);
    expect(await live('sessions')).toEqual(['here0']);
    expect(await db.edits.count()).toBe(0);
  });

  it('asks about a day with a difference, and writes nothing before the answer', async () => {
    await db.sessions.bulkAdd(sessions(DAY, 'here'));
    const backup = file({
      sessions: sessions(DAY.replace('x5', 'x6'), 'file'),
      goals: [{ id: 'g', ...stamps } as never],
    });
    const plan = await repo.previewMerge(backup);
    expect(plan).toMatchObject({ unpicked: true, repeats: 0 });
    expect(plan.differing.sessions).toMatchObject([{ here: { id: 'here0' }, file: { id: 'file0' } }]);
    await expect(merge(backup)).rejects.toThrow('none was picked');
    expect([await live('sessions'), await db.goals.count()]).toEqual([['here0'], 0]);
  });

  it.each([
    ['here', ['here0']],
    ['file', ['file0']],
    ['both', ['file0', 'here0']],
  ] as const)('keeps what was picked: %s', async (keep, ids) => {
    await db.sessions.bulkAdd(sessions(DAY, 'here'));
    const backup = file({ sessions: sessions(DAY.replace('x5', 'x6'), 'file') });
    await merge(backup, { file0: keep });
    expect(await live('sessions')).toEqual(ids);
    // What was replaced is only marked as deleted, and the same file does not bring it back.
    expect(await db.sessions.get('here0')).toBeDefined();
    await merge(backup, { file0: keep });
    expect(await live('sessions')).toEqual(ids);
  });

  it('keeps another workout of that day, and the same workout on another day', async () => {
    await db.sessions.bulkAdd(sessions(DAY, 'here'));
    const other = sessions('Dec 1\nLeg press 200kg x8\nCalves 100lb x9', 'legs');
    const backup = file({ sessions: [...other, ...sessions(DAY.replace('Dec 1', 'Dec 2'), 'next')] });
    expect(await repo.previewMerge(backup)).toMatchObject({ unpicked: false, repeats: 0 });
    await merge(backup);
    expect(await live('sessions')).toEqual(['here0', 'legs0', 'next0']);
  });

  it('asks if only the note, or only the word that there was a workout, is different', async () => {
    const [s] = sessions(DAY, 'here');
    await db.sessions.add(s);
    const noted = { ...s, id: 'noted', notes: 'Slept badly' };
    const bare = { ...s, id: 'bare', entries: [], isPlaceholder: true };
    const { differing } = await repo.previewMerge(file({ sessions: [noted, bare] }));
    expect(differing.sessions.map((t) => t.file.id)).toEqual(['noted', 'bare']);
  });

  it('leaves two sessions alone that are both in the file under the same ids', async () => {
    const pair = [...sessions(DAY, 'a'), ...sessions(DAY.replace('x5', 'x6'), 'b')];
    await db.sessions.add(pair[0]);
    const backup = file({ sessions: pair });
    expect(await repo.previewMerge(backup)).toMatchObject({ unpicked: false, sessions: { added: 1 } });
    await merge(backup);
    expect(await live('sessions')).toEqual(['a0', 'b0']);
  });

  it('does not count a deleted day as here', async () => {
    const [s] = sessions(DAY, 'here');
    await db.sessions.add({ ...s, deletedAt: at });
    await merge(file({ sessions: sessions(DAY, 'file') }));
    expect(await live('sessions')).toEqual(['file0']);
  });

  it('does the same for weigh-ins and measurements', async () => {
    const arm = (id: string, valueIn: number, site: 'armL' | 'armR' = 'armL') => ({
      id,
      date: '2026-12-01',
      site,
      valueIn,
      ...stamps,
    });
    await db.bodyweight.bulkAdd([weigh('w1', '2026-12-01', 200), weigh('w2', '2026-12-02', 201)]);
    await db.measurements.bulkAdd([arm('m1', 15), arm('m2', 15.5, 'armR')]);
    const backup = file({
      bodyweight: [
        weigh('f1', '2026-12-01', 200),
        weigh('f2', '2026-12-02', 199),
        weigh('f3', '2026-12-03', 198),
      ],
      measurements: [arm('g1', 15), arm('g2', 16, 'armR')],
    });
    const plan = await repo.previewMerge(backup);
    expect(plan).toMatchObject({ repeats: 2, unpicked: true, bodyweight: { added: 1 } });
    await merge(backup, { f2: 'file', g2: 'here' });
    expect(await live('bodyweight')).toEqual(['f2', 'f3', 'w1']);
    expect(await live('measurements')).toEqual(['m1', 'm2']);
  });

  it('never removes a record that the file has too, only adds the one next to it', async () => {
    await db.bodyweight.add(weigh('here', '2026-12-01', 200));
    await db.sessions.bulkAdd(sessions(DAY, 'here'));
    const backup = file({
      bodyweight: [weigh('f1', '2026-12-01', 201), weigh('f2', '2026-12-01', 200)],
      sessions: [...sessions(DAY.replace('x5', 'x6'), 'fix'), ...sessions(DAY, 'same')],
    });
    expect(await repo.previewMerge(backup)).toMatchObject({ repeats: 2, unpicked: false });
    await merge(backup, { f1: 'file', fix0: 'file' });
    expect(await live('bodyweight')).toEqual(['f1', 'here']);
    expect(await live('sessions')).toEqual(['fix0', 'here0']);
  });

  it('keeps the one here if it was picked over any of several in the file', async () => {
    await db.bodyweight.add(weigh('here', '2026-12-01', 200));
    const backup = file({ bodyweight: [weigh('f1', '2026-12-01', 201), weigh('f2', '2026-12-01', 202)] });
    await merge(backup, { f1: 'here', f2: 'file' });
    expect(await live('bodyweight')).toEqual(['f2', 'here']);
    await merge(backup, { f1: 'file' });
    expect(await live('bodyweight')).toEqual(['f1', 'f2']);
  });

  it('asks nothing for an empty app or for a replace', async () => {
    const backup = file({ sessions: [...sessions(DAY, 'a'), ...sessions(DAY.replace('x5', 'x6'), 'b')] });
    await merge(backup);
    expect(await live('sessions')).toEqual(['a0', 'b0']);
    await repo.restoreBackup({ backup: file({ sessions: sessions(DAY, 'c') }), missing: [] }, 'replace');
    expect(await live('sessions')).toEqual(['c0']);
  });
});

it('starts in the time zone of the computer', () => {
  expect(DEFAULT_SETTINGS.timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
});

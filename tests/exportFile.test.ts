import { describe, expect, it } from 'vitest';
import { emptyBackup, type Backup } from '../src/domain/backup';
import { SEED_EXERCISES } from '../src/domain/library';
import { readExport, writeExport } from '../src/ui/exportFile';
import { CORRECTED, LEDGER, parse, session } from './helpers';

const at = '2026-12-29T05:00:00.000Z';
const stamps = { createdAt: at, updatedAt: at };
const bench = session('2026-12-28', 'Bench press', {
  load: 275,
  reps: 4,
  tags: ['close grip'],
  note: 'slow',
});
const TRICKY = 'line one\n```\n```json gym-tracker\n{}\n```\n# Gym tracker "quoted" \\ \u2028 é';
const backup: Backup = {
  ...emptyBackup(at),
  exercises: SEED_EXERCISES.map((e) => ({ ...e, ...stamps })),
  sessions: [
    ...parse(CORRECTED).sessions.map((s) => ({ ...s, ...stamps })),
    { ...bench, ...stamps, notes: TRICKY },
    { ...session('2026-12-27', 'Bench press', { load: 1, reps: 1 }), id: 'gone', ...stamps, deletedAt: at },
  ],
  bodyweight: [
    { id: 'w1', date: '2026-12-24', weightLb: 206, fasted: true, ...stamps },
    { id: 'w2', date: '2026-12-25', weightLb: 204.5, fasted: false, note: TRICKY, ...stamps },
    { id: 'w3', date: '2026-12-26', weightLb: 199, fasted: false, ...stamps, deletedAt: at },
  ],
  measurements: [{ id: 'm1', date: '2026-12-25', site: 'armL', valueIn: 17.25, ...stamps }],
  settings: { theme: 'light', displayUnit: 'kg' },
};
const text = writeExport(backup, '2026-12-29');

describe('an export', () => {
  it('can be read by a person, newest first and without what was deleted', () => {
    expect(text).toMatch(/^# Gym tracker export, Dec 29, 2026\n/);
    expect(text).toMatch(
      /## Weigh-ins\n\n- Dec 25, 2026: 204\.5 lb \(line one .*\)\n- Dec 24, 2026: 206 lb, fasted\n\n/,
    );
    expect(text).toContain('## Body measurements\n\n- Dec 25, 2026: Left arm 17.25 in\n');
    expect(text).toContain('- Bench press: 275 lb × 4 (close grip, slow)');
    expect(text.slice(0, text.indexOf('## Data for the app'))).not.toContain('199 lb');
  });

  it('comes back whole, also with other line breaks', () => {
    for (const file of [text, text.replaceAll('\n', '\r\n'), `\ufeff${text}`]) {
      const read = readExport(file);
      expect(read).toMatchObject({ missing: [], skipped: 0 });
      expect(read && 'backup' in read && read.backup).toEqual(backup);
    }
  });

  it('is refused when its data is damaged, and never read as sessions', () => {
    const cut = text.slice(0, text.length / 2);
    const edited = text.replace('"exercises": [', '"exercises": ');
    for (const file of [cut, edited, text.slice(0, text.indexOf('```json gym'))])
      expect(readExport(file)).toMatchObject({
        error: expect.stringContaining('missing or damaged') as string,
      });
  });

  it('is not what notes are taken for', () => {
    for (const notes of [LEDGER, CORRECTED, 'Dec 1\nBench press 100lb x5', ''])
      expect(readExport(notes)).toBeUndefined();
  });
});

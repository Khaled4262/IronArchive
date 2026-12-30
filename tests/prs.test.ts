import { describe, expect, it } from 'vitest';
import { findPrs } from '../src/domain/prs';
import type { Session } from '../src/domain/types';
import { CORRECTED, LIBRARY, parse, session } from './helpers';

const run = (sessions: Session[]) => findPrs(sessions, LIBRARY);
/** The sessions with a PR, by id. */
const won = (sessions: Session[]) => run(sessions).map((p) => p.sessionId);

const BENCH = 'Bench press';
const past = [session('2026-01-01', BENCH, { load: 200, reps: 5 })];

describe('PR engine', () => {
  it('starts from the first session, which has nothing to beat', () => {
    expect(run(past)).toEqual([]);
    expect(won([...past, session('2026-01-08', BENCH, { load: 205, reps: 1 })])).toEqual(['s-2026-01-08']);
  });
  it('counts weight only, not more reps or a tie', () => {
    const more = [5, 7, 12].map((reps, i) => session(`2026-01-1${i}`, BENCH, { load: 200, reps }));
    expect(run([...past, ...more])).toEqual([]);
  });
  it('marks one set in a session: the top set', () => {
    const next = session(
      '2026-01-15',
      BENCH,
      { load: 205, reps: 9 },
      { load: 210, reps: 1 },
      { load: 210, reps: 2 },
    );
    expect(run([...past, next]).map((p) => p.setId)).toEqual([next.entries[0].sets[2].id]);
  });
  it('ignores failed, incomplete, warmup and open-question sets', () => {
    const next = session(
      '2026-01-15',
      BENCH,
      { load: 400, reps: 0, failed: true, setType: 'failedAttempt' },
      { load: 400, incomplete: true },
      { load: 400, reps: 5, setType: 'warmup' },
      { load: 400, reps: 5, review: [{ code: 'unit', message: '' }] },
    );
    expect(run([...past, next])).toEqual([]);
  });
  it('keeps similar exercises and a new handle apart', () => {
    expect(run([...past, session('2026-01-15', 'Smith bench press', { load: 300, reps: 5 })])).toEqual([]);
    const { sessions } = parse(
      'Dec 2\nSingle cable hammer curl 25lb x11\nDec 3\nSingle cable hammer curl cuff 35lb x13',
    );
    expect(run(sessions)).toEqual([]);
  });
  it('compares loads across units', () => {
    const kg = (load: number) => session('2026-01-15', BENCH, { load, unit: 'kg', reps: 1 });
    expect([run([...past, kg(100)]).length, run([...past, kg(90)]).length]).toEqual([1, 0]);
  });
  it('recomputes when an old set is edited', () => {
    const history = [...past, session('2026-01-15', BENCH, { load: 210, reps: 5 })];
    expect(won(history)).toEqual(['s-2026-01-15']);
    const edited = structuredClone(history);
    edited[0].entries[0].sets[0].load = 220;
    expect(won(edited)).toEqual([]);
  });
  it('judges the added weight for dips', () => {
    const dips = ['2026-01-01', '2026-01-08'].map((d, i) =>
      session(d, 'Dips', { addedLoad: [80, 85][i], reps: 5 }),
    );
    expect(won(dips)).toEqual(['s-2026-01-08']);
  });
  it('gives sensible bests on a year of notes', () => {
    const { sessions } = parse(CORRECTED);
    const dates = new Map(sessions.map((s) => [s.id, s.date]));
    const last = (id: string) => dates.get(run(sessions).findLast((p) => p.variant === id)?.sessionId ?? '');
    expect(last('ex_incline_db_press')).toBe('2026-12-15');
    expect(last('ex_dips')).toBe('2026-12-07');
    expect(last('ex_leg_press')).toBe('2026-12-22');
  });
});

import { describe, expect, it } from 'vitest';
import { dayOf } from '../src/domain/days';
import { buildSeed, type PersonalData } from '../src/domain/seed';
import { LEDGER } from './helpers';
import personal from './sample/personal.json';

const { backup } = buildSeed(LEDGER, personal as PersonalData, '2026-12-22T12:00:00Z');
const exercises = new Map(backup.exercises.map((e) => [e.id, e]));

describe('training days', () => {
  it('tells which day a session was from its exercises', () => {
    const days = backup.sessions.slice(-3).map((s) => dayOf({ ...s, title: undefined }, exercises)?.id);
    expect(days).toEqual(['chestBack', 'shouldersArms', 'legs']);
  });

  it('trusts a title that names one day', () => {
    const session = { ...backup.sessions.at(-1)!, title: 'Shoulder & Arms' };
    expect(dayOf(session, exercises)?.id).toBe('shouldersArms');
  });
});

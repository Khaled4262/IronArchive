import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { GymDb } from '../src/data/db';
import { createRepo } from '../src/data/repo';
import { readGymRules, ruleOf } from '../src/domain/gymRules';
import { SEED_EXERCISES } from '../src/domain/library';

const page = (...lines: string[]) =>
  [
    '# Gym rules',
    '## Sets for each exercise',
    'To change a rule (1 or 0.5), edit its line.',
    '### Chest',
    '',
    ...lines.map((line, i) => `${i + 1}. ${line}`),
    ...['## Records', '### Not a rule', '1. Dips (1 Quad)'],
  ].join('\n');

describe('gym.md', () => {
  it('takes over an edited line, however the line is spaced or spelled', async () => {
    const db = new GymDb('rules');
    const repo = createRepo(db);
    const pulldown = async () => ruleOf((await db.exercises.get('ex_lat_pulldown'))!);
    const text = page('Lat pulldown (1 Lat and Upper back, 0.5 Bicep)');
    expect(await repo.applyGymRules(text)).toEqual({ changed: 1, unread: [] });
    expect(await pulldown()).toEqual({ main: ['upper back', 'lat'], half: ['bicep'] });
    // An edit in the app stays until the line itself changes again.
    await repo.patch('exercises', 'ex_lat_pulldown', { secondaryMuscles: [] });
    expect((await repo.applyGymRules(text)).changed).toBe(0);
    expect((await repo.applyGymRules(page('Lat pulldown (1 LATS,0.5  traps )'))).changed).toBe(1);
    expect(await pulldown()).toEqual({ main: ['lat'], half: ['upper back'] });
  });

  it('changes nothing for the rules that came with the app', () => {
    const lines = SEED_EXERCISES.filter((e) => e.primaryMuscles.length).map((e) => {
      const { main, half } = ruleOf(e);
      return `${e.name} (1 ${main.join(' and ')}${half.length ? `, 0.5 ${half.join(', ')}` : ''})`;
    });
    expect(readGymRules(page(...lines), SEED_EXERCISES, {})).toEqual({
      changed: [],
      applied: {},
      unread: [],
    });
  });

  it('gives an amount to every muscle up to the next amount', () => {
    const line = 'Cable row (1 Upper back and Forearm, 0.5 Lat, Bicep and Rear delt)';
    const { changed } = readGymRules(page(line), SEED_EXERCISES, {});
    expect(changed.map(ruleOf)).toEqual([
      { main: ['upper back', 'forearm'], half: ['lat', 'rear delt', 'bicep'] },
    ]);
  });

  it('reads lines written in a hurry', () => {
    const lines = [
      'Single cable hammer curl (Forearm )',
      'Military press (1 Front delt, 0.5 Side delt,Core ,and Tricep)',
      'Deadlift (1 Hamstring, Glute, and Lower back, 0.5 Upper back, Quads, and Forearm)',
    ];
    const { changed, unread } = readGymRules(page(...lines), SEED_EXERCISES, {});
    expect(unread).toEqual([]);
    expect(changed.map(ruleOf)).toEqual([
      { main: ['forearm'], half: [] },
      { main: ['front delt'], half: ['side delt', 'tricep', 'core'] },
      { main: ['hamstring', 'lower back', 'glute'], half: ['quad', 'upper back', 'forearm'] },
    ]);
  });

  it('names the lines it cannot read, and leaves those exercises alone', () => {
    const bad = ['Blorp press (1 Chest)', 'Dips (1 Constructor)', 'Flies', 'RDL (2 Quad)', 'Calves ( , )'];
    expect(readGymRules(page(...bad), SEED_EXERCISES, {})).toEqual({
      changed: [],
      applied: {},
      unread: bad.map((line, i) => `${i + 1}. ${line}`),
    });
  });
});

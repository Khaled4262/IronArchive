import { describe, expect, it } from 'vitest';
import { average7, weeklyChange } from '../src/domain/bodyweight';
import { addDays, todayIn, weekStart } from '../src/domain/dates';
import { heaviestLb, JOURNEY } from '../src/domain/journey';
import { readGithealth } from '../src/domain/locked';
import { yearRecap } from '../src/domain/recap';
import { bodyweightOn, epley, setE1rm, setReps, setVolumeLb } from '../src/domain/strength';
import { fmt, fromLb, toLb } from '../src/domain/units';
import { LISTED_MUSCLES, setsPer, weekVolume } from '../src/domain/volume';
import type { BodyweightEntry } from '../src/domain/types';
import { EX, LIBRARY, parse, session, set } from './helpers';

const weigh = (date: string, weightLb: number, fasted = true): BodyweightEntry => ({
  id: date + weightLb,
  createdAt: date,
  updatedAt: date,
  date,
  weightLb,
  fasted,
});
const MINE = [
  weigh('2026-09-10', 210),
  weigh('2026-11-26', 205),
  weigh('2026-12-02', 203.4),
  weigh('2026-12-07', 202),
];

describe('units', () => {
  it('converts for display only', () => {
    expect(toLb(100, 'kg')).toBeCloseTo(220.462);
    expect(fromLb(toLb(82.5, 'kg'), 'kg')).toBeCloseTo(82.5, 10);
    expect(fmt(151.849)).toBe('151.8');
  });
});

describe('e1RM', () => {
  it('uses Epley for 1 to 12 reps only', () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(105, 10)).toBe(140);
    expect(epley(100, 12)).toBeCloseTo(140);
    expect(epley(100, 13)).toBeUndefined();
    expect(epley(100, 0.5)).toBeUndefined();
  });
  it('adds bodyweight for pull-ups and dips', () => {
    expect(setE1rm(set({ addedLoad: 45, reps: 6 }), EX('Dips'), 190)).toBeCloseTo(235 * 1.2);
    expect(setE1rm(set({ addedLoad: 45, reps: 6 }), EX('Dips'))).toBeUndefined();
  });
  it('uses the saved stack weight, plus extra plates', () => {
    const fly = { ...EX('Flies'), stackMaxWeight: 310 };
    expect(setE1rm(set({ loadIsFullStack: true, extraLoad: 70, reps: 1 }), fly)).toBe(380);
    expect(setE1rm(set({ loadIsFullStack: true, reps: 1 }), EX('Flies'))).toBeUndefined();
  });
});

describe('bodyweight on a date', () => {
  it('takes the closest weigh-in within three days, then the session, then the setting', () => {
    const at = (date: string) => bodyweightOn(date, MINE);
    // Weigh-ins: Sep 10, Nov 26, Dec 2 and Dec 7.
    expect(['2026-11-23', '2026-11-26', '2026-11-29'].map(at)).toEqual([205, 205, 205]);
    expect(['2026-11-30', '2026-12-04', '2026-12-05', '2026-12-10'].map(at)).toEqual([
      203.4, 203.4, 202, 202,
    ]);
    expect(['2026-11-21', '2026-12-11', '2026-09-19'].map(at)).toEqual([undefined, undefined, undefined]);
    const twoApart = [...MINE, { ...MINE[0], id: 'x', date: '2026-12-09', weightLb: 230 }];
    expect(bodyweightOn('2026-12-08', twoApart)).toBe(202);
    const s = { ...session('2026-02-01', 'Dips'), bodyweightLbAtSession: 190 };
    expect(bodyweightOn('2026-02-01', MINE, s, 260)).toBe(190);
    expect(bodyweightOn('2026-02-01', MINE, undefined, 260)).toBe(260);
    expect(bodyweightOn('2026-02-01', MINE)).toBeUndefined();
  });
});

describe('volume', () => {
  it('counts both dumbbells and both sides', () => {
    expect(setVolumeLb(set({ load: 100, perHand: true, reps: 10 }), EX('Incline DB press'))).toBe(2000);
    expect(setVolumeLb(set({ load: 130, reps: 7, repsLeft: 5 }), EX('Flies'))).toBe(1560);
  });
  it('includes drops, and leaves out failed, incomplete and carries', () => {
    const drop = set({ load: 310, reps: 7, setType: 'drop', segments: [{ load: 210, unit: 'lb', reps: 6 }] });
    expect(setVolumeLb(drop, EX('Cable row'))).toBe(310 * 7 + 210 * 6);
    expect(setVolumeLb(set({ load: 240, reps: 0, failed: true }), EX('Deadlift'))).toBeUndefined();
    expect(setVolumeLb(set({ load: 205, incomplete: true }), EX('Bench press'))).toBeUndefined();
    expect(setVolumeLb(set({ totalLoad: 210, distanceM: 37 }), EX('Farmer walk'))).toBeUndefined();
  });
});

describe('hard sets per week', () => {
  const week = () => {
    const s = parse(
      'Dec 14\nLeg press 150kg x9\nLeg press 150kg x\nDeadlift 155kg x fail\nPull ups x13\nDips x5 [warmup]\nDec 21\nLeg press 130kg x9',
    );
    return weekVolume(s.sessions, LIBRARY, '2026-12-20');
  };
  it('counts a set once per group and halves secondary work', () => {
    const v = week();
    expect(v.groups).toMatchObject({ legs: 1, back: 1, biceps: 0.5, forearms: 0, chest: 0 });
    expect(v.byExercise.legs).toEqual({ ex_leg_press: 1 });
  });
  it('looks at the last seven days, today included', () => {
    const { sessions } = parse(
      'Dec 14\nLeg press 150kg x9\nDec 15\nLeg press 150kg x9\nDec 21\nLeg press 150kg x9',
    );
    expect(weekVolume(sessions, LIBRARY, '2026-12-21').groups.legs).toBe(2);
  });
  it('adds up from Jan 1 to a date, both included', () => {
    const { sessions } = parse(
      'Dec 31 2025\nLeg press 150kg x9\nJan 1 2026\nLeg press 150kg x9\nDec 25 2026\nLeg press 150kg x9\nDec 26 2026\nLeg press 150kg x9',
    );
    expect(setsPer(LISTED_MUSCLES, sessions, LIBRARY, '2026-01-01', '2026-12-25').groups.Quads).toBe(2);
  });
  it('splits the year into the listed muscles, one set at most once each', () => {
    const { sessions } = parse(
      'Dec 14\nLeg press 150kg x9\nBarbell kelso shrugs 60kg x13\nPull ups x13\nCalf raise 95lb x13\nFarmer walk 130lb 40m',
    );
    const { groups } = setsPer(LISTED_MUSCLES, sessions, LIBRARY, '2026-01-01', '2026-12-31');
    // Kelso shrugs train the upper back and the traps: one set. Pull ups are a set for lats and one for upper back.
    expect(groups).toMatchObject({
      Quads: 1,
      'Upper back': 2,
      Lats: 1,
      Biceps: 0.5,
      Forearms: 1,
      Core: 0.5,
      Chest: 0,
    });
    expect(Object.keys(groups)).toEqual([
      'Quads',
      'Hamstrings',
      'Upper back',
      'Lats',
      'Chest',
      'Front delts',
      'Side delts',
      'Rear delts',
      'Triceps',
      'Biceps',
      'Forearms',
      'Core',
      'Lower back',
    ]);
  });
  it('starts weeks on Monday', () => {
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
  });
});

describe('bodyweight trend', () => {
  it('averages fasted weigh-ins in a 7-day window and tolerates gaps', () => {
    expect(average7(MINE, '2026-12-02')).toBeCloseTo((205 + 203.4) / 2);
    expect(average7(MINE, '2026-12-07')).toBeCloseTo((203.4 + 202) / 2);
    expect(average7(MINE, '2026-11-26')).toBeUndefined();
    expect(average7([...MINE, weigh('2026-12-06', 300, false)], '2026-12-07')).toBeCloseTo(202.7);
  });
  it('gives the weekly change', () => {
    const steady = Array.from({ length: 40 }, (_, i) => weigh(addDays('2026-11-01', i), 210 - i * 0.2));
    expect(weeklyChange(steady, '2026-12-10')).toBeCloseTo(-1.4);
  });
});

describe('locked days', () => {
  it('reads the old export', () => {
    const file = {
      version: 1,
      lockedDays: ['2026-09-11', '2026-09-10', '2026-09-10', 'x'],
      exportedAt: 'now',
    };
    expect(readGithealth(file)).toEqual({ days: ['2026-09-10', '2026-09-11'], rejected: ['x'] });
    expect(readGithealth({ version: 2 })).toBeUndefined();
  });
});

describe('dates', () => {
  it('uses the day of the zone, not UTC', () => {
    expect(todayIn('America/New_York', new Date('2026-12-23T02:00:00Z'))).toBe('2026-12-22');
  });
});

describe('year recap', () => {
  it('counts placeholders apart from logged workouts', () => {
    const { sessions } = parse('Jan 5\nDips x5\nJan 12\nDips x6\nFeb 2 Arms\nMar 1 2025\nDips x5');
    const r = yearRecap(2026, {
      sessions,
      exercises: LIBRARY,
      weighIns: MINE,
    });
    expect(r).toMatchObject({ logged: 2, placeholders: 1, sets: 2, reps: 11 });
    expect(r.perMonth[1]).toEqual({ logged: 0, placeholders: 1 });
  });
  it('ranks lifts by the weight of their top set, and favorites by sets', () => {
    const { sessions } = parse(
      'Jan 5\nBench press 180kg x11\nBench press 180kg x12\nBench press 100kg x5\nDeadlift 250kg x3\nDeadlift 260kg x fail\nLeg press 250kg x2\nFarmer walk 700lb 37m\nMar 1 2025\nDeadlift 300kg x1',
    );
    const r = yearRecap(2026, { sessions, exercises: LIBRARY, weighIns: MINE });
    expect(r.heaviest.map((x) => [x.exerciseId, x.set.load, x.set.reps])).toEqual([
      ['ex_deadlift', 250, 3],
      ['ex_leg_press', 250, 2],
      ['ex_flat_barbell_bench', 180, 12],
    ]);
    expect(r.favorites[0]).toEqual({ exerciseId: 'ex_flat_barbell_bench', sets: 3, sessions: 1 });
  });
  it('counts both sides and drops as reps, and no failed ones', () => {
    const drop = set({ load: 310, reps: 7, repsLeft: 6, segments: [{ load: 210, unit: 'lb', reps: 5 }] });
    expect([setReps(drop), setReps(set({ reps: 1, failed: true }))]).toEqual([18, 0]);
  });
});

describe('gym journey', () => {
  it('takes the heaviest finished rep, in lb', () => {
    const { sessions } = parse('Jan 5\nDeadlift 130kg x1\nDeadlift 155kg x fail\nBench press 165lb x1');
    expect(heaviestLb(sessions, EX('Deadlift'))).toBeCloseTo(286.6, 0);
    expect(heaviestLb(sessions, EX('Bench press'))).toBe(165);
    expect(JOURNEY.every((j) => LIBRARY.has(j.exerciseId))).toBe(true);
  });
});

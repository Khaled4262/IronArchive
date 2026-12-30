import { describe, expect, it } from 'vitest';
import { cleanText, decodeText } from '../src/domain/cleanText';
import { homeOfUndated } from '../src/domain/importPlan';
import { UNDATED, UNDATED_ID } from '../src/domain/parse';
import { LEDGER, parse, parseOne } from './helpers';
import { SEED_EXERCISES, UNSORTED_ID } from '../src/domain/library';

const codes = (line: string) => (parseOne(line).set.review ?? []).map((f) => f.code);

describe('golden lines', () => {
  it.each([
    ['Incline press 140(70) x 9', 'Incline DB press', { load: 70, unit: 'lb', perHand: true, reps: 9 }],
    ['Bench press 155 x ', 'Bench press', { load: 155, unit: 'lb', incomplete: true }],
    [
      'Deadlift 155kg x fail (slipped off the floor)',
      'Deadlift',
      {
        load: 155,
        unit: 'kg',
        setType: 'failedAttempt',
        failed: true,
        reps: 0,
        note: 'slipped off the floor',
      },
    ],
    ['Pull ups +15lb x9', 'Pull ups', { addedLoad: 15, unit: 'lb', reps: 9 }],
    ['Pull ups bw (170) +30lb x2.5 reps', 'Pull ups', { addedLoad: 30, reps: 2.5 }],
    ['Dips x31', 'Dips', { reps: 31, incomplete: false }],
    ['Flies Stack 230pounds x12', 'Flies', { load: 230, unit: 'lb', reps: 12 }],
    [
      'Flies Stack(250pounds) +35pounds x11',
      'Flies',
      { load: 250, loadIsFullStack: true, extraLoad: 35, reps: 11 },
    ],
    [
      'Flies Stack + Extra 77 RL',
      'Flies',
      { loadIsFullStack: true, extraLoadUnknown: true, reps: 7, repsLeft: 7 },
    ],
    [
      'Singe Arm lat row 95lb x11 open thumb',
      'Single arm lat row',
      { load: 95, reps: 11, tags: ['open thumb'] },
    ],
    [
      '40m Farmer walk 130lb',
      'Farmer walk',
      { distanceM: 40, totalLoad: 130, unit: 'lb', incomplete: false },
    ],
    [
      'Cable Rows 190lb x9 drop down 130 x8',
      'Cable row',
      { load: 190, reps: 9, setType: 'drop', segments: [{ load: 130, unit: 'lb', reps: 8 }] },
    ],
    [
      '115lb smith shoulder press x4 drop set 95lb x6',
      'Smith shoulder press',
      { load: 115, reps: 4, setType: 'drop', segments: [{ load: 95, unit: 'lb', reps: 6 }] },
    ],
    ['Leg press 150kg x11', 'Leg press', { load: 150, unit: 'kg', reps: 11 }],
    [
      "85pound incline dumbbell (couldn't lift)",
      'Incline DB press',
      { load: 85, perHand: true, setType: 'failedAttempt', reps: 0, note: "couldn't lift" },
    ],
  ])('%s', (line, name, expected) => {
    const got = parseOne(line);
    expect(got.name).toBe(name);
    expect(got.set).toMatchObject(expected);
  });

  it('leaves missing values out instead of guessing', () => {
    expect(parseOne('Bench press 155 x ').set.reps).toBeUndefined();
    expect(parseOne('Dips x31').set.addedLoad).toBeUndefined();
  });

  it('keeps the bodyweight written on a pull-up line', () => {
    expect(parseOne('Pull ups bw (170) +30lb x2.5 reps').session.bodyweightLbAtSession).toBe(170);
  });

  it('reads both pull-up spellings as one exercise', () => {
    const { sessions } = parse('Nov 21\nPull ups +15lb x8\nPullups (170bw)  x12');
    expect(sessions[0].entries).toHaveLength(1);
    expect(sessions[0].entries[0].sets.map((s) => s.reps)).toEqual([8, 12]);
    expect(sessions[0].bodyweightLbAtSession).toBe(170);
  });

  it('does not guess when two kinds of equipment are named', () => {
    const { entry, set } = parseOne('95pound incline barbell dumbbell x12');
    expect(entry.exerciseId).toBe(UNSORTED_ID);
    expect(set.review?.[0]).toMatchObject({ code: 'exercise' });
    expect(set).toMatchObject({ load: 95, reps: 12 });
  });

  it('makes a placeholder from a date line with a remark', () => {
    const { sessions } = parse('Oct 02 Great arm day w friends\n\nOct 03\nDips x5');
    expect(sessions[0]).toMatchObject({
      date: '2026-10-02',
      isPlaceholder: true,
      notes: 'Great arm day w friends',
    });
    expect(sessions[0].entries).toEqual([]);
  });

  it('flags the notations that need confirming', () => {
    expect(codes('Flies Stack + Extra 77 RL')).toEqual(expect.arrayContaining(['extraLoad', 'leftRight']));
    expect(codes('Lat pulldown stack x13')).toEqual(['stackWeight']);
    expect(codes('Shoulder press 110(0) x 7')).toEqual(['perHand']);
    expect(codes('Pull ups +15lb x9')).toEqual([]);
  });
});

describe('dates', () => {
  it.each([
    ['Jan 5', '2026-01-05'],
    ['Jan 05', '2026-01-05'],
    ['March 9', '2026-03-09'],
    ['April 03', '2026-04-03'],
    ['Dec 08', '2026-12-08'],
    ['Nov  06 ', '2026-11-06'],
    ['Jan 5 2027', '2027-01-05'],
    ['2027-01-05', '2027-01-05'],
  ])('%s', (line, date) => {
    expect(parse(`${line}\nDips x5`).sessions[0].date).toBe(date);
  });

  it('takes the year from a line above the first date', () => {
    expect(parse('My log\n2025\nJan 5\nDips x5').sessions[0].date).toBe('2025-01-05');
  });

  it('reports an impossible date and the lines under it', () => {
    const r = parse('Feb 30\nDips x5');
    expect(r.sessions).toEqual([]);
    expect(r.unresolved.map((u) => u.line)).toEqual([1, 2]);
  });
});

describe('annotations', () => {
  it.each([
    ['Incline press 110(55) x 12+', { reps: 12, setType: 'amrap' }],
    ['Pull ups +15 x 7 + 3 help', { reps: 7, assistedReps: 3, addedLoad: 15 }],
    ['Dips x14 (slow temp full rom)', { reps: 14, tags: ['full rom', 'slow tempo'] }],
    ['RDL 85kg x11 (sloppy form)', { reps: 11, note: 'sloppy form' }],
    ['pull-ups +15pound x9 +nonsense', { reps: 9, addedLoad: 15, note: 'nonsense' }],
    ['Flies 170lbx13', { load: 170, reps: 13 }],
    ['85kg RDL X12', { load: 85, unit: 'kg', reps: 12 }],
    ['40mFarmer walk 130lb', { distanceM: 40, totalLoad: 130 }],
    ['Cable Rows 135lb Drop set x13', { load: 135, reps: 13, setType: 'drop' }],
    ['Flies Stack 9-7 RL', { reps: 9, repsLeft: 7 }],
    ['Military Press +4kg 16KB x9', { load: 16, extraLoad: 4, unit: 'kg', reps: 9 }],
    ['Belt squat + 110pound x14', { load: 110, reps: 14 }],
    ['Single Cable hammer curl cuff 35lb x13', { load: 35, tags: ['cuff'] }],
  ])('%s', (line, expected) => {
    expect(parseOne(line).set).toMatchObject(expected);
  });

  it('keeps a braces cluster as one rest-pause set', () => {
    const { sessions } = parse('Nov 29\nCable Single Arm Tricep Set one{40lb x6\n30lb x7\n15lb x9}\nDips x5');
    expect(sessions[0].entries).toHaveLength(2);
    expect(sessions[0].entries[0].sets[0]).toMatchObject({
      setType: 'restPause',
      load: 40,
      reps: 6,
      segments: [
        { load: 30, unit: 'lb', reps: 7 },
        { load: 15, unit: 'lb', reps: 9 },
      ],
    });
  });

  it('joins the next line after a trailing "drop set" and asks about it', () => {
    const { sessions } = parse('Nov 29\nCable row 190lb x9 drop set\n130lb x8\n120lb x11');
    const [entry] = sessions[0].entries;
    expect(entry.sets).toHaveLength(2);
    expect(entry.sets[0].segments).toEqual([{ load: 130, unit: 'lb', reps: 8 }]);
    expect(entry.sets[0].review?.map((f) => f.code)).toContain('drop');
  });

  it('keeps remarks as session notes', () => {
    const r = parse('Dec 21\nDips x5\nStopped early as the bus was about to leave');
    expect(r.sessions[0].notes).toBe('Stopped early as the bus was about to leave');
    expect(r.unresolved).toEqual([]);
  });

  it('reports short text it cannot place, and still keeps it', () => {
    const r = parse('Dec 21\nblah blah');
    expect(r.unresolved).toHaveLength(1);
    expect(r.sessions[0].notes).toBe('blah blah');
  });

  it('reads "3x inner thigh" as three empty sets', () => {
    const { sessions } = parse('Aug 25\n3x inner thigh');
    expect(sessions[0].entries[0].sets).toHaveLength(3);
    expect(sessions[0].entries[0].sets.every((s) => s.incomplete && s.reps === undefined)).toBe(true);
  });
});

describe('exercise names', () => {
  it('keeps equipment, and one-sided and two-sided work, apart', () => {
    expect(parseOne('Smith incline press 115lb x9').name).toBe('Smith incline press');
    expect(parseOne('Incline dumbbell press 55lb x9').name).toBe('Incline DB press');
    expect(parseOne('Leg curl 45kg x9').name).toBe('Leg curl');
    expect(parseOne('Single leg curl 23kg x9').name).toBe('Single leg curl');
    expect(parseOne('Leg Curl 21kg x9 (single)').name).toBe('Single leg curl');
  });

  it('suggests, but does not settle, a new misspelling', () => {
    const { set, name } = parseOne('Zerchar squat 95lb x9');
    expect(name).toBe('Zercher squat');
    expect(set.review?.[0].code).toBe('exercise');
  });

  it('stops asking once the alias is saved', () => {
    const exercises = SEED_EXERCISES.map((e) =>
      e.name === 'Cable row' ? { ...e, aliases: [...e.aliases, 'row'] } : e,
    );
    const { sessions } = parse('Nov 11\nRow 190lb x11', { exercises });
    expect(sessions[0].entries[0].exerciseId).toBe('ex_cable_row');
    expect(sessions[0].entries[0].sets[0].review).toBeUndefined();
  });

  it('applies corrections made on the review screen', () => {
    const { sessions } = parse('Nov 17\nCable Side Delt 22lb x144', {
      overrides: { 2: { set: { reps: 14 } } },
    });
    expect(sessions[0].entries[0].sets[0]).toMatchObject({ reps: 14, rawText: 'Cable Side Delt 22lb x144' });
    expect(sessions[0].entries[0].sets[0].review).toBeUndefined();
  });
});

describe('numbers with no unit', () => {
  const history = 'Sep 1\nIncline DB press 65lb x13\nIncline DB press 70lb x7\n\n';
  it('uses the default unit when it fits', () => {
    const r = parse(`${history}Sep 2\nIncline DB press 75 x6`);
    const s = r.sessions[1].entries[0].sets[0];
    expect(s).toMatchObject({ load: 75, unit: 'lb' });
    expect(s.review).toBeUndefined();
  });
  it('asks when the other unit fits much better', () => {
    const r = parse(`${history}Sep 2\nIncline press 64(32) x9`);
    const s = r.sessions[1].entries[0].sets[0];
    expect(s).toMatchObject({ load: 32, unit: 'lb' });
    expect(s.review?.[0]).toMatchObject({ code: 'unit', suggestUnit: 'kg' });
  });
});

describe('years', () => {
  const dates = (text: string, today = '2027-01-10') => parse(text, { today }).sessions.map((s) => s.date);
  const SET = '\nBench press 185lb x5\n';
  it('works out a year that crosses New Year, oldest or newest first', () => {
    const oldest = ['Feb 3', 'Jun 9', 'Dec 30', 'Jan 2', 'Jan 8'];
    const read = ['2026-02-03', '2026-06-09', '2026-12-30', '2027-01-02', '2027-01-08'];
    expect(dates(oldest.join(SET) + SET)).toEqual(read);
    expect(dates(oldest.toReversed().join(SET) + SET)).toEqual(read.toReversed());
  });
  it('never puts the newest session in the future, and forgives a small mix-up', () => {
    expect(dates(`Apr 7${SET}Apr 6${SET}Dec 22${SET}`)).toEqual(['2026-04-07', '2026-04-06', '2026-12-22']);
  });
  it('lets a year on its own line, on a date or in the year field win', () => {
    expect(dates(`2024\nDec 3${SET}2025\nJan 5${SET}January 2026\nJan 9${SET}`)).toEqual([
      '2024-12-03',
      '2025-01-05',
      '2026-01-09',
    ]);
    expect(dates(`Nov 5 2023${SET}Dec 1${SET}`)).toEqual(['2023-11-05', '2026-12-01']);
    expect(parse(`Dec 1${SET}`, { today: '2027-01-10', defaultYear: 2022 }).sessions[0].date).toBe(
      '2022-12-01',
    );
  });
  it('moves past New Year below a year line, and never into the future', () => {
    expect(dates(`Lifting Ledger\n2026\nJan 5${SET}Dec 30${SET}Jan 2${SET}`)).toEqual([
      '2026-01-05',
      '2026-12-30',
      '2027-01-02',
    ]);
    expect(dates(`2026\nDec 30${SET}Jan 2${SET}`)).toEqual(['2026-12-30', '2027-01-02']);
    expect(dates(`2027\nJan 2${SET}Dec 30${SET}Dec 21${SET}`)).toEqual([
      '2027-01-02',
      '2026-12-30',
      '2026-12-21',
    ]);
    expect(dates(`2026\nDec 22${SET}Jan 5${SET}`, '2026-12-25')).toEqual(['2026-12-22', '2026-01-05']);
    expect(dates(`2024\nMar 1${SET}Nov 5${SET}`)).toEqual(['2024-03-01', '2024-11-05']);
  });
  it('reads two sessions either side of New Year, or months apart', () => {
    expect(dates(`Dec 30${SET}Jan 2${SET}`)).toEqual(['2026-12-30', '2027-01-02']);
    expect(dates(`Jan 5${SET}Sep 9${SET}`, '2026-12-25')).toEqual(['2026-01-05', '2026-09-09']);
  });
  it('reads a weekday before the date', () => {
    expect(dates(`Mon Dec 21${SET}Friday, Dec 25${SET}`)).toEqual(['2026-12-21', '2026-12-25']);
  });
});

describe('text from outside', () => {
  const file = [
    'Rear delt dumbell 45lb x11',
    '',
    'Dec 22',
    'Leg press 155kg x9',
    '40m Farmer walk 150lb',
    '',
    'Dec 23',
    'Dips + 15lb x11',
    'Dips x17',
    'Singe Arm lat row 95lb x12 close thumb ',
  ].join('\r\n');
  const today = '2026-12-25';

  it('reads a notes file, and reports sets above the first date instead of dropping them', () => {
    const r = parse(file, { today });
    expect(r.sessions.map((s) => s.date)).toEqual(['2026-12-22', '2026-12-23']);
    expect(r.undated).toEqual([{ line: 1, text: 'Rear delt dumbell 45lb x11' }]);
    expect(r.sessions[1].entries[0].sets).toMatchObject([{ addedLoad: 15, reps: 11 }, { reps: 17 }]);
    const given = parse(file, { today, overrides: { [UNDATED]: { date: '2026-12-16' } } });
    expect(given.sessions[0]).toMatchObject({ id: UNDATED_ID, date: '2026-12-16' });
    expect(given.sessions[0].entries[0].sets[0]).toMatchObject({ load: 45, reps: 11 });
  });

  it('knows sets above the first date that are already saved with the session before it', () => {
    const stored = parse('Dec 16\nRear delt dumbell 45lb x11').sessions;
    const r = parse(file, { today });
    expect(homeOfUndated(r, stored)?.date).toBe('2026-12-16');
    expect(homeOfUndated(r, parse('Dec 16\nDips x5').sessions)).toBeUndefined();
  });

  it('takes one session with no date as today, and never a title as a set', () => {
    expect(parse('Dips x5\nBench press 225lb x5', { today }).sessions).toMatchObject([{ date: today }]);
    expect(parse('Lifting Ledger 2026\nDec 1\nDips x5', { today }).undated).toEqual([]);
  });

  it('takes out hidden characters and reads the marks of a Markdown file', () => {
    const text = cleanText('\ufeff## Dec\u00a019\u2028**Bench\u200b press 165lb x9**\r\n\u202eDips x5\u0000');
    const { sessions } = parse(text, { today });
    expect(sessions[0].date).toBe('2026-12-19');
    expect(sessions[0].entries.map((e) => e.exerciseId)).toEqual(['ex_flat_barbell_bench', 'ex_dips']);
  });

  it('leaves out what could hang the page, and questions loads nobody lifts', () => {
    const r = parse(`Dec 1\n${'x'.repeat(5000)}\nBench press 99999999lb x5\nLeg press 9000lb x5`, { today });
    expect(r.unresolved.map((u) => u.line)).toEqual([2, 3]);
    expect(r.sessions[0].entries[0].sets[0].review?.[0].code).toBe('load');
  });

  it('decodes the encodings notes apps save, and refuses what is not text', () => {
    const utf16 = new Uint8Array([0xff, 0xfe, ...[...'Dec 1'].flatMap((c) => [c.charCodeAt(0), 0])]);
    expect(decodeText(utf16.buffer)).toBe('Dec 1');
    expect(decodeText(new Uint8Array([0x35, 0xd7, 0x33]).buffer)).toBe('5×3');
    expect(decodeText(new Uint8Array([0x50, 0x4b, 0, 3]).buffer)).toBeUndefined();
  });

  it('reads ten years of sessions in a moment', () => {
    const begin = performance.now();
    parse(Array.from({ length: 10 }, () => LEDGER).join('\n'), { today });
    expect(performance.now() - begin).toBeLessThan(2000);
  });
});

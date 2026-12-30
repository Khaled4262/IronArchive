import { SEED_EXERCISES } from './library';
import { nameKey, tokens } from './names';
import type { Exercise, Goal, Muscle, PainLog, Session, Template } from './types';

/** Names up to stored version 2, before they followed the lifting ledger. */
const OLD_NAMES: Record<string, string> = {
  ex_incline_db_press: 'Incline DB Press',
  ex_incline_smith_press: 'Incline Smith Press',
  ex_flat_barbell_bench: 'Flat Barbell Bench',
  ex_pin_press: 'Pin Press',
  ex_db_bench_press: 'DB Bench Press',
  ex_smith_bench_press: 'Smith Bench Press',
  ex_close_grip_smith_bench: 'Close-Grip Smith Bench',
  ex_chest_press_machine: 'Chest Press Machine',
  ex_chest_fly: 'Chest Fly',
  ex_scapula_dip: 'Scapula Dip',
  ex_machine_dip: 'Machine Dip',
  ex_pull_up: 'Pull-Up',
  ex_lat_pulldown: 'Lat Pulldown',
  ex_single_arm_lat_pulldown: 'Single-Arm Lat Pulldown',
  ex_single_arm_lat_row: 'Single-Arm Lat Row',
  ex_cable_row: 'Cable Row',
  ex_machine_row: 'Machine Row',
  ex_barbell_bent_over_row: 'Barbell Bent-Over Row',
  ex_kelso_shrug: 'Kelso Shrug',
  ex_single_arm_kelso_shrug: 'Single-Arm Kelso Shrug',
  ex_shoulder_press_machine: 'Shoulder Press Machine',
  ex_smith_shoulder_press: 'Smith Shoulder Press',
  ex_db_shoulder_press: 'DB Shoulder Press',
  ex_military_press: 'Military Press',
  ex_cable_lateral_raise: 'Cable Lateral Raise',
  ex_rear_delt_fly_db: 'Rear Delt Fly (DB)',
  ex_single_cable_curl: 'Single Cable Curl',
  ex_cable_hammer_curl: 'Cable Hammer Curl',
  ex_seated_db_curl: 'Seated DB Curl',
  ex_bicep_curl: 'Bicep Curl',
  ex_reverse_curl: 'Reverse Curl',
  ex_cable_tricep_extension_single_arm: 'Cable Tricep Extension (single arm)',
  ex_tricep_pushdown: 'Tricep Pushdown',
  ex_overhead_cable_tricep_extension: 'Overhead Cable Tricep Extension',
  ex_leg_press: 'Leg Press',
  ex_hack_squat: 'Hack Squat',
  ex_pendulum_squat: 'Pendulum Squat',
  ex_belt_squat: 'Belt Squat',
  ex_zercher_squat: 'Zercher Squat',
  ex_romanian_deadlift: 'Romanian Deadlift',
  ex_single_leg_curl: 'Single-Leg Curl',
  ex_leg_curl: 'Leg Curl',
  ex_single_leg_extension: 'Single-Leg Extension',
  ex_leg_extension: 'Leg Extension',
  ex_inner_thigh_adductor: 'Inner Thigh (Adductor)',
  ex_outer_thigh_abductor: 'Outer Thigh (Abductor)',
  ex_calf_raise: 'Calf Raise',
  ex_farmer_walk: 'Farmer Walk',
  ex_decline_crunch: 'Decline Crunch',
  ex_cable_crunch: 'Cable Crunch',
};
/** Main and assisting muscles up to version 2, where they changed. */
const OLD_MUSCLES: Record<string, [Muscle[], Muscle[]]> = {
  ex_pull_up: [
    ['lats', 'biceps'],
    ['back', 'forearms'],
  ],
  ex_farmer_walk: [['forearms', 'upperTraps', 'abs'], []],
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Brings a stored library to the ledger's names and set rules, and adds the exercises it lacks.
 * A name or muscle that was changed in the app stays, and so does a name that means another exercise.
 */
export function updateLibrary(stored: (Exercise & { ledgerName?: string })[]): Exercise[] {
  const owner = new Map<string, string>();
  for (const e of stored)
    if (!e.deletedAt) for (const n of [e.name, e.ledgerName ?? '', ...e.aliases]) owner.set(nameKey(n), e.id);
  const free = (id: string) => (name: string) => (owner.get(nameKey(name)) ?? id) === id;
  const seeds = new Map(SEED_EXERCISES.map((e) => [e.id, e]));

  const updated = stored.map(({ ledgerName, ...e }) => {
    const seed = seeds.get(e.id);
    if (e.deletedAt) return e;
    const name = seed && e.name === OLD_NAMES[e.id] ? seed.name : e.name;
    const known = new Set([name.toLowerCase()]);
    const aliases = [
      ...e.aliases,
      ...(ledgerName ? [ledgerName] : []),
      ...(name === e.name ? [] : [e.name]),
      ...(seed?.aliases.filter(free(e.id)) ?? []),
    ].filter((n) => !known.has(n.toLowerCase()) && known.add(n.toLowerCase()));
    const muscles =
      seed && same([e.primaryMuscles, e.secondaryMuscles], OLD_MUSCLES[e.id])
        ? { primaryMuscles: seed.primaryMuscles, secondaryMuscles: seed.secondaryMuscles }
        : {};
    return { ...e, name, aliases, ...muscles };
  });
  const have = new Set(stored.map((e) => e.id));
  const added = SEED_EXERCISES.filter((e) => !have.has(e.id) && free(e.id)(e.name)).map((e) => ({
    ...e,
    aliases: e.aliases.filter(free(e.id)),
  }));
  return [...updated, ...added];
}

/** Added in version 4. Close grip bench press was another name of Close grip Smith before that. */
const NEW = SEED_EXERCISES.filter((e) =>
  [
    'ex_close_grip_bench',
    'ex_guillotine_press',
    'ex_overhead_tricep_extension',
    'ex_single_overhead_tricep_extension',
    'ex_cuffed_single_overhead_tricep_extension',
    'ex_overhead_db_tricep_extension',
  ].includes(e.id),
);

/** Adds the new exercises, also where one of their names was given to another exercise. */
export function addNewExercises(stored: Exercise[]): Exercise[] {
  const names = new Set(NEW.flatMap((e) => [e.name, ...e.aliases]).map(nameKey));
  return updateLibrary(
    stored.map((e) => ({ ...e, aliases: e.aliases.filter((alias) => !names.has(nameKey(alias))) })),
  );
}

/** The sessions where "Close grip bench" was stored as Close grip Smith, put right. */
export function splitCloseGrip(sessions: Session[], exercises: Exercise[]): Session[] {
  if (!exercises.some((e) => e.id === 'ex_close_grip_bench')) return [];
  const isBench = (e: Session['entries'][number]) =>
    e.exerciseId === 'ex_close_grip_smith_bench' &&
    e.sets.some((s) => /close[- ]grip bench/i.test(s.rawText ?? '')) &&
    !e.sets.some((s) => /smith/i.test(s.rawText ?? ''));
  return sessions
    .filter((s) => s.entries.some(isBench))
    .map((s) => ({
      ...s,
      entries: s.entries.map((e) => (isBench(e) ? { ...e, exerciseId: 'ex_close_grip_bench' } : e)),
    }));
}

const OLD_OVERHEAD = 'ex_single_overhead_cable_tricep';
const OVERHEAD = 'ex_single_overhead_tricep_extension';
const OVERHEAD_CUFFED = 'ex_cuffed_single_overhead_tricep_extension';

/** The exercise with this built-in name, as stored if it is there. */
function named(id: string, exercises: Exercise[]): Exercise {
  const seed = SEED_EXERCISES.find((e) => e.id === id)!;
  return exercises.find((e) => !e.deletedAt && nameKey(e.name) === nameKey(seed.name)) ?? seed;
}

/** What was logged as `from` goes to `plain`, and its sets with a cuff to `cuffed`, whose name says so already. */
const moveEntries = (s: Session, from: string, plain: string, cuffed: string): Session => ({
  ...s,
  entries: s.entries
    .flatMap((e) => {
      if (e.exerciseId !== from) return [e];
      const withCuff = e.sets.filter((x) => x.tags.includes('cuff'));
      const without = e.sets.filter((x) => !x.tags.includes('cuff'));
      const sets = withCuff.map((x) => ({ ...x, tags: x.tags.filter((t) => t !== 'cuff') }));
      if (!withCuff.length) return [{ ...e, exerciseId: plain }];
      if (!without.length) return [{ ...e, exerciseId: cuffed, sets }];
      return [
        { ...e, exerciseId: plain, sets: without },
        { ...e, id: `${e.id}-${from}`, exerciseId: cuffed, sets },
      ];
    })
    .map((e, order) => ({ ...e, order })),
});

export interface Records {
  exercises: Exercise[];
  sessions: Session[];
  templates: Template[];
  goals: Goal[];
  pain: PainLog[];
}

/**
 * Version 5: Single overhead tricep cable and Single overhead tricep extension are one lift. Everything logged for
 * the first goes to the second, and its sets with a cuff to the cuffed one. Gives only the records that change.
 */
export function combineOverhead(data: Records, at: string): Records {
  const old = data.exercises.find((e) => e.id === OLD_OVERHEAD);
  const plain = named(OVERHEAD, data.exercises);
  const cuffed = named(OVERHEAD_CUFFED, data.exercises);
  const isCuffed = (name: string) => tokens(name).includes('cuff');
  const taking = (into: Exercise, id: string, isOwn: (name: string) => boolean): Exercise => {
    const known = new Set([nameKey(into.name)]);
    const names = [
      ...into.aliases,
      ...SEED_EXERCISES.find((e) => e.id === id)!.aliases,
      ...(old?.deletedAt ? [] : [old?.name ?? '', ...(old?.aliases ?? [])].filter(isOwn)),
    ];
    const stackMaxWeight = into.stackMaxWeight ?? old?.stackMaxWeight;
    return {
      ...into,
      aliases: names.filter((n) => n && !known.has(nameKey(n)) && known.add(nameKey(n))),
      ...(stackMaxWeight !== undefined && { stackMaxWeight }),
    };
  };
  const moved = (id: string) => (id === OLD_OVERHEAD ? plain.id : id);

  return {
    exercises: old
      ? [
          taking(plain, OVERHEAD, (n) => !isCuffed(n)),
          taking(cuffed, OVERHEAD_CUFFED, isCuffed),
          { ...old, aliases: [], deletedAt: old.deletedAt ?? at },
        ]
      : [],
    sessions: data.sessions
      .filter((s) => s.entries.some((e) => e.exerciseId === OLD_OVERHEAD))
      .map((s) => moveEntries(s, OLD_OVERHEAD, plain.id, cuffed.id)),
    templates: data.templates
      .filter((t) => t.exerciseIds.includes(OLD_OVERHEAD))
      .map((t) => ({ ...t, exerciseIds: [...new Set(t.exerciseIds.map(moved))] })),
    goals: data.goals
      .filter((g) => g.exerciseId === OLD_OVERHEAD)
      .map((g) => ({ ...g, exerciseId: plain.id })),
    pain: data.pain.filter((p) => p.exerciseId === OLD_OVERHEAD).map((p) => ({ ...p, exerciseId: plain.id })),
  };
}

const WRIST = 'wrist handle';
const asCuff = (tags: string[]) => [...new Set(tags.map((t) => (t === WRIST ? 'cuff' : t)))];

/** Version 6: a wrist handle is the cuff. Gives only the records that change. */
export function wristIsCuff(data: Pick<Records, 'exercises' | 'sessions'>): typeof data {
  const plain = named(OVERHEAD, data.exercises).id;
  const cuffed = named(OVERHEAD_CUFFED, data.exercises).id;
  // The cuffed one is an exercise of its own here, so the plain one needs no such tag.
  const tagsOf = (e: Exercise, tags: string[]) => asCuff(tags).filter((t) => e.id !== plain || t !== 'cuff');
  return {
    exercises: data.exercises
      .filter((e) => [...(e.variationTags ?? []), ...(e.separateTags ?? [])].includes(WRIST))
      .map((e) => ({
        ...e,
        variationTags: tagsOf(e, e.variationTags ?? []),
        separateTags: tagsOf(e, e.separateTags ?? []),
      })),
    sessions: data.sessions
      .filter((s) => s.entries.some((e) => e.sets.some((x) => x.tags.includes(WRIST))))
      .map((s) => ({
        ...s,
        entries: s.entries.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, tags: asCuff(x.tags) })) })),
      }))
      .map((s) => moveEntries(s, plain, plain, cuffed)),
  };
}

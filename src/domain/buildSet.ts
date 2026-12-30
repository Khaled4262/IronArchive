import { UNSORTED_ID } from './library';
import { COMMON_TAGS, matchName, tagsIn, type NameMatch } from './names';
import type { LineOverride, ParseOptions } from './parse';
import { prune } from './prune';
import { clean, type RawLine } from './readLine';
import type { Exercise, ReviewFlag, Segment, SetEntry, Unit } from './types';
import { toLb } from './units';

/** More than anyone has lifted on any machine here. */
const MAX_LB = 2500;
const matches = new WeakMap<Exercise[], Map<string, NameMatch>>();

/** The same few names fill a whole ledger, so each is looked up once per parse. */
export function match(name: string, exercises: Exercise[], perHandNotation = false): NameMatch {
  const seen = matches.get(exercises) ?? new Map<string, NameMatch>();
  matches.set(exercises, seen);
  const id = `${perHandNotation}${name}`;
  const found = seen.get(id) ?? matchName(name, exercises, { perHandNotation });
  seen.set(id, found);
  return found;
}

export const loadOf = (set: SetEntry) => set.load ?? set.addedLoad ?? set.totalLoad;

interface BuiltSet {
  set: SetEntry;
  exerciseId: string;
  nameText?: string;
  bodyweight?: number;
  learned?: { weight: number; unit: Unit };
  bareUnit: boolean;
  dropWithoutLoads: boolean;
}

export function buildSet(
  r: RawLine,
  raw: string,
  opts: ParseOptions,
  over: LineOverride,
  inherited?: string,
): BuiltSet {
  const flags: ReviewFlag[] = [];
  const flag = (code: ReviewFlag['code'], message: string, extra: Partial<ReviewFlag> = {}) =>
    flags.push({ code, message, ...extra });
  const byId = new Map(opts.exercises.map((e) => [e.id, e]));

  let name = r.name;
  let found = r.forcedId
    ? ({ status: 'exact', exerciseId: r.forcedId, tags: [] } as const)
    : match(name, opts.exercises, r.paren !== undefined);
  let exerciseId = over.exerciseId ?? ('exerciseId' in found ? found.exerciseId : UNSORTED_ID);
  if (!name && inherited && !over.exerciseId) {
    exerciseId = inherited;
    found = { status: 'exact', exerciseId: inherited, tags: [] };
    flag('inherited', 'No exercise on this line. Used the one from the line above.');
  } else if (!over.exerciseId && found.status !== 'exact') {
    const guess = found.status === 'fuzzy' ? byId.get(found.exerciseId)?.name : undefined;
    flag('exercise', guess ? `Is "${name}" the same as ${guess}?` : `Which exercise is "${name}"?`, {
      suggestExerciseIds: found.candidates,
      name,
    });
  }
  const exercise = byId.get(exerciseId) ?? byId.get(UNSORTED_ID)!;
  const unresolved = exerciseId === UNSORTED_ID;

  const tags = new Set([...tagsIn(name, exercise), ...tagsIn(r.trailing, exercise), ...r.hashTags]);
  let trailing = r.trailing;
  const notes = [...r.note];
  for (const { tag, pattern } of COMMON_TAGS) {
    if (pattern.test(trailing)) trailing = clean(trailing.replace(pattern, ' '));
    notes.forEach((n, i) => {
      if (!pattern.test(n)) return;
      tags.add(tag);
      notes[i] = clean(n.replace(pattern, ' '));
    });
  }
  for (const tag of exercise.variationTags) {
    if (tags.has(tag)) trailing = clean(trailing.replace(new RegExp(`\\b${tag}\\b`, 'i'), ' '));
  }

  const set: SetEntry = {
    id: '',
    order: 0,
    setType: r.type ?? (r.plus ? 'amrap' : 'normal'),
    incomplete: false,
    failed: false,
    rawText: raw,
    tags: [],
  };
  const bareUnit = r.load !== undefined && !r.loadUnit;
  const unit: Unit = over.unit ?? r.loadUnit ?? exercise.defaultUnit;
  const kind = exercise.loadKind;

  if (r.distance !== undefined) set.distanceM = r.distance;
  if (kind === 'distance') {
    if (r.load !== undefined) {
      set.totalLoad = r.load;
      set.unit = unit;
    }
  } else if (kind === 'bodyweightPlus') {
    if (r.load !== undefined && r.load !== 0) {
      set.addedLoad = r.load;
      set.unit = unit;
      if (!r.signed && toLb(r.load, unit) >= 150)
        flag('addedLoad', `Read ${r.load} ${unit} as weight added to bodyweight.`);
    }
    if (r.extra !== undefined) r.leftover.push(`+${r.extra}`);
  } else {
    if (r.paren !== undefined) {
      set.perHand = true;
      set.unit = unit;
      if (Math.abs(r.load! - 2 * r.paren) <= Math.max(1, r.load! * 0.03)) set.load = r.paren;
      else {
        flag('perHand', `${r.load}(${r.paren}) does not add up. Per hand would be ${r.load! / 2}.`, {
          suggestLoad: r.load! / 2,
        });
      }
      if (kind !== 'perHand' && !unresolved) {
        flag('exercise', `"${name}" is written per hand, but ${exercise.name} is not a dumbbell exercise.`, {
          name,
          perHandName: true,
        });
      }
    } else if (r.stack && r.load === undefined) {
      set.loadIsFullStack = true;
      if (r.stackWeight !== undefined) {
        set.load = r.stackWeight;
        set.unit = unit;
      } else if (exercise.stackMaxWeight === undefined && !unresolved) {
        flag('stackWeight', `How much is the full stack on ${exercise.name}?`);
      }
    } else if (r.load !== undefined) {
      set.load = r.load;
      set.unit = unit;
    }
    if (kind === 'perHand') {
      set.perHand = true;
      if (r.paren === undefined && set.load !== undefined && toLb(set.load, unit) > 150) {
        flag('perHand', `${set.load} ${unit} per hand looks like the total of both.`, {
          suggestLoad: set.load / 2,
        });
      }
    }
    if (r.extra !== undefined) {
      const extraUnit = r.extraUnit ?? unit;
      set.unit ??= extraUnit;
      // One unit per set: a kettlebell in kg plus plates in kg stays kg.
      if (extraUnit !== set.unit && !r.loadUnit) set.unit = extraUnit;
      if (extraUnit === set.unit) set.extraLoad = r.extra;
      else r.leftover.push(`+${r.extra}`);
    }
    if (r.extraUnknown) {
      set.extraLoadUnknown = true;
      flag('extraLoad', 'The extra weight on the stack was not written down.');
    }
  }

  if (r.reps !== undefined) set.reps = r.reps;
  if (r.repsLeft !== undefined) set.repsLeft = r.repsLeft;
  if (r.assisted !== undefined) set.assistedReps = r.assisted;
  if (r.leftRightCompact) flag('leftRight', `Read as ${r.reps} right, ${r.repsLeft} left.`);
  if (r.failed) {
    if (r.reps) {
      tags.add('missed next rep');
      flag('failedReps', `${r.reps} reps and a miss on the same line. Read as ${r.reps} completed.`);
    } else {
      set.reps = 0;
      set.failed = true;
      set.setType = 'failedAttempt';
    }
  }
  if (r.type === 'failedAttempt') set.failed = true;
  if (r.segments.length) {
    set.setType = r.type ?? (r.segmentKind === 'restPause' ? 'restPause' : 'drop');
    set.segments = r.segments.map((p): Segment => {
      const segment: Segment = { load: p.load, unit: p.unit ?? set.unit ?? exercise.defaultUnit };
      if (p.reps !== undefined) segment.reps = p.reps;
      return segment;
    });
  }

  // "Bench press 60kg 14" has no x, and "Curl 3x8" has a stray number.
  if (trailing && /\d/.test(trailing)) r.leftover.push(trailing);
  else if (trailing) notes.push(trailing);
  const digits = clean(name).match(/(?:^|\s)(\d+)$/);
  if (
    !r.forcedId &&
    set.reps === undefined &&
    !r.repsMissing &&
    r.loadUnit &&
    digits &&
    Number(digits[1]) <= 30
  ) {
    set.reps = Number(digits[1]);
    name = clean(name.slice(0, -digits[1].length));
    const again = match(name, opts.exercises, r.paren !== undefined);
    if (!over.exerciseId && again.status === 'exact') {
      flags.splice(0, flags.length, ...flags.filter((f) => f.code !== 'exercise'));
      return finish(again.exerciseId, name);
    }
  }
  return finish(exerciseId, name);

  function finish(id: string, nameText: string): BuiltSet {
    if (r.leftover.length) flag('leftover', `Not understood: ${r.leftover.join(', ')}`);
    const e = byId.get(id) ?? exercise;
    if (id !== exerciseId && bareUnit === false && over.unit === undefined && !r.loadUnit && set.unit) {
      set.unit = e.defaultUnit;
    }
    if (over.set) prune(Object.assign(set, over.set));
    const noLoad =
      e.loadKind === 'distance'
        ? set.totalLoad === undefined
        : e.loadKind !== 'bodyweightPlus' && set.load === undefined && !set.loadIsFullStack;
    const noReps = e.loadKind === 'distance' ? set.distanceM === undefined : set.reps === undefined;
    set.incomplete = noLoad || noReps || Boolean(set.extraLoadUnknown);
    if (noLoad && r.reps !== undefined && r.load === undefined && e.loadKind !== 'distance' && !r.failed) {
      flag('setCount', `No weight on this line. ${r.reps} may be a number of sets, not reps.`, {
        suggestSets: Number.isInteger(r.reps) && r.reps <= 6 ? r.reps : undefined,
      });
    }
    if (toLb(loadOf(set) ?? 0, set.unit ?? 'lb') > MAX_LB) {
      flag('load', `${loadOf(set)} ${set.unit ?? 'lb'} looks like a typo.`);
    }
    if (set.reps !== undefined && set.reps > 40) flag('reps', `${set.reps} reps looks like a typo.`);
    if (loadOf(set) === undefined && set.extraLoad === undefined && !over.set) delete set.unit;
    set.tags = [...tags].sort();
    const note = notes.filter(Boolean).join('; ');
    if (note) set.note = note;
    if (over.set) flags.length = 0;
    const settled = (f: ReviewFlag) =>
      over.accept?.includes(f.code) && !(f.code === 'exercise' && id === UNSORTED_ID);
    flags.splice(0, flags.length, ...flags.filter((f) => !settled(f)));
    if (flags.length) set.review = flags;
    return {
      set,
      exerciseId: id,
      nameText: id === UNSORTED_ID ? nameText : undefined,
      bodyweight: r.bodyweight,
      learned: r.stackWeight !== undefined ? { weight: r.stackWeight, unit } : undefined,
      bareUnit: bareUnit && !over.unit && !over.set && !over.accept?.includes('unit'),
      dropWithoutLoads: r.dropWithoutLoads,
    };
  }
}

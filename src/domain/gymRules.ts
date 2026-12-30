import { SEED_EXERCISES } from './library';
import { nameKey } from './names';
import type { Exercise, Muscle } from './types';

/** The names of muscles in gym.md, and what each stands for. The first one is used when a rule adds it. */
const NAMES: Record<string, Muscle[]> = {
  quad: ['quads'],
  hamstring: ['hamstrings'],
  'upper back': ['back', 'upperTraps'],
  lat: ['lats'],
  chest: ['chest'],
  'front delt': ['frontDelt'],
  'side delt': ['sideDelt'],
  'rear delt': ['rearDelt'],
  tricep: ['triceps'],
  bicep: ['biceps'],
  forearm: ['forearms'],
  core: ['abs'],
  'lower back': ['lowerBack'],
  glute: ['glutes'],
  calf: ['calves'],
  'inner thigh': ['adductors'],
  'outer thigh': ['abductors'],
};
const ALSO: Record<string, string> = {
  calve: 'calf',
  trap: 'upper back',
  ab: 'core',
  adductor: 'inner thigh',
};

/** Which muscles get a whole set and which get half of one. */
interface Rule {
  main: string[];
  half: string[];
}
const keyOf = (r: Rule) => `1 ${r.main.toSorted().join(', ')}; 0.5 ${r.half.toSorted().join(', ')}`;

/** The rule an exercise follows now, in the words of gym.md. */
export function ruleOf(e: Exercise): Rule {
  const names = (muscles: Muscle[]) =>
    Object.keys(NAMES).filter((n) => NAMES[n].some((m) => muscles.includes(m)));
  const main = names(e.primaryMuscles);
  return { main, half: names(e.secondaryMuscles).filter((n) => !main.includes(n)) };
}

/**
 * Reads "1 Chest, 0.5 Front delt and Tricep". An amount goes for every muscle up to the next amount, and a muscle
 * without any gets a full set.
 */
function readRule(text: string): Rule | undefined {
  const rule: Rule = { main: [], half: [] };
  let amount = 1;
  const parts = text.toLowerCase().split(/,|\band\b/);
  for (const part of parts.filter((p) => p.trim())) {
    const [, number, word] = /^\s*(\d*\.?\d+)?\s*(.+?)s?\s*$/.exec(part) ?? [];
    if (number) amount = Number(number);
    const name = ALSO[word] ?? word;
    if (!Object.hasOwn(NAMES, name ?? '')) return undefined;
    if (amount === 1) rule.main.push(name);
    else if (amount === 0.5) rule.half.push(name);
    else return undefined;
  }
  return rule.main.length || rule.half.length ? rule : undefined;
}

const DEFAULTS = new Map(SEED_EXERCISES.map((e) => [e.id, keyOf(ruleOf(e))]));

/**
 * Works out what the lists under "Sets for each exercise" in gym.md change, such as "1. Flies (1 Chest)". `applied`
 * holds the rules used before, so only a line that was edited since counts, and a muscle changed in the app is not
 * undone by an old line.
 */
export function readGymRules(text: string, exercises: Exercise[], applied: Record<string, string>) {
  const changed: Exercise[] = [];
  const next = { ...applied };
  /** Lines that could not be used. */
  const unread: string[] = [];
  const byName = new Map<string, Exercise>();
  const live = exercises.filter((e) => !e.deletedAt);
  for (const e of live) for (const a of e.aliases) byName.set(nameKey(a), e);
  for (const e of live) byName.set(nameKey(e.name), e);

  /** One line for each exercise. After a merge two lines can mean the same one, and then its own name counts. */
  const rules = new Map<Exercise, { key: string; rule: Rule; own: boolean }>();
  let listed = false;
  let grouped = false;
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    if (/^##? /.test(line)) listed = /^## sets for each exercise$/i.test(line);
    if (line.startsWith('#')) grouped = listed && line.startsWith('### ');
    // The text above the first list is for people.
    if (!grouped || !line || line.startsWith('#')) continue;
    const [, name, inside] = /^(?:\d+[.)]|[-*])\s+(.+?)\s*\(([^()]*)\)$/.exec(line) ?? [];
    const exercise = name && byName.get(nameKey(name));
    const rule = inside && readRule(inside);
    if (!exercise || !rule) {
      unread.push(line);
      continue;
    }
    const own = nameKey(name) === nameKey(exercise.name);
    const known = rules.get(exercise);
    if (!known || (own && !known.own)) rules.set(exercise, { key: keyOf(rule), rule, own });
  }
  for (const [exercise, { key, rule }] of rules) {
    if (key === (applied[exercise.id] ?? DEFAULTS.get(exercise.id))) continue;
    next[exercise.id] = key;
    if (key === keyOf(ruleOf(exercise))) continue;
    const muscles = (names: string[], now: Muscle[]) =>
      names.flatMap((n) => {
        const kept = NAMES[n].filter((m) => now.includes(m));
        return kept.length ? kept : [NAMES[n][0]];
      });
    changed.push({
      ...exercise,
      primaryMuscles: muscles(rule.main, exercise.primaryMuscles),
      secondaryMuscles: muscles(
        rule.half.filter((n) => !rule.main.includes(n)),
        exercise.secondaryMuscles,
      ),
    });
  }
  return { changed, applied: next, unread };
}

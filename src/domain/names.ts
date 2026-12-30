import type { Exercise } from './types';
import { UNSORTED_ID } from './library';

/** Spelling variants that are safe to treat as the same word. */
const WORDS: Record<string, string> = {
  singe: 'single',
  singel: 'single',
  dumbell: 'dumbbell',
  dumbells: 'dumbbell',
  dumbel: 'dumbbell',
  dumbless: 'dumbbell',
  db: 'dumbbell',
  barbel: 'barbell',
  bb: 'barbell',
  trice: 'tricep',
  triceps: 'tricep',
  biceps: 'bicep',
  cuffed: 'cuff',
  cuffs: 'cuff',
  calve: 'calf',
  calves: 'calf',
  temp: 'tempo',
  flies: 'fly',
  flyes: 'fly',
  flys: 'fly',
  flye: 'fly',
  extention: 'extension',
  kettlebells: 'kettlebell',
  kb: 'kettlebell',
};

const DROPPED = new Set(
  'stack lb lbs pound pounds kg kgs bw bodyweight weight each per set sets rep reps the with w of a and on for full'.split(
    ' ',
  ),
);

export const EQUIPMENT_WORDS = ['smith', 'dumbbell', 'barbell', 'cable', 'machine', 'kettlebell'];

/** Every line is compared with every known name, so the same few names come by again and again. */
const known = new Map<string, readonly string[]>();
const KEEP = 5000;

export function tokens(name: string): readonly string[] {
  const seen = known.get(name);
  if (seen) return seen;
  if (known.size >= KEEP) known.clear();
  const found = split(name);
  known.set(name, found);
  return found;
}

function split(name: string): string[] {
  const text = name
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bkettle ?balls?\b/g, 'kettlebell')
    .replace(/\bone arm\b/g, 'single arm')
    .replace(/\bwrist handles?\b/g, 'cuff')
    .replace(/\bpull ?ups?\b/g, 'pull up')
    .replace(/\bpull ?downs?\b/g, 'pull down')
    .replace(/\brdls?\b/g, 'romanian deadlift');
  return text
    .split(' ')
    .filter(Boolean)
    .map((t) => WORDS[t] ?? t)
    .map((t) => (t.length > 3 && /[^s]s$/.test(t) ? t.slice(0, -1) : t))
    .filter((t) => !DROPPED.has(t));
}

const key = (list: readonly string[]) => [...new Set(list)].sort().join(' ');
const keys = new WeakMap<readonly string[], string>();
export function nameKey(name: string): string {
  const words = tokens(name);
  const found = keys.get(words) ?? key(words);
  keys.set(words, found);
  return found;
}

/** Handling notes that can appear with any exercise. */
export const COMMON_TAGS: { tag: string; pattern: RegExp }[] = [
  { tag: 'open thumb', pattern: /\bopen[- ]thumbs?\b/i },
  { tag: 'close thumb', pattern: /\bclosed?[- ]thumbs?\b/i },
  { tag: 'slow tempo', pattern: /\bslow[- ]temp(?:o)?\b/i },
  { tag: 'full rom', pattern: /\bfull[- ]rom\b/i },
  // A cuff is also written as a wrist handle.
  { tag: 'cuff', pattern: /\b(?:cuff(?:s|ed)?|wrist[- ]handles?)\b/i },
  { tag: 'elevated', pattern: /\belevated\b/i },
  { tag: 'neutral grip', pattern: /\bneutral[- ]grip\b/i },
  { tag: 'narrow grip', pattern: /\bnarrow[- ]grip\b/i },
  { tag: 'wide grip', pattern: /\bwide[- ]grip\b/i },
  { tag: 'close grip', pattern: /\bclosed?[- ]grip\b/i },
  { tag: 'open grip', pattern: /\bopen[- ]grip\b/i },
];

export type NameMatch =
  | { status: 'exact'; exerciseId: string; tags: string[] }
  | { status: 'fuzzy'; exerciseId: string; tags: string[]; candidates: string[] }
  | { status: 'none'; tags: string[]; candidates: string[] };

const namesOf = (e: Exercise) => [e.name, ...e.aliases];

export function tagsIn(text: string, exercise?: Exercise): string[] {
  const found = COMMON_TAGS.filter((t) => t.pattern.test(text)).map((t) => t.tag);
  const words = tokens(text);
  for (const tag of exercise?.variationTags ?? []) {
    if (!found.includes(tag) && tokens(tag).every((w) => words.includes(w))) found.push(tag);
  }
  if (!exercise) return found;
  const own = tokens(exercise.name);
  return found.filter((tag) => !tokens(tag).every((w) => own.includes(w)));
}

function without(words: readonly string[], tags: string[]): string[] {
  const drop = new Set(tags.flatMap(tokens));
  return words.filter((w) => !drop.has(w));
}

export function matchName(
  raw: string,
  exercises: Exercise[],
  opts: { perHandNotation?: boolean } = {},
): NameMatch {
  const live = exercises.filter((e) => e.id !== UNSORTED_ID && !e.deletedAt);
  const words = tokens(raw);
  const whole = key(words);
  const exact = (e: Exercise): NameMatch => ({
    status: 'exact',
    exerciseId: e.id,
    tags: tagsIn(raw, e),
  });
  if (!whole) return { status: 'none', tags: [], candidates: [] };

  if (opts.perHandNotation) {
    const hit = live.find((e) => e.parenAliases?.some((a) => nameKey(a) === whole));
    if (hit) return exact(hit);
  }

  let hits = live.filter((e) => namesOf(e).some((n) => nameKey(n) === whole));
  if (!hits.length) {
    const common = COMMON_TAGS.filter((t) => t.pattern.test(raw)).map((t) => t.tag);
    hits = live.filter((e) => {
      const present = e.variationTags.filter((t) => tokens(t).every((w) => words.includes(w)));
      const bare = key(without(words, [...common, ...present]));
      return bare !== '' && namesOf(e).some((n) => nameKey(n) === bare);
    });
  }
  if (hits.length === 1) return exact(hits[0]);
  if (hits.length > 1) {
    return { status: 'none', tags: tagsIn(raw), candidates: hits.map((e) => e.id) };
  }
  return fuzzy(raw, words, live);
}

function fuzzy(raw: string, words: readonly string[], exercises: Exercise[]): NameMatch {
  const equipment = EQUIPMENT_WORDS.filter((w) => words.includes(w));
  const scored = exercises
    .map((e) => {
      const names = [...namesOf(e), ...(e.parenAliases ?? [])].map(tokens);
      const all = new Set(names.flat());
      // Smith, dumbbell and barbell versions, and single vs double, are different lifts.
      const clash =
        equipment.length === 1 && !all.has(equipment[0]) && EQUIPMENT_WORDS.some((w) => all.has(w));
      const sided = words.includes('single') && !all.has('single');
      const best = names
        .map((n) => ({ score: similarity(words, n), sameLength: n.length === words.length }))
        .sort((a, b) => b.score - a.score)[0];
      return { e, sameLength: best.sameLength, score: best.score * (clash || sided ? 0.7 : 1) };
    })
    .filter((s) => s.score >= 0.3)
    .sort((a, b) => b.score - a.score);
  const candidates = scored.slice(0, 4).map((s) => s.e.id);
  const [first, second] = scored;
  // Same number of words, each spelled nearly the same. A missing word is a real question.
  const typoOnly =
    first &&
    first.sameLength &&
    first.score >= 0.85 &&
    first.score - (second?.score ?? 0) >= 0.1 &&
    equipment.length < 2;
  if (typoOnly) {
    return { status: 'fuzzy', exerciseId: first.e.id, tags: tagsIn(raw, first.e), candidates };
  }
  return { status: 'none', tags: tagsIn(raw), candidates };
}

/** Dice overlap of words, where near-identical spellings count almost fully. */
function similarity(a: readonly string[], b: readonly string[]): number {
  if (!a.length || !b.length) return 0;
  const rest = [...b];
  let shared = 0;
  for (const word of a) {
    let best = -1;
    let bestScore = 0;
    rest.forEach((other, i) => {
      const score = wordSimilarity(word, other);
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (bestScore >= 0.7) {
      shared += bestScore;
      rest.splice(best, 1);
    }
  }
  return (2 * shared) / (a.length + b.length);
}

function wordSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

export function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** The exercise with one more name, or the same object when the name is already known or unusable. */
export function withAlias(e: Exercise, alias: string, perHandOnly = false): Exercise {
  const wanted = nameKey(alias);
  if (e.id === UNSORTED_ID || !wanted) return e;
  const known = perHandOnly ? (e.parenAliases ?? []) : namesOf(e);
  if (known.some((n) => nameKey(n) === wanted)) return e;
  return perHandOnly
    ? { ...e, parenAliases: [...(e.parenAliases ?? []), alias] }
    : { ...e, aliases: [...e.aliases, alias] };
}

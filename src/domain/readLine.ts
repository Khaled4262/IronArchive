import type { Exercise, SetType, Unit } from './types';

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const UNIT = String.raw`(lbs?|pounds?|kgs?|kilos?)`;
const SET_WORDS = /^\s*set\s*(?:one|two|three|four|five|six|\d)\s*[:.-]?\s*/i;
/** Stands in for text already read, so words on either side stay apart. */
const GAP = '\u0001';

const unitOf = (text: string | undefined): Unit | undefined =>
  text ? (/^k/i.test(text) ? 'kg' : 'lb') : undefined;

/** What the words and numbers of one line say, before the exercise is known. */
export interface RawLine {
  name: string;
  trailing: string;
  forcedId?: string;
  reps?: number;
  repsMissing: boolean;
  repsLeft?: number;
  leftRightCompact: boolean;
  assisted?: number;
  plus: boolean;
  type?: SetType;
  dropWithoutLoads: boolean;
  load?: number;
  loadUnit?: Unit;
  signed: boolean;
  paren?: number;
  stack: boolean;
  stackWeight?: number;
  extra?: number;
  extraUnit?: Unit;
  extraUnknown: boolean;
  bodyweight?: number;
  bareBodyweight: boolean;
  distance?: number;
  segments: { load: number; unit?: Unit; reps?: number }[];
  segmentKind?: 'drop' | 'restPause';
  failed: boolean;
  note: string[];
  hashTags: string[];
  leftover: string[];
  hasStructure: boolean;
}

const TYPE_MARKS: Record<string, SetType> = {
  normal: 'normal',
  warmup: 'warmup',
  drop: 'drop',
  'rest-pause': 'restPause',
  failed: 'failedAttempt',
  amrap: 'amrap',
};

const specials = new WeakMap<Exercise[], { id: string; n: string }[]>();

/** Names with parts that would otherwise be read as a load or reps, longest first. */
function specialNames(exercises: Exercise[]) {
  const found =
    specials.get(exercises) ??
    exercises
      .map((e) => ({ id: e.id, n: e.name }))
      .filter(({ n }) => /[\d()+#[\]{}]|\b(stack|drop|fail|x|warm|pause|bw|m)\b/i.test(n))
      .sort((a, b) => b.n.length - a.n.length);
  specials.set(exercises, found);
  return found;
}

export function readLine(raw: string, exercises: Exercise[]): RawLine {
  const out: RawLine = {
    name: '',
    trailing: '',
    repsMissing: false,
    leftRightCompact: false,
    plus: false,
    dropWithoutLoads: false,
    signed: false,
    stack: false,
    extraUnknown: false,
    bareBodyweight: false,
    segments: [],
    failed: false,
    note: [],
    hashTags: [],
    leftover: [],
    hasStructure: false,
  };
  let s = raw
    .replace(/[‘’]/g, "'")
    .replace(/×/g, 'x')
    .replace(/\u00a0/g, ' ')
    .trim();
  const take = (re: RegExp, fill = GAP): RegExpExecArray | null => {
    const m = re.exec(s);
    if (m) s = s.slice(0, m.index) + fill + s.slice(m.index + m[0].length);
    return m;
  };

  const comment = take(/\s*\/\/\s?(.*)$/, '');
  if (comment) out.note.push(comment[1].trim());
  const special = specialNames(exercises).find(({ n }) => {
    const next = s[n.length];
    return s.toLowerCase().startsWith(n.toLowerCase()) && (!next || /\s/.test(next));
  });
  if (special) {
    out.forcedId = special.id;
    out.name = special.n;
    s = GAP + s.slice(special.n.length);
  }
  for (let m = take(/\s#([\w-]+)/); m; m = take(/\s#([\w-]+)/)) {
    out.hashTags.push(m[1].replace(/_/g, ' '));
  }
  const mark = take(/\[(normal|warmup|drop|rest-pause|failed|amrap)\]/i);
  if (mark) out.type = TYPE_MARKS[mark[1].toLowerCase()];
  if (take(/\bwarm[ -]?up(?: sets?)?\b/i)) out.type ??= 'warmup';
  take(SET_WORDS, '');

  // Drop and rest-pause chains: everything after the word describes the later pieces.
  const chain = /\b(?:(drop(?:ped)?(?:[ -]?sets?)?(?:\s+down)?(?:\s+to)?)|rest[ -]?pause)\b/i.exec(s);
  if (chain) {
    const kind = chain[1] ? 'drop' : 'restPause';
    const head = s.slice(0, chain.index);
    let tail = s.slice(chain.index + chain[0].length);
    const piece = new RegExp(
      String.raw`(?:\+\s*)?(?:(bw)|${NUM})\s*${UNIT}?\s*(?:\(\s*${NUM}\s*\))?\s*x\s*${NUM}?(?:\s*reps?\b)?`,
      'gi',
    );
    tail = tail.replace(piece, (_all, bw, load, unit, perHand, reps) => {
      out.segments.push({
        load: bw ? 0 : Number(perHand ?? load),
        unit: unitOf(unit),
        reps: reps === undefined ? undefined : Number(reps),
      });
      return GAP;
    });
    if (out.segments.length) {
      out.segmentKind = kind;
      s = `${head}${GAP}`;
      const words = clean(tail.replace(/\bdrop(?:[ -]?sets?)?(?:\s+down)?(?:\s+to)?\b/gi, GAP));
      if (words) (/\d/.test(words) ? out.leftover : out.note).push(words);
    } else {
      out.type ??= kind;
      out.dropWithoutLoads = kind === 'drop';
      s = `${head}${GAP}${tail}`;
    }
  }

  const distance = take(new RegExp(String.raw`(?:^|\s)${NUM}\s*m(?:eters?|etres?)?(?=[^a-z]|farmer|$)`, 'i'));
  if (distance) out.distance = Number(distance[1]);

  const bw = take(
    new RegExp(
      String.raw`\bbw\s*\(\s*${NUM}\s*(?:lbs?)?\s*\)|\(\s*${NUM}\s*(?:lbs?)?\s*bw\s*\)|\(\s*bw\s*${NUM}\s*(?:lbs?)?\s*\)`,
      'i',
    ),
  );
  if (bw) out.bodyweight = Number(bw[1] ?? bw[2] ?? bw[3]);
  else if (take(/\b(?:bw|bodyweight)\b/i)) out.bareBodyweight = true;

  // Failed attempts. "to failure" describes effort, not a miss.
  if (take(/\b(?:to|till|until) failure\b/i)) out.note.push('to failure');
  const miss =
    take(/\bx?\s*\bfail(?:ed)?\b\s*(?:\(([^)]*)\))?/i) ??
    take(/\(([^)]*(?:couldn'?t|could not|failed)[^)]*)\)/i) ??
    take(/\b((?:couldn'?t|could not)\s+lift.*)$/i);
  if (miss) {
    out.failed = true;
    if (miss[1]) out.note.push(miss[1].trim());
  }

  const lr = take(/\bR(\d+(?:\.\d+)?)\s+L(\d+(?:\.\d+)?)\b/);
  const compact = lr ? null : take(/(?:\bx\s*)?\b(\d{1,2})\s*[-/]\s*(\d{1,2})\s*(RL|LR)\b/i);
  const pair = lr || compact ? null : take(/(?:\bx\s*)?\b(\d)(\d)\s*(RL|LR)\b/i);
  const sides = lr ?? compact ?? pair;
  if (sides) {
    const flipped = sides[3]?.toUpperCase() === 'LR';
    out.reps = Number(sides[flipped ? 2 : 1]);
    out.repsLeft = Number(sides[flipped ? 1 : 2]);
    out.leftRightCompact = !lr;
  }
  const beforeX = String.raw`(?<=^|[\s\d)${GAP}]|lbs?|pounds?|kgs?|kilos?|stack)`;
  const help = take(
    new RegExp(
      String.raw`${beforeX}x\s*${NUM}\s*\+\s*${NUM}\s*(?:with\s+)?(?:help|assist\w*|spot\w*)\b`,
      'i',
    ),
  );
  if (help) {
    out.reps = Number(help[1]);
    out.assisted = Number(help[2]);
  }
  if (out.reps === undefined) {
    const reps = take(
      new RegExp(String.raw`${beforeX}x\s*${NUM}(\s*\+(?!\s*[\da-z]))?\s*(?:reps?\b)?`, 'i'),
      `${GAP}\u0002`,
    );
    if (reps) {
      out.reps = Number(reps[1]);
      out.plus = Boolean(reps[2]);
    } else if (take(new RegExp(String.raw`${beforeX}x(?=\s|$|${GAP})`, 'i'), `${GAP}\u0002`)) {
      out.repsMissing = true;
    } else {
      const words = take(new RegExp(String.raw`\b${NUM}\s*reps?\b`, 'i'), `${GAP}\u0002`);
      if (words) out.reps = Number(words[1]);
    }
  }

  const stack = take(new RegExp(String.raw`\b(?:full\s+)?stack\b(?:\s*\(\s*${NUM}\s*${UNIT}?\s*\))?`, 'i'));
  if (stack) {
    out.stack = true;
    if (stack[1]) {
      out.stackWeight = Number(stack[1]);
      out.loadUnit = unitOf(stack[2]);
    }
    if (take(/\+\s*extra\b(?:\s*(?:weight|plates?))?/i)) out.extraUnknown = true;
  }
  const paren = take(
    new RegExp(
      String.raw`${NUM}\s*${UNIT}?\s*\(\s*${NUM}\s*${UNIT}?\s*(?:each|per hand)?\s*\)\s*${UNIT}?`,
      'i',
    ),
  );
  if (paren) {
    out.load = Number(paren[1]);
    out.paren = Number(paren[3]);
    out.loadUnit = unitOf(paren[2] ?? paren[4] ?? paren[5]);
  }
  const plus = take(new RegExp(String.raw`(?:^|(?<=[\s)${GAP}]))([+-])\s*${NUM}\s*${UNIT}?(?![a-z\d])`, 'i'));
  const plusValue = plus && Number(plus[2]) * (plus[1] === '-' ? -1 : 1);
  const plusUnit = plus ? unitOf(plus[3]) : undefined;
  if (out.load === undefined) {
    const load =
      take(new RegExp(String.raw`(?<![\d.])${NUM}\s*${UNIT}(?![a-z])`, 'i')) ??
      take(new RegExp(String.raw`(?<![\d.])${NUM}(?=kb\b)`, 'i')) ??
      take(new RegExp(String.raw`(?:^|(?<=[\s${GAP}]))${NUM}(?=\s|$|${GAP})`));
    if (load) {
      out.load = Number(load[1]);
      out.loadUnit = unitOf(load[2]);
    }
  }
  if (plusValue !== null && plusValue !== undefined) {
    if (out.load === undefined && !out.stack) {
      out.load = plusValue;
      out.loadUnit = plusUnit;
      out.signed = true;
    } else {
      out.extra = plusValue;
      out.extraUnit = plusUnit;
    }
  }

  // Comments in brackets, then whatever is left before and after the reps.
  for (let m = take(/\(([^()]*)\)/); m; m = take(/\(([^()]*)\)/)) {
    const text = clean(m[1]);
    if (/^single$/i.test(text)) s = `single ${s}`;
    else if (/\d/.test(text)) out.leftover.push(text);
    else if (text) out.note.push(text);
  }
  const at = s.indexOf('\u0002');
  const before = clean(at < 0 ? s : s.slice(0, at));
  const after = clean(at < 0 ? '' : s.slice(at + 1));
  if (!out.name) out.name = before || after;
  else if (before) out.trailing = before;
  if (before && after) out.trailing = `${out.trailing} ${after}`.trim();
  else if (special && after) out.trailing = `${out.trailing} ${after}`.trim();
  out.hasStructure =
    out.reps !== undefined ||
    out.repsMissing ||
    out.load !== undefined ||
    out.stack ||
    out.failed ||
    out.distance !== undefined;
  return out;
}

export const clean = (text: string) =>
  text
    .replace(/[\u0001\u0002]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:+-]+|[\s,;:-]+$/g, '');

/** Reads as a set even with no date above it. A title with a year in it does not. */
export function isSetLine(raw: string, exercises: Exercise[]): boolean {
  const read = readLine(raw, exercises);
  return read.reps !== undefined || read.repsMissing || read.distance !== undefined || Boolean(read.loadUnit);
}

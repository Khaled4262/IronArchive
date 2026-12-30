import { questionBareUnits } from './bareUnits';
import { buildSet, match } from './buildSet';
import { MAX_LINE } from './cleanText';
import { guessYears, parseDateLine, yearLine } from './dateLines';
import { UNSORTED_ID } from './library';
import { isSetLine, readLine } from './readLine';
import type { Exercise, ReviewCode, ReviewFlag, Session, SetEntry, Unit } from './types';
import { isBodyValue, toLb } from './units';

/** Corrections made on the review screen, keyed by the line they belong to. */
export interface LineOverride {
  exerciseId?: string;
  /** Exact values typed by the user. They replace what was read and clear every flag. */
  set?: Partial<SetEntry>;
  /** Readings confirmed as they are. */
  accept?: ReviewCode[];
  skip?: boolean;
  asSets?: number;
  unit?: Unit;
  date?: string;
}

export interface ParseOptions {
  exercises: Exercise[];
  /** For dates written without a year. Left out, it is worked out from the order of the dates. */
  defaultYear?: number;
  today?: string;
  overrides?: Record<number, LineOverride>;
  /** Loads already logged with an explicit unit, in lb, used to question bare numbers. */
  knownLoads?: Record<string, number[]>;
}

export interface UnresolvedLine {
  line: number;
  text: string;
  reason: string;
}

export interface ParseResult {
  sessions: Session[];
  /** Line number each set was read from, by set id. */
  lineOf: Record<string, number>;
  dateLineOf: Record<string, number>;
  unresolved: UnresolvedLine[];
  /** Text before the first date, such as a title or a year. */
  preamble: string[];
  /** Sets above the first date. They are left out until `overrides[UNDATED].date` says which day they are. */
  undated: { line: number; text: string }[];
  learnedStacks: Record<string, { weight: number; unit: Unit }>;
  setLines: number;
}

/** Stands in for the line of the date that sets above the first date do not have. */
export const UNDATED = 0;
export const UNDATED_ID = `s${UNDATED}`;

/** A line this long with no numbers is a remark, not a set. */
const REMARK_WORDS = 5;
/** Without the marks a Markdown notes app puts around a line. */
const plainLine = (text: string) =>
  text
    .trim()
    .replace(/^#{1,6}\s+/, '')
    .replace(/^(\*\*|__)(.+)\1$/, '$2')
    .replace(/\\([-+.*_#()[\]])/g, '$1')
    .trim();

/** "Set one{60lb x3" up to the closing brace becomes one rest-pause line. */
function joinCluster(text: string): string {
  const [, head, body, tail] = /^([^{]*)\{([^}]*)\}?(.*)$/s.exec(text)!;
  const name = head.replace(/\bset\s*(?:one|two|three|four|five|six|\d)\s*$/i, '');
  const pieces = body
    .split(/[\n,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const [first = '', ...rest] = pieces;
  return `${name} ${first}${rest.length ? ` rest-pause ${rest.join(', ')}` : ''} ${tail}`.trim();
}

/** What follows "Bodyweight:", in lb. A number without a unit is in lb. */
function readBodyweight(text: string): number | undefined {
  const [, number, kg] = /^(\d+(?:\.\d+)?)\s*(?:(kgs?)|lbs?|pounds?)?$/i.exec(text) ?? [];
  const weight = toLb(Number(number), kg ? 'kg' : 'lb');
  return isBodyValue(weight) ? weight : undefined;
}

export function parseLedger(text: string, opts: ParseOptions): ParseResult {
  const overrides = opts.overrides ?? {};
  const exercises = opts.exercises.map((e) => ({ ...e }));
  const local = { ...opts, exercises };
  const result: ParseResult = {
    sessions: [],
    lineOf: {},
    dateLineOf: {},
    unresolved: [],
    preamble: [],
    undated: [],
    learnedStacks: {},
    setLines: 0,
  };
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map(plainLine);
  const start = (line: number, date: string): Session => {
    const next: Session = {
      id: `s${line}`,
      createdAt: '',
      updatedAt: '',
      date,
      entries: [],
      source: 'import',
    };
    result.sessions.push(next);
    result.dateLineOf[next.id] = line;
    return next;
  };
  // One session is often written down without its date, on the day itself.
  const undatedDay =
    overrides[UNDATED]?.date ?? (lines.some((l) => parseDateLine(l, 2000)) ? undefined : opts.today);
  const guessed = opts.today && !opts.defaultYear ? guessYears(lines, opts.today) : undefined;
  let written: number | undefined;
  const bare: { set: SetEntry; exerciseId: string; session: Session }[] = [];
  let session: Session | undefined;
  let current: string | undefined;
  let openDrop: SetEntry | undefined;
  const headerTitles = new Set<Session>();

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    let raw = lines[i].trim();
    if (!raw) continue;
    const over = overrides[lineNo] ?? {};
    if (raw.length > MAX_LINE) {
      result.unresolved.push({
        line: lineNo,
        text: `${raw.slice(0, 60)}…`,
        reason: `Over ${MAX_LINE} characters, so it was not read`,
      });
      continue;
    }
    if (/\d{7}/.test(raw)) {
      result.unresolved.push({ line: lineNo, text: raw, reason: 'No load or reps can be this large' });
      continue;
    }

    const header = yearLine(raw);
    if (header) {
      written = header;
      if (!result.sessions.length) result.preamble.push(raw);
      session = undefined;
      continue;
    }
    const year = guessed?.get(i) ?? written ?? opts.defaultYear ?? new Date().getFullYear();
    const dated = parseDateLine(raw, year);
    if (dated) {
      const date = over.date ?? dated.date;
      if (!date) {
        result.unresolved.push({ line: lineNo, text: raw, reason: 'Not a real date' });
        session = undefined;
        continue;
      }
      session = start(lineNo, date);
      if (dated.rest) {
        session.title = dated.rest;
        headerTitles.add(session);
      }
      current = undefined;
      openDrop = undefined;
      continue;
    }
    if (!session && !result.sessions.length && !result.unresolved.length && isSetLine(raw, exercises)) {
      result.undated.push({ line: lineNo, text: raw });
      if (!undatedDay) continue;
      session = start(UNDATED, undatedDay);
    }
    if (!session) {
      if (result.sessions.length || result.unresolved.length) {
        result.unresolved.push({ line: lineNo, text: raw, reason: 'No date above this line' });
      } else result.preamble.push(raw);
      continue;
    }
    if (over.skip) continue;

    const meta = /^(title|note|bodyweight|exercise note):\s*(.*)$/i.exec(raw);
    if (meta) {
      const value = meta[2].trim();
      const field = meta[1].toLowerCase();
      if (field === 'title') {
        session.title = value;
        headerTitles.delete(session);
      } else if (field === 'note') session.notes = session.notes ? `${session.notes}\n${value}` : value;
      else if (field === 'bodyweight') {
        const weight = readBodyweight(value);
        if (weight !== undefined) session.bodyweightLbAtSession = weight;
        else result.unresolved.push({ line: lineNo, text: raw, reason: 'Not a bodyweight' });
      } else {
        const entry = session.entries.at(-1);
        if (entry) entry.notes = entry.notes ? `${entry.notes}\n${value}` : value;
      }
      continue;
    }

    let body = raw;
    if (raw.includes('{')) {
      while (!raw.includes('}') && i + 1 < lines.length && !parseDateLine(lines[i + 1], year)) {
        i++;
        if (lines[i].trim()) raw += `\n${lines[i].trim()}`;
      }
      body = joinCluster(raw);
    }
    body = body.replace(/^[-*•]\s+/, '');

    // "3x inner thigh": three sets with nothing else written down.
    const counted = /^(\d{1,2})\s*x\s+([a-z].*)$/i.exec(body);
    const copies = counted ? Number(counted[1]) : (over.asSets ?? 1);
    if (counted) body = counted[2];
    else if (over.asSets) body = body.replace(/\bx\s*\d+/i, '');

    const read = readLine(body, exercises);
    if (!read.hasStructure && !counted && !over.asSets) {
      const known = match(read.name, exercises).status === 'exact' || over.exerciseId;
      if (!known) {
        const words = body.split(/\s+/).length;
        session.notes = session.notes ? `${session.notes}\n${raw}` : raw;
        if (words < REMARK_WORDS && !over.accept?.length) {
          result.unresolved.push({ line: lineNo, text: raw, reason: 'Not a set. Kept as a session note' });
        }
        continue;
      }
    }

    result.setLines++;
    for (let copy = 0; copy < copies; copy++) {
      const built = buildSet(structuredClone(read), raw, local, over, current);
      const { set, exerciseId, nameText } = built;
      if (counted && !over.accept?.includes('setCount') && !over.set) {
        set.review = [
          ...(set.review ?? []).filter((f) => f.code === 'exercise'),
          { code: 'setCount', message: `Read as ${copies} sets with no weight or reps.` },
        ];
      }
      if (raw.includes('{') && !over.accept?.includes('cluster') && !over.set) {
        set.review = [
          ...(set.review ?? []),
          { code: 'cluster', message: 'Read as one rest-pause set with several pieces.' },
        ];
      }
      if (built.bodyweight !== undefined) session.bodyweightLbAtSession ??= built.bodyweight;
      if (built.learned && exerciseId !== UNSORTED_ID) {
        result.learnedStacks[exerciseId] = built.learned;
      }

      const last = session.entries.at(-1);
      const continues =
        openDrop &&
        last &&
        exerciseId === last.exerciseId &&
        set.load !== undefined &&
        set.unit &&
        set.reps !== undefined &&
        toLb(set.load, set.unit) < toLb(openDrop.load ?? Infinity, openDrop.unit ?? 'lb');
      if (continues && openDrop) {
        openDrop.segments = [
          ...(openDrop.segments ?? []),
          { load: set.load!, unit: set.unit!, reps: set.reps },
        ];
        openDrop.rawText += `\n${raw}`;
        if (!over.accept?.includes('drop')) {
          openDrop.review = [
            ...(openDrop.review ?? []).filter((f) => f.code !== 'drop'),
            { code: 'drop', message: 'Joined the next line to this set as its drop.' },
          ];
        }
        if (!built.dropWithoutLoads) openDrop = undefined;
        continue;
      }
      const same =
        last && last.exerciseId === exerciseId && last.nameText === nameText && last.notes === undefined;
      const entry = same
        ? last
        : { id: `e${lineNo}`, exerciseId, nameText, order: session.entries.length, sets: [] };
      if (!entry.nameText) delete entry.nameText;
      if (!same) session.entries.push(entry);
      set.id = copy ? `L${lineNo}.${copy}` : `L${lineNo}`;
      set.order = entry.sets.length;
      entry.sets.push(set);
      result.lineOf[set.id] = lineNo;
      current = exerciseId === UNSORTED_ID ? undefined : exerciseId;
      // Only a trailing "drop set" points at the next line. "175lb drop set x7" is itself the drop.
      openDrop =
        built.dropWithoutLoads && /drop[ -]?sets?\s*$/i.test(raw) && set.load !== undefined ? set : undefined;
      if (built.bareUnit) bare.push({ set, exerciseId, session });
    }
  }

  for (const s of result.sessions) {
    if (s.entries.length) continue;
    s.isPlaceholder = true;
    if (s.title && headerTitles.has(s)) {
      s.notes = s.notes ? `${s.title}\n${s.notes}` : s.title;
      delete s.title;
    }
  }
  clearLearnedStacks(result);
  questionBareUnits(result, bare, exercises, opts.knownLoads ?? {});
  return result;
}

function clearLearnedStacks(result: ParseResult) {
  for (const session of result.sessions) {
    for (const entry of session.entries) {
      if (!result.learnedStacks[entry.exerciseId]) continue;
      for (const set of entry.sets) dropFlag(set, 'stackWeight');
    }
  }
}

function dropFlag(set: SetEntry, code: ReviewFlag['code']) {
  if (!set.review) return;
  set.review = set.review.filter((f) => f.code !== code);
  if (!set.review.length) delete set.review;
}

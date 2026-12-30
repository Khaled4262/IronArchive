import { isIsoDate, isoDate } from './dates';

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

interface DateLine {
  date?: string;
  rest: string;
}

const WEEKDAY = /^\s*(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*[.,]?\s+(?=[a-z\d])/i;

export function parseDateLine(text: string, defaultYear: number): DateLine | undefined {
  const line = text.replace(WEEKDAY, '');
  const iso = /^\s*(\d{4}-\d{2}-\d{2})\b\s*(.*)$/.exec(line);
  if (iso) return { date: isIsoDate(iso[1]) ? iso[1] : undefined, rest: iso[2].trim() };
  const m = /^\s*([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?![\d.])(?:,?\s+(20\d\d)\b)?\s*[:,-]?\s*(.*)$/i.exec(
    line,
  );
  const month = m && MONTHS[m[1].toLowerCase()];
  if (!m || !month) return undefined;
  return { date: isoDate(Number(m[3] ?? defaultYear), month, Number(m[2])), rest: m[4].trim() };
}

/** "2025" or "January 2025" on a line of its own. */
export function yearLine(line: string): number | undefined {
  const m = /^\s*(?:([a-z]+)\s+)?(20\d\d)\s*:?\s*$/i.exec(line);
  return m && (!m[1] || MONTHS[m[1].toLowerCase()]) ? Number(m[2]) : undefined;
}

/** Days ahead of today that still count as this year. */
const AHEAD = 7;
/** Sessions noted a little out of order do not mean a new year. */
const DISORDER = 60;
const HALF_YEAR = 186;
/** A jump this long is December next to January, not a long break. */
const NEW_YEAR = 300;

interface DatedLine {
  line: number;
  /** Place in the year, with 31 days to every month. */
  day: number;
  /** Written on the date itself. */
  year?: number;
}

/**
 * The year of every date line. A year on its own line holds for the date after it, and the dates that
 * follow move on from there. With no such line, the newest date is the last one not in the future.
 */
export function guessYears(lines: string[], today: string): Map<number, number> {
  const unknown = 2000;
  const place = (date: string) => Number(date.slice(5, 7)) * 31 + Number(date.slice(8));
  const thisYear = Number(today.slice(0, 4));
  const latest = place(today) + AHEAD;
  const parts: { header?: number; dates: DatedLine[] }[] = [{ dates: [] }];
  lines.forEach((text, line) => {
    const header = yearLine(text);
    if (header) parts.push({ header, dates: [] });
    const date = header ? undefined : parseDateLine(text, unknown)?.date;
    if (!date) return;
    const year = Number(date.slice(0, 4));
    parts.at(-1)!.dates.push({ line, day: place(date), year: year === unknown ? undefined : year });
  });

  const years = new Map<number, number>();
  for (const { header, dates } of parts) {
    const steps = dates.slice(1).map((x, i) => x.day - dates[i].day);
    const order = steps.reduce((sum, d) => sum + Math.sign(d) * (Math.abs(d) > NEW_YEAR ? -1 : 1), 0);
    const newestFirst = order < 0;
    let year = header ?? thisYear;
    let last = header ? dates[0]?.day : latest;
    // Forward in time only below a header in an oldest-first list. Everything else goes back.
    const forward = header !== undefined && !newestFirst;
    for (const x of forward || newestFirst ? dates : dates.toReversed()) {
      if (x.year) year = x.year;
      else if (forward) {
        const next = year + 1;
        const past = next < thisYear || (next === thisYear && x.day <= latest);
        if (x.day < last - HALF_YEAR && past) year = next;
      } else if (x.day > last + (last === latest ? 0 : DISORDER)) year--;
      last = x.day;
      years.set(x.line, year);
    }
  }
  return years;
}

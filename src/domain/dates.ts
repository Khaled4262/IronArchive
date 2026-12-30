const DAY = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = toUtc(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function isoDate(year: number, month: number, day: number): string | undefined {
  const value = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isIsoDate(value) ? value : undefined;
}

/** Calendar date in the given zone, regardless of the device's own zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function hourIn(timeZone: string, now = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-CA', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now),
  );
}

export const addDays = (date: string, days: number) =>
  new Date(toUtc(date) + days * DAY).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY);

/** 0 = Monday ... 6 = Sunday. */
export const weekday = (date: string) => (new Date(toUtc(date)).getUTCDay() + 6) % 7;

export const weekStart = (date: string) => addDays(date, -weekday(date));

/** "2026-12", for the month a date is in. */
export const monthOf = (date: string) => date.slice(0, 7);

export function addMonths(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** The days of a month in rows of weeks, Monday first. Places outside the month are empty. */
export function monthGrid(month: string): (string | undefined)[][] {
  const first = `${month}-01`;
  const days = daysBetween(first, `${addMonths(month, 1)}-01`);
  const cells = Array.from({ length: 42 }, (_, i) => {
    const day = i - weekday(first);
    return day < 0 || day >= days ? undefined : addDays(first, day);
  });
  return Array.from({ length: 6 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** "Fri, Dec 25". */
export const formatDay = (date: string) => `${WEEKDAYS[weekday(date)]}, ${formatDate(date)}`;

export function formatDate(date: string, withYear = false): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}${withYear ? `, ${y}` : ''}`;
}

export const monthName = (month: number) => MONTHS[month - 1];
export const LONG_MONTHS =
  'January February March April May June July August September October November December'.split(' ');
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

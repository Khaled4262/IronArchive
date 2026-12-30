import { readBackup, type Backup, type BackupFile } from '../domain/backup';
import { formatDate, formatDay } from '../domain/dates';
import { sessionName } from '../domain/days';
import { UNSORTED_ID } from '../domain/library';
import type { Exercise, Session } from '../domain/types';
import { fmt } from '../domain/units';
import { setRemarks, setText, siteName } from './format';

/*
 * An export is one Markdown file: first everything in words, then the same as data. Import reads only the data, so
 * nothing gets lost in the wording.
 */
const TITLE = '# Gym tracker export';
const DATA = /^```json gym-tracker[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*\r?$/m;

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
const withNote = (text: string, note?: string) => (note ? `${text} (${oneLine(note)})` : text);
/** Newest first, without what was deleted. */
const live = <T extends { date: string; deletedAt?: string }>(rows: T[]) =>
  rows.filter((r) => !r.deletedAt).sort((a, b) => b.date.localeCompare(a.date));
const section = (title: string, lines: string[]) => [
  `## ${title}`,
  '',
  ...(lines.length ? lines : ['None.']),
  '',
];

function sessionLines(session: Session, exercises: Map<string, Exercise>): string[] {
  const entries = session.entries
    .filter((e) => !e.deletedAt)
    .map((e) => {
      const exercise = exercises.get(e.exerciseId);
      const name = exercise && exercise.id !== UNSORTED_ID ? exercise.name : `"${e.nameText ?? ''}"`;
      const sets = e.sets
        .filter((s) => !s.deletedAt && !s.ghost)
        .map((s) => withNote(setText(s, exercise, 'asLogged'), setRemarks(s)));
      return oneLine(`- ${withNote(name, e.notes)}: ${sets.join('; ')}`);
    });
  return [
    `### ${formatDay(session.date)}, ${session.date.slice(0, 4)}`,
    '',
    oneLine(sessionName(session, exercises)),
    '',
    ...(entries.length ? [...entries, ''] : []),
    ...(session.notes ? [oneLine(session.notes), ''] : []),
  ];
}

/** The data with each record on a line of its own, since editors are slow with very long lines. */
const dataLines = (backup: Backup) =>
  `{\n${Object.entries(backup)
    .map(([key, value]: [string, unknown]) => {
      const rows = Array.isArray(value) && value.length > 0;
      const text = rows ? `[\n${value.map((r) => JSON.stringify(r)).join(',\n')}\n]` : JSON.stringify(value);
      return `${JSON.stringify(key)}: ${text}`;
    })
    .join(',\n')}\n}`;

export function writeExport(backup: Backup, today: string): string {
  const exercises = new Map(backup.exercises.map((e) => [e.id, e]));
  return [
    `${TITLE}, ${formatDate(today, true)}`,
    '',
    'To bring everything back, open Settings in the app and choose this file under Import Data.',
    'Import reads the data at the end of the file. A change made to the lists above it is not read.',
    '',
    ...section(
      'Weigh-ins',
      live(backup.bodyweight).map(
        (w) =>
          `- ${formatDate(w.date, true)}: ${withNote(`${fmt(w.weightLb, 2)} lb${w.fasted ? ', fasted' : ''}`, w.note)}`,
      ),
    ),
    ...section(
      'Body measurements',
      live(backup.measurements).map(
        (m) => `- ${formatDate(m.date, true)}: ${oneLine(siteName(m))} ${fmt(m.valueIn, 2)} in`,
      ),
    ),
    ...section(
      'Sessions',
      live(backup.sessions).flatMap((s) => sessionLines(s, exercises)),
    ),
    '## Data for the app',
    '',
    '```json gym-tracker',
    dataLines(backup),
    '```',
    '',
  ].join('\n');
}

/** Undefined if the text is not an export, so it can be read as notes. */
export function readExport(text: string): BackupFile | { error: string } | undefined {
  const data = DATA.exec(text)?.[1];
  if (data === undefined && !text.trimStart().startsWith(TITLE)) return undefined;
  try {
    const read = readBackup(JSON.parse(data ?? ''));
    return read.ok ? read : { error: read.error };
  } catch {
    return { error: 'The data at the end of this export is missing or damaged. Choose another export.' };
  }
}

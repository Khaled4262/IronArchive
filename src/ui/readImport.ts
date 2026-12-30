import { readBackup, type BackupFile } from '../domain/backup';
import { cleanText, decodeText, MAX_TEXT } from '../domain/cleanText';
import { fmt } from '../domain/units';
import { readExport } from './exportFile';

const MAX_BACKUP = 20_000_000;

type Text = { text: string } | { error: string };
export type ReadImport = Text | BackupFile;

/** Text that is safe to read as sessions, or what is wrong with it. */
export function checkText(raw: string): Text {
  if (raw.length > MAX_TEXT)
    return { error: `This text is over ${fmt(MAX_TEXT)} characters. Use a smaller part.` };
  return { text: cleanText(raw) };
}

/** Pasted text or the text of a file: an export, or sessions as written in notes. */
export const readText = (raw: string): ReadImport => readExport(raw) ?? checkText(raw);

/** What a chosen or dropped file holds. Its name decides how it is read, and nothing in it is ever run. */
export async function readImport(file: File): Promise<ReadImport> {
  const { name, size } = file;
  const json = /\.json$/i.test(name);
  if (!json && !/\.(txt|text|md|markdown)$/i.test(name))
    return { error: `${name} was not read. Only .txt, .md and .json files can be.` };
  // An export can be larger than notes ever are.
  const max = /\.te?xt$/i.test(name) ? MAX_TEXT : MAX_BACKUP;
  if (size > max)
    return { error: `${name} is over ${max / 1_000_000} MB, which is too large for a gym log.` };
  let content: string | undefined;
  try {
    content = decodeText(await file.arrayBuffer());
  } catch {
    return { error: `${name} could not be opened. If it is in a cloud folder, download it first.` };
  }
  if (content === undefined) return { error: `${name} does not hold text.` };
  if (!json) return content.trim() ? readText(content) : { error: `${name} is empty.` };
  try {
    const read = readBackup(JSON.parse(content));
    return read.ok ? read : { error: read.error };
  } catch {
    return { error: `${name} is not a readable backup. Choose one saved with Export Personal Data.` };
  }
}

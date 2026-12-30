/** Several times what years of training come to. Anything larger is not a gym log. */
export const MAX_TEXT = 4_000_000;
/** No set takes this many characters. Longer lines are left out, since reading one could hang the page. */
export const MAX_LINE = 400;

/** Line breaks as other programs write them. */
const BREAKS = /\r\n?|[\u000b\u000c\u0085\u2028\u2029]/g;
/** Control characters, and marks that are invisible or turn the reading direction around. */
const HIDDEN =
  /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffc]/g;

/** Text from outside with everything taken out that is not plain, visible writing. */
export const cleanText = (text: string) =>
  text.normalize('NFC').replace(BREAKS, '\n').replace(HIDDEN, '').replace(/\t/g, ' ');

/** The text in a file, in the encodings notes apps save. Undefined if it is not text at all. */
export function decodeText(bytes: ArrayBuffer): string | undefined {
  const [a, b] = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  const wide = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : undefined;
  if (wide) return new TextDecoder(wide).decode(bytes);
  if (new Uint8Array(bytes).includes(0)) return undefined;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
